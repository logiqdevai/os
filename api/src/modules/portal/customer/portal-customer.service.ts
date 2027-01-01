import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ContractStatus, DeliverableStatus, ModuleKey, PortalProfileChangeTarget, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { TicketsService } from '@/modules/support/tickets/tickets.service';
import { ConversationsService } from '@/modules/support/conversations/conversations.service';
import { KnowledgeService } from '@/modules/support/knowledge/knowledge.service';
import { CsatService } from '@/modules/support/csat/csat.service';
import { PortalInboxService } from '@/modules/support/inboxes/portal-inbox.service';
import { PortalContext, PortalFeature } from '../common/portal-context';
import { PortalInvitationsService } from '../common/portal-invitations.service';
import { organizationLogoUrl } from '@/shared/media/media-urls';
import { applyChangeSet, BILLING_EDITABLE, buildChangeSet, COMPANY_EDITABLE, CONTACT_EDITABLE, EDITABLE_FIELDS } from '../common/profile-changes.utils';
import {
    CreatePortalRequestDto,
    DeliverableReviewDto,
    PortalListQuery,
    PortalTeamInviteDto,
    PortalTeamUpdateDto,
    ProfileChangeRequestDto,
    StartPortalConversationDto,
    UpdatePortalRequestDto,
} from './dto/portal-customer.dto';
import { USER_SUMMARY_SELECT } from '@/shared/constants/person-select';
import { assertPortalFeature } from './utils/portal-feature.utils';
import { PortalAttentionCounts } from './interfaces/portal-attention.interface';
import { AWAITING_CUSTOMER_STATUSES } from '../common/portal.constants';
import { PUBLIC_MESSAGE_KINDS } from '@/modules/support/common/public-message-kinds.constants';
import { jsonStrings } from '@/shared/utils/organization/public-organization.utils';
import { ContractsService } from '@/modules/contracts/contracts/contracts.service';
import { ContractVariablesService } from '@/modules/contracts/shared/contract-variables.service';

const M = ModuleKey.CUSTOMER_PORTAL;
const OPEN_CATS = ['NEW', 'OPEN', 'PENDING_CUSTOMER', 'ON_HOLD'] as const;
export const VISIBLE_PROPOSAL_STATUSES = ['SENT', 'VIEWED', 'CHANGES_REQUESTED', 'ACCEPTED', 'REJECTED', 'EXPIRED'] as const;
const AWAITING_SIGNATURE: ContractStatus[] = ['READY_FOR_SIGNATURE', 'PARTIALLY_SIGNED', 'CUSTOMER_REVIEW'];
const HIDDEN_INVOICE_STATUSES = ['DRAFT', 'SCHEDULED'] as const;

/** Who decided a deliverable, as the customer's own team sees it (name only). */
const PORTAL_REVIEWER = { id: true, first_name: true, last_name: true, display_name: true } satisfies Prisma.UserSelect;
const HEX = /^#[0-9a-f]{6}$/i;
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/**
 * Branding the portal shows (01 §15, 07 §14). The organization's branding from /admin/branding (logos, primary and
 * accent colour, footer text) applies when its "Use in the client portal" switch is on (default). The portal settings
 * and then the client's settings may override the portal name and primary colour.
 */
function portalBranding(
    org: { display_name: string; logo_key: string | null; logo_dark_key: string | null; branding: unknown } | null,
    portalOverride: unknown,
    clientOverride: unknown,
) {
    const b = asRecord(org?.branding);
    const useOrg = b.apply_to_portal !== false;
    const portal = asRecord(portalOverride);
    const client = asRecord(clientOverride);
    const color = (v: unknown) => (typeof v === 'string' && HEX.test(v) ? v : null);
    return {
        portal_name: str(client.portal_name) ?? str(portal.portal_name) ?? org?.display_name ?? null,
        logo_url: useOrg ? organizationLogoUrl(org?.logo_key) : null,
        logo_dark_url: useOrg ? organizationLogoUrl(org?.logo_dark_key) : null,
        primary_color: color(client.primary_color) ?? color(portal.primary_color) ?? (useOrg ? color(b.primary_color) : null),
        accent_color: useOrg ? color(b.accent_color) : null,
        footer_text: useOrg ? str(b.email_footer) : null,
    };
}

/** Billing details a customer sees and may propose changes to (08 "Customer Billing"). */
const BILLING_PUBLIC_SELECT = { id: true, legal_name: true, billing_email: true, vat_number: true, tax_id: true, billing_address: true, currency: true } satisfies Prisma.BillingProfileSelect;
const PROFILE_TARGET_LABEL: Record<PortalProfileChangeTarget, string> = { COMPANY: 'company details', CONTACT: 'contact details', BILLING_PROFILE: 'billing details' };

/** Agency people are shown with name and photo only (07 §3). */
const AGENT_PUBLIC = { select: { id: true, user: { select: { display_name: true, first_name: true, last_name: true, profile_photo_key: true } } } } as const;
const USER_PUBLIC = { select: { id: true, display_name: true, first_name: true, last_name: true, profile_photo_key: true } } as const;

const TICKET_PUBLIC_SELECT = {
    id: true, reference: true, subject: true, type: true, priority: true, created_at: true, updated_at: true, resolved_at: true, closed_at: true,
    last_agent_reply_at: true, last_customer_reply_at: true, assignee_membership_id: true, requester_user_id: true, requester_name: true,
    status: { select: { name: true, customer_label: true, category: true, color: true } },
    project: { select: { id: true, name: true } },
} satisfies Prisma.TicketSelect;

const presentTicket = <T extends { status: { name: string; customer_label: string | null; category: string; color: string | null } | null; assignee_membership_id: string | null }>(t: T) => {
    const { assignee_membership_id, status, ...rest } = t;
    return {
        ...rest,
        status: status ? { label: status.customer_label || status.name, category: status.category, color: status.color } : null,
        assigned: !!assignee_membership_id,
    };
};

/**
 * The customer side of the portal (07). Every query is pinned to the caller's organization and customer
 * (CRM Company) from PortalContext, re-checked on every read, and returns only customer-visible records and
 * customer-safe fields: no internal notes, internal fields, costs, or other customers' data.
 */
@Injectable()
export class PortalCustomerService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly tickets: TicketsService,
        private readonly conversations: ConversationsService,
        private readonly knowledge: KnowledgeService,
        private readonly csat: CsatService,
        private readonly portalInbox: PortalInboxService,
        private readonly invitations: PortalInvitationsService,
        private readonly contractsService: ContractsService,
        private readonly contractVariables: ContractVariablesService,
        private readonly authorization: AuthorizationService,
    ) { }

    // ---------------------------------------------------------------------------------------------
    // Session
    // ---------------------------------------------------------------------------------------------

    /** Every active portal membership of the signed-in user (company picker). */
    async memberships(userId: string) {
        const rows = await this.prisma.customerPortalMembership.findMany({
            where: { user_id: userId, status: 'ACTIVE', organization: { deleted_at: null } },
            include: { organization: { select: { id: true, display_name: true, logo_key: true, slug: true } }, role: { select: { name: true } } },
            orderBy: { last_active_at: { sort: 'desc', nulls: 'last' } },
        });
        const companies = await this.prisma.crmCompany.findMany({ where: { id: { in: rows.map((r) => r.customer_id) } }, select: { id: true, name: true } });
        return rows.map((r) => ({ id: r.id, organization: r.organization, company: companies.find((c) => c.id === r.customer_id) ?? null, role: r.role?.name ?? null, last_active_at: r.last_active_at }));
    }

    async me(p: PortalContext) {
        const [user, org, company, settings, client] = await Promise.all([
            this.prisma.user.findUnique({ where: { id: p.user_id }, select: { id: true, email: true, display_name: true, first_name: true, last_name: true, profile_photo_key: true, timezone: true, locale: true } }),
            this.prisma.organization.findUnique({
                where: { id: p.organization_id },
                select: {
                    id: true, display_name: true, legal_name: true, slug: true, logo_key: true, logo_dark_key: true, branding: true, default_currency: true,
                    website: true, contact_email: true, contact_phone: true, country: true, address: true, tax_identifiers: true,
                },
            }),
            this.prisma.crmCompany.findUnique({ where: { id: p.customer_id }, select: { id: true, name: true, website: true } }),
            this.prisma.customerPortalSettings.findUnique({ where: { organization_id: p.organization_id }, select: { branding: true, welcome_message: true, support_email: true, profile_changes_require_approval: true } }),
            this.prisma.customerPortalClientSettings.findUnique({ where: { organization_id_company_id: { organization_id: p.organization_id, company_id: p.customer_id } }, select: { branding: true, welcome_message: true } }),
        ]);
        return {
            user,
            membership_id: p.portal_membership_id,
            organization: org
                ? {
                    id: org.id, display_name: org.display_name, slug: org.slug, default_currency: org.default_currency,
                    // 07 §3 footer: the agency's public details from /admin/profile.
                    legal_name: org.legal_name, website: org.website, contact_email: org.contact_email, contact_phone: org.contact_phone, country: org.country,
                    address: jsonStrings(org.address, ['line1', 'line2', 'postal_code', 'city', 'region']),
                    tax_identifiers: jsonStrings(org.tax_identifiers, ['vat_number', 'registration_number']),
                }
                : null,
            branding: portalBranding(org, settings?.branding, client?.branding),
            company,
            role: p.role,
            permissions: p.permissions,
            features: p.features,
            welcome_message: client?.welcome_message ?? settings?.welcome_message ?? null,
            support_email: settings?.support_email ?? org?.contact_email ?? null,
            profile_changes_require_approval: settings?.profile_changes_require_approval ?? true,
        };
    }

    // ---------------------------------------------------------------------------------------------
    // Projects
    // ---------------------------------------------------------------------------------------------

    /** Projects this portal user may see: the company's CUSTOMER_VISIBLE projects, narrowed by explicit access rows. */
    private async projectWhere(p: PortalContext): Promise<Prisma.ProjectWhereInput> {
        const access = await this.prisma.customerPortalMembershipProject.findMany({ where: { portal_membership_id: p.portal_membership_id }, select: { project_id: true } });
        return {
            organization_id: p.organization_id,
            company_id: p.customer_id,
            visibility: 'CUSTOMER_VISIBLE',
            archived_at: null,
            ...(access.length && { id: { in: access.map((a) => a.project_id) } }),
        };
    }

    private async visibleProjectIds(p: PortalContext) {
        const rows = await this.prisma.project.findMany({ where: await this.projectWhere(p), select: { id: true } });
        return rows.map((r) => r.id);
    }

    async projects(p: PortalContext, q: PortalListQuery) {
        assertPortalFeature(p, 'projects');
        const where: Prisma.ProjectWhereInput = { ...(await this.projectWhere(p)), ...(q.search && { name: { contains: q.search, mode: 'insensitive' } }) };
        const [rows, total] = await Promise.all([
            this.prisma.project.findMany({
                where,
                ...skipTake(q),
                orderBy: [{ completed_at: { sort: 'desc', nulls: 'first' } }, { updated_at: 'desc' }],
                select: {
                    id: true, name: true, code: true, description: true, health: true, progress_percent: true, planned_start: true, actual_start: true,
                    target_completion: true, customer_deadline: true, completed_at: true, color: true,
                    status: { select: { name: true, category: true, color: true } },
                    _count: { select: { deliverables: { where: { customer_visible: true, status: { in: AWAITING_CUSTOMER_STATUSES } } } } },
                },
            }),
            this.prisma.project.count({ where }),
        ]);
        return paginate(rows.map(({ _count, ...r }) => ({ ...r, approvals_waiting: _count.deliverables })), total, q);
    }

    async project(p: PortalContext, id: string) {
        assertPortalFeature(p, 'projects');
        const project = await this.prisma.project.findFirst({
            where: { ...(await this.projectWhere(p)), id },
            select: {
                id: true, name: true, code: true, description: true, health: true, progress_percent: true, planned_start: true, actual_start: true,
                target_completion: true, customer_deadline: true, completed_at: true, color: true,
                status: { select: { name: true, category: true, color: true } },
                milestones: { where: { customer_visible: true }, orderBy: [{ sort_order: 'asc' }, { planned_date: 'asc' }], select: { id: true, name: true, description: true, status: true, planned_date: true, actual_date: true, progress_percent: true, completed_at: true } },
                deliverables: {
                    where: { customer_visible: true, status: { not: 'CANCELLED' } },
                    orderBy: [{ sort_order: 'asc' }, { due_date: 'asc' }],
                    select: { id: true, name: true, description: true, status: true, due_date: true, submitted_at: true, accepted_at: true, milestone_id: true, approval_mode: true, reviews: { orderBy: { decided_at: 'desc' }, take: 5, select: { decision: true, comment: true, decided_at: true, reviewer_user_id: true, reviewer_user: { select: PORTAL_REVIEWER } } } },
                },
                status_updates: { where: { customer_visible: true, published_at: { not: null } }, orderBy: { published_at: 'desc' }, take: 20, select: { id: true, summary: true, completed_work: true, current_work: true, upcoming_work: true, progress_percent: true, health: true, required_actions: true, published_at: true } },
                tasks: { where: { customer_visible: true, archived_at: null }, orderBy: { updated_at: 'desc' }, take: 100, select: { id: true, title: true, due_date: true, completed_at: true, status: { select: { name: true, category: true } } } },
                members: { where: { is_active: true }, select: { role_label: true, membership: AGENT_PUBLIC } },
            },
        });
        if (!project) throw new NotFoundException({ message: 'Project not found', code: 'project_not_found' });
        return { ...project, can_approve: p.can('portal.deliverables.approve') };
    }

    // ---------------------------------------------------------------------------------------------
    // Deliverable approvals (05 §47, 07 §7)
    // ---------------------------------------------------------------------------------------------

    async approvals(p: PortalContext, q: PortalListQuery) {
        assertPortalFeature(p, 'projects');
        const projectIds = await this.visibleProjectIds(p);
        const statuses: DeliverableStatus[] = q.status === 'decided' ? ['ACCEPTED', 'REJECTED', 'CHANGES_REQUESTED'] : AWAITING_CUSTOMER_STATUSES;
        const where: Prisma.ProjectDeliverableWhereInput = { project_id: { in: projectIds }, customer_visible: true, status: { in: statuses } };
        const [rows, total] = await Promise.all([
            this.prisma.projectDeliverable.findMany({
                where,
                ...skipTake(q),
                orderBy: [{ due_date: { sort: 'asc', nulls: 'last' } }, { submitted_at: 'desc' }],
                select: {
                    id: true, name: true, description: true, status: true, due_date: true, submitted_at: true, accepted_at: true, approval_mode: true,
                    project: { select: { id: true, name: true } },
                    approvers: { select: { portal_membership_id: true, required: true } },
                    reviews: { orderBy: { decided_at: 'desc' }, take: 5, select: { decision: true, comment: true, decided_at: true, reviewer_user_id: true, reviewer_user: { select: PORTAL_REVIEWER } } },
                },
            }),
            this.prisma.projectDeliverable.count({ where }),
        ]);
        return paginate(
            rows.map(({ approvers, ...d }) => ({ ...d, you_can_decide: this.mayDecide(p, approvers) && AWAITING_CUSTOMER_STATUSES.includes(d.status), approver_count: approvers.length })),
            total,
            q,
        );
    }

    private mayDecide(p: PortalContext, approvers: { portal_membership_id: string }[]) {
        if (!p.can('portal.deliverables.approve')) return false;
        return !approvers.length || approvers.some((a) => a.portal_membership_id === p.portal_membership_id);
    }

    async reviewDeliverable(p: PortalContext, id: string, dto: DeliverableReviewDto) {
        assertPortalFeature(p, 'projects');
        const projectIds = await this.visibleProjectIds(p);
        const d = await this.prisma.projectDeliverable.findFirst({
            where: { id, project_id: { in: projectIds }, customer_visible: true },
            include: { approvers: true, project: { select: { id: true, name: true, organization_id: true, owner_membership_id: true, members: { where: { is_active: true }, select: { membership_id: true } } } } },
        });
        if (!d) throw new NotFoundException({ message: 'Deliverable not found', code: 'deliverable_not_found' });
        if (!AWAITING_CUSTOMER_STATUSES.includes(d.status)) throw new ConflictException({ message: 'This deliverable is not waiting for your review', code: 'deliverable_not_awaiting' });
        if (!this.mayDecide(p, d.approvers)) throw new ForbiddenException({ message: 'You are not an approver of this deliverable', code: 'deliverable_not_approver' });
        if (dto.decision !== 'ACCEPTED' && !dto.comment?.trim()) throw new BadRequestException({ message: 'Tell the team what to change', code: 'deliverable_comment_required' });

        const result = await this.prisma.$transaction(async (tx) => {
            await tx.projectDeliverableReview.create({ data: { organization_id: p.organization_id, deliverable_id: id, decision: dto.decision, comment: dto.comment ?? null, reviewer_user_id: p.user_id } });
            let status: DeliverableStatus = dto.decision;
            if (dto.decision === 'ACCEPTED' && d.approval_mode === 'ALL' && d.approvers.length) {
                // Every required approver must have accepted since the last submission.
                const since = d.submitted_at ?? d.created_at;
                const required = d.approvers.filter((a) => a.required);
                const members = await tx.customerPortalMembership.findMany({ where: { id: { in: required.map((a) => a.portal_membership_id) } }, select: { user_id: true } });
                const accepted = await tx.projectDeliverableReview.findMany({ where: { deliverable_id: id, decision: 'ACCEPTED', decided_at: { gte: since } }, select: { reviewer_user_id: true } });
                const done = members.every((m) => accepted.some((a) => a.reviewer_user_id === m.user_id));
                if (!done) status = d.status;
            }
            await tx.projectDeliverable.update({
                where: { id },
                data: {
                    status,
                    ...(status === 'ACCEPTED' && { accepted_at: new Date(), acceptance_record: { portal_user_id: p.user_id, portal_membership_id: p.portal_membership_id, comment: dto.comment ?? null, decided_at: new Date().toISOString() } }),
                },
            });
            return status;
        });
        const verb = dto.decision === 'ACCEPTED' ? 'approved' : dto.decision === 'REJECTED' ? 'rejected' : 'requested changes to';
        const company = await this.prisma.crmCompany.findUnique({ where: { id: p.customer_id }, select: { name: true } });
        await this.audit.record(p.actor, 'portal.deliverable.reviewed', { resource_type: 'project_deliverable', resource_id: id, metadata: { decision: dto.decision, resulting_status: result, project_id: d.project_id, portal_membership_id: p.portal_membership_id } });
        this.events.publish(p.actor, {
            event_key: result === 'ACCEPTED' ? 'projects.deliverable.accepted' : dto.decision === 'ACCEPTED' ? 'projects.deliverable.approval_recorded' : dto.decision === 'REJECTED' ? 'projects.deliverable.rejected' : 'projects.deliverable.changes_requested',
            module: ModuleKey.PROJECTS,
            entity_kind: 'project_deliverable',
            entity_id: id,
            payload: {
                name: d.name, project_id: d.project_id, deliverable_id: id, decision: dto.decision, comment: dto.comment, customer_id: p.customer_id,
                // Project participants hear about the customer's decision (14 §2 fan-out): the deliverable owner, the project
                // owner and the active project members. The comment (e.g. the requested changes) is the notification body.
                owner_membership_id: d.owner_membership_id,
                watcher_membership_ids: [...new Set([d.project.owner_membership_id, ...d.project.members.map((m) => m.membership_id)].filter((x): x is string => !!x))],
                notification_title: `${company?.name ?? 'The customer'} ${verb} "${d.name}"`,
                notification_body: dto.comment?.trim() || null,
                link: `/projects/${d.project_id}?tab=deliverables`,
            },
            activity: { summary: `Customer ${verb} "${d.name}"`, project_id: d.project_id, company_id: p.customer_id, customer_visible: true },
        });
        return { id, status: result };
    }

    // ---------------------------------------------------------------------------------------------
    // Requests (tickets, 13 §5)
    // ---------------------------------------------------------------------------------------------

    private requestWhere(p: PortalContext): Prisma.TicketWhereInput {
        return { organization_id: p.organization_id, company_id: p.customer_id, customer_visible: true, archived_at: null, merged_into_ticket_id: null };
    }

    async requests(p: PortalContext, q: PortalListQuery) {
        assertPortalFeature(p, 'requests');
        const where: Prisma.TicketWhereInput = {
            ...this.requestWhere(p),
            ...(q.status === 'open' && { status: { category: { in: [...OPEN_CATS] } } }),
            ...(q.status === 'closed' && { status: { category: { in: ['RESOLVED', 'CLOSED'] } } }),
            ...(q.project_id && { project_id: q.project_id }),
            ...(q.search && { OR: [{ subject: { contains: q.search, mode: 'insensitive' } }, { reference: { contains: q.search, mode: 'insensitive' } }] }),
        };
        const [rows, total] = await Promise.all([
            this.prisma.ticket.findMany({ where, ...skipTake(q), orderBy: { updated_at: 'desc' }, select: TICKET_PUBLIC_SELECT }),
            this.prisma.ticket.count({ where }),
        ]);
        return paginate(rows.map(presentTicket), total, q);
    }

    async request(p: PortalContext, idOrRef: string) {
        assertPortalFeature(p, 'requests');
        const isUuid = /^[0-9a-f-]{36}$/i.test(idOrRef);
        const t = await this.prisma.ticket.findFirst({
            where: { ...this.requestWhere(p), ...(isUuid ? { id: idOrRef } : { reference: { equals: idOrRef, mode: 'insensitive' } }) },
            select: {
                ...TICKET_PUBLIC_SELECT,
                description: true,
                conversation_id: true,
                conversations: { select: { conversation_id: true } },
                requester_user: USER_PUBLIC,
                task_links: { where: { task: { customer_visible: true } }, select: { task: { select: { title: true, completed_at: true, status: { select: { name: true, category: true } } } } } },
                csat_ratings: { orderBy: { requested_at: 'desc' }, take: 1, select: { id: true, rating: true, comment: true, submitted_at: true, requested_at: true, expires_at: true } },
            },
        });
        if (!t) throw new NotFoundException({ message: 'Request not found', code: 'request_not_found' });
        const convIds = [t.conversation_id, ...t.conversations.map((c) => c.conversation_id)].filter(Boolean) as string[];
        const messages = convIds.length
            ? await this.prisma.supportMessage.findMany({
                where: { conversation_id: { in: convIds }, kind: { in: PUBLIC_MESSAGE_KINDS }, deleted_at: null },
                orderBy: { created_at: 'asc' },
                select: { id: true, kind: true, body: true, created_at: true, author: AGENT_PUBLIC, author_user: USER_PUBLIC, author_name: true, attachments: { select: { id: true, file_name: true, mime_type: true, size_bytes: true, document_id: true } } },
            })
            : [];
        const { conversation_id, conversations, csat_ratings, task_links, ...rest } = t;
        void conversation_id; void conversations;
        const rating = csat_ratings[0];
        const now = new Date();
        return {
            ...presentTicket(rest),
            messages: messages.map((m) => ({ ...m, author_name: m.kind === 'CUSTOMER' ? m.author_name : null, mine: m.author_user?.id === p.user_id })),
            linked_work: task_links.map((l) => l.task),
            can_edit: !rest.assignee_membership_id && rest.status?.category === 'NEW' && p.can('portal.requests.create'),
            can_reply: p.can('portal.requests.create') && rest.status?.category !== 'CLOSED',
            rating: rating
                ? { submitted: !!rating.submitted_at, rating: rating.rating, comment: rating.comment, can_rate: !rating.submitted_at && rating.requested_at <= now && (!rating.expires_at || rating.expires_at > now) }
                : null,
        };
    }

    /**
     * Ids a live-update subscription may follow (portal socket `thread.watch`): one request with its conversations, or one
     * conversation. Same visibility rules as the thread endpoints; throws 404 otherwise.
     */
    async liveThread(p: PortalContext, target: { request_id?: string; conversation_id?: string }): Promise<{ ticket_ids: string[]; conversation_ids: string[] }> {
        if (target.request_id) {
            assertPortalFeature(p, 'requests');
            const isUuid = /^[0-9a-f-]{36}$/i.test(target.request_id);
            const t = await this.prisma.ticket.findFirst({
                where: { ...this.requestWhere(p), ...(isUuid ? { id: target.request_id } : { reference: { equals: target.request_id, mode: 'insensitive' } }) },
                select: { id: true, conversation_id: true, conversations: { select: { conversation_id: true } } },
            });
            if (!t) throw new NotFoundException({ message: 'Request not found', code: 'request_not_found' });
            return { ticket_ids: [t.id], conversation_ids: [t.conversation_id, ...t.conversations.map((c) => c.conversation_id)].filter((x): x is string => !!x) };
        }
        if (target.conversation_id) {
            assertPortalFeature(p, 'conversations');
            const c = await this.prisma.supportConversation.findFirst({ where: { ...this.conversationWhere(p), id: target.conversation_id }, select: { id: true } });
            if (!c) throw new NotFoundException({ message: 'Conversation not found', code: 'conversation_not_found' });
            return { ticket_ids: [], conversation_ids: [c.id] };
        }
        throw new NotFoundException({ message: 'Nothing to follow', code: 'thread_not_found' });
    }

    async createRequest(p: PortalContext, dto: CreatePortalRequestDto) {
        assertPortalFeature(p, 'requests');
        if (dto.project_id) {
            const ids = await this.visibleProjectIds(p);
            if (!ids.includes(dto.project_id)) throw new NotFoundException({ message: 'Project not found', code: 'project_not_found' });
        }
        const [route, user] = await Promise.all([
            this.portalInbox.route(p.organization_id),
            this.prisma.user.findUniqueOrThrow({ where: { id: p.user_id }, select: USER_SUMMARY_SELECT }),
        ]);
        const name = user.display_name || [user.first_name, user.last_name].filter(Boolean).join(' ') || null;
        const ticket = await this.tickets.create(
            p.actor,
            { subject: dto.subject, description: dto.description, type: dto.type, priority: dto.priority ?? 'NORMAL', project_id: dto.project_id, customer_visible: true },
            { user_id: p.user_id, customer_id: p.customer_id, name, email: user.email, inbox_id: route.inbox_id, channel_id: route.channel_id },
        );
        await this.audit.record(p.actor, 'portal.request.created', { resource_type: 'ticket', resource_id: ticket.id, metadata: { reference: ticket.reference, portal_membership_id: p.portal_membership_id } });
        return this.request(p, ticket.id);
    }

    async updateRequest(p: PortalContext, id: string, dto: UpdatePortalRequestDto) {
        const t = await this.request(p, id);
        if (!t.can_edit) throw new ConflictException({ message: 'The team is already working on this request. Add a reply instead', code: 'request_locked' });
        await this.prisma.ticket.update({ where: { id: t.id }, data: dto });
        await this.audit.record(p.actor, 'portal.request.updated', { resource_type: 'ticket', resource_id: t.id, metadata: { after: dto } });
        this.events.publish(p.actor, { event_key: 'support.ticket.updated', module: ModuleKey.SUPPORT, entity_type: 'TICKET', entity_id: t.id, payload: { reference: t.reference, via: 'portal' }, changes: dto as Record<string, unknown> });
        return this.request(p, t.id);
    }

    async replyToRequest(p: PortalContext, id: string, body: string) {
        const t = await this.request(p, id);
        if (!t.can_reply) throw new ConflictException({ message: 'This request is closed. Open a new request instead', code: 'request_closed' });
        const user = await this.prisma.user.findUniqueOrThrow({ where: { id: p.user_id }, select: USER_SUMMARY_SELECT });
        const name = user.display_name || [user.first_name, user.last_name].filter(Boolean).join(' ') || null;
        // The Client portal channel of a reply that opens the request's conversation (created on the first portal message).
        const route = await this.portalInbox.route(p.organization_id);
        const conversationId = await this.prisma.$transaction(async (tx) => {
            const ticket = await tx.ticket.findUniqueOrThrow({ where: { id: t.id } });
            let convId = ticket.conversation_id;
            if (!convId) {
                const c = await tx.supportConversation.create({ data: { organization_id: p.organization_id, inbox_id: ticket.inbox_id ?? route.inbox_id, channel_id: route.channel_id, channel_type: 'PORTAL', subject: ticket.subject, company_id: p.customer_id, customer_user_id: p.user_id, customer_name: name, customer_email: user.email, assignee_membership_id: ticket.assignee_membership_id, team_id: ticket.team_id } });
                await tx.ticket.update({ where: { id: ticket.id }, data: { conversation_id: c.id } });
                convId = c.id;
            }
            await this.conversations.addMessage(tx, convId, { kind: 'CUSTOMER', body, author_user_id: p.user_id, author_name: name, author_email: user.email, channel_type: 'PORTAL' });
            return convId;
        });
        await this.audit.record(p.actor, 'portal.request.replied', { resource_type: 'ticket', resource_id: t.id });
        // conversation_id: the agents' live inbox refreshes the conversation the reply landed in.
        this.events.publish(p.actor, { event_key: 'support.ticket.customer_replied', module: ModuleKey.SUPPORT, entity_type: 'TICKET', entity_id: t.id, payload: { reference: t.reference, via: 'portal', conversation_id: conversationId } });
        return this.request(p, t.id);
    }

    async rateRequest(p: PortalContext, id: string, rating: number, comment?: string) {
        const t = await this.request(p, id);
        const row = await this.prisma.supportCsatRating.findFirst({ where: { ticket_id: t.id, organization_id: p.organization_id, submitted_at: null }, orderBy: { requested_at: 'desc' } });
        if (!row || row.requested_at > new Date()) throw new ConflictException({ message: 'There is nothing to rate yet', code: 'csat_not_requested' });
        return this.csat.submit(row, rating, comment, p.user_id);
    }

    // ---------------------------------------------------------------------------------------------
    // Support conversations (messages, 13 §5)
    // ---------------------------------------------------------------------------------------------

    /**
     * Chats the customer sees under Messages. A chat that is the thread of a request they can see (opened in the portal, or
     * turned into a ticket by the team) belongs to that request and shows only under Requests.
     * Conditions sit in AND so callers can add their own OR without replacing the customer filter.
     */
    private conversationWhere(p: PortalContext): Prisma.SupportConversationWhereInput {
        const request = this.requestWhere(p);
        return {
            organization_id: p.organization_id,
            merged_into_conversation_id: null,
            AND: [
                { OR: [{ customer_user_id: p.user_id }, { company_id: p.customer_id, channel_type: 'PORTAL' }] },
                { primary_tickets: { none: request } },
                { ticket_links: { none: { ticket: request } } },
            ],
        };
    }

    async conversationsList(p: PortalContext, q: PortalListQuery) {
        assertPortalFeature(p, 'conversations');
        const where = this.conversationWhere(p);
        const [rows, total] = await Promise.all([
            this.prisma.supportConversation.findMany({
                where,
                ...skipTake(q),
                orderBy: [{ last_message_at: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
                select: {
                    id: true, subject: true, status: true, channel_type: true, last_message_at: true, created_at: true, customer_last_read_at: true, last_agent_message_at: true,
                    primary_tickets: { where: { customer_visible: true }, select: { id: true, reference: true }, take: 1 },
                    messages: { where: { kind: { in: PUBLIC_MESSAGE_KINDS }, deleted_at: null }, orderBy: { created_at: 'desc' }, take: 1, select: { body: true, kind: true, created_at: true } },
                },
            }),
            this.prisma.supportConversation.count({ where }),
        ]);
        return paginate(
            rows.map(({ messages, primary_tickets, ...c }) => ({
                ...c,
                status: c.status === 'RESOLVED' ? 'RESOLVED' : 'OPEN',
                ticket: primary_tickets[0] ?? null,
                last_message: messages[0] ? { ...messages[0], body: messages[0].body.slice(0, 200) } : null,
                unread: !!c.last_agent_message_at && (!c.customer_last_read_at || c.customer_last_read_at < c.last_agent_message_at),
            })),
            total,
            q,
        );
    }

    async conversation(p: PortalContext, id: string) {
        assertPortalFeature(p, 'conversations');
        const c = await this.prisma.supportConversation.findFirst({
            where: { ...this.conversationWhere(p), id },
            select: {
                id: true, subject: true, status: true, channel_type: true, created_at: true,
                primary_tickets: { where: { customer_visible: true }, select: { id: true, reference: true }, take: 1 },
                messages: {
                    where: { kind: { in: PUBLIC_MESSAGE_KINDS }, deleted_at: null },
                    orderBy: { created_at: 'asc' },
                    select: { id: true, kind: true, body: true, created_at: true, author: AGENT_PUBLIC, author_user: USER_PUBLIC, author_name: true },
                },
            },
        });
        if (!c) throw new NotFoundException({ message: 'Conversation not found', code: 'conversation_not_found' });
        await this.prisma.supportConversation.update({ where: { id }, data: { customer_last_read_at: new Date() } });
        const { primary_tickets, ...rest } = c;
        return { ...rest, status: c.status === 'RESOLVED' ? 'RESOLVED' : 'OPEN', ticket: primary_tickets[0] ?? null, messages: c.messages.map((m) => ({ ...m, author_name: m.kind === 'CUSTOMER' ? m.author_name : null, mine: m.author_user?.id === p.user_id })) };
    }

    /** The company's chat under Messages: its latest portal conversation that is not the thread of a request. */
    private companyChat(p: PortalContext) {
        return this.prisma.supportConversation.findFirst({
            where: { AND: [this.conversationWhere(p), { company_id: p.customer_id, channel_type: 'PORTAL' }] },
            orderBy: [{ last_message_at: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: { id: true },
        });
    }

    /**
     * Send a message to the team in the company's one chat: everyone of the company writes in the same conversation (each
     * message keeps its author). The chat is created with the first message, so the agency's inbox holds no empty chats.
     */
    async startConversation(p: PortalContext, dto: StartPortalConversationDto) {
        assertPortalFeature(p, 'conversations');
        const existing = await this.companyChat(p);
        if (existing) return this.postConversationMessage(p, existing.id, dto.body);
        const [route, user, company] = await Promise.all([
            this.portalInbox.route(p.organization_id),
            this.prisma.user.findUniqueOrThrow({ where: { id: p.user_id }, select: USER_SUMMARY_SELECT }),
            this.prisma.crmCompany.findUnique({ where: { id: p.customer_id }, select: { name: true } }),
        ]);
        const name = user.display_name || [user.first_name, user.last_name].filter(Boolean).join(' ') || null;
        const subject = dto.subject || company?.name || name || 'Portal chat';
        const conv = await this.prisma.$transaction(async (tx) => {
            const c = await tx.supportConversation.create({ data: { organization_id: p.organization_id, inbox_id: route.inbox_id, channel_id: route.channel_id, channel_type: 'PORTAL', subject, company_id: p.customer_id, customer_user_id: p.user_id, customer_name: name, customer_email: user.email } });
            await this.conversations.addMessage(tx, c.id, { kind: 'CUSTOMER', body: dto.body, author_user_id: p.user_id, author_name: name, author_email: user.email, channel_type: 'PORTAL' });
            return c;
        });
        await this.audit.record(p.actor, 'portal.conversation.started', { resource_type: 'support_conversation', resource_id: conv.id });
        this.events.publish(p.actor, { event_key: 'support.conversation.created', module: ModuleKey.SUPPORT, entity_type: 'SUPPORT_CONVERSATION', entity_id: conv.id, payload: { subject, channel_type: 'PORTAL', company_id: p.customer_id, via: 'portal' }, activity: { summary: `New portal message: ${subject}`, company_id: p.customer_id } });
        return this.conversation(p, conv.id);
    }

    async postConversationMessage(p: PortalContext, id: string, body: string) {
        await this.conversation(p, id);
        const user = await this.prisma.user.findUniqueOrThrow({ where: { id: p.user_id }, select: USER_SUMMARY_SELECT });
        const name = user.display_name || [user.first_name, user.last_name].filter(Boolean).join(' ') || null;
        await this.prisma.$transaction((tx) => this.conversations.addMessage(tx, id, { kind: 'CUSTOMER', body, author_user_id: p.user_id, author_name: name, author_email: user.email, channel_type: 'PORTAL' }));
        await this.audit.record(p.actor, 'portal.conversation.replied', { resource_type: 'support_conversation', resource_id: id });
        this.events.publish(p.actor, { event_key: 'support.conversation.customer_replied', module: ModuleKey.SUPPORT, entity_type: 'SUPPORT_CONVERSATION', entity_id: id, payload: { via: 'portal' } });
        return this.conversation(p, id);
    }

    // ---------------------------------------------------------------------------------------------
    // Documents, proposals, contracts, invoices
    // ---------------------------------------------------------------------------------------------

    async documents(p: PortalContext, q: PortalListQuery) {
        assertPortalFeature(p, 'documents');
        const projectIds = await this.visibleProjectIds(p);
        const where: Prisma.DocumentWhereInput = {
            organization_id: p.organization_id,
            customer_visible: true,
            deleted_at: null,
            archived_at: null,
            OR: [{ company_id: p.customer_id }, { project_id: { in: projectIds } }],
            ...(q.project_id && { project_id: q.project_id }),
            ...(q.search && { AND: [{ OR: [{ title: { contains: q.search, mode: 'insensitive' } }, { filename: { contains: q.search, mode: 'insensitive' } }] }] }),
        };
        const [rows, total] = await Promise.all([
            this.prisma.document.findMany({ where, ...skipTake(q), orderBy: { created_at: 'desc' }, select: { id: true, title: true, filename: true, mimetype: true, size: true, url: true, created_at: true, updated_at: true, uploaded_via_portal: true, project: { select: { id: true, name: true } } } }),
            this.prisma.document.count({ where }),
        ]);
        return paginate(rows.map((d) => ({ ...d, size: d.size === null ? null : Number(d.size) })), total, q);
    }

    async proposals(p: PortalContext, q: PortalListQuery) {
        assertPortalFeature(p, 'proposals');
        const where: Prisma.ProposalWhereInput = { organization_id: p.organization_id, company_id: p.customer_id, archived_at: null, status: { in: [...VISIBLE_PROPOSAL_STATUSES] } };
        const [rows, total] = await Promise.all([
            this.prisma.proposal.findMany({ where, ...skipTake(q), orderBy: { sent_at: { sort: 'desc', nulls: 'last' } }, select: { id: true, number: true, title: true, status: true, currency: true, gross_total: true, recurring_monthly: true, valid_until: true, sent_at: true, accepted_at: true, rejected_at: true } }),
            this.prisma.proposal.count({ where }),
        ]);
        return paginate(rows.map((r) => ({ ...r, can_accept: p.can('portal.proposals.accept') && ['SENT', 'VIEWED'].includes(r.status) })), total, q);
    }

    async contracts(p: PortalContext, q: PortalListQuery) {
        assertPortalFeature(p, 'contracts');
        const where = this.contractWhere(p);
        const [rows, total] = await Promise.all([
            this.prisma.contract.findMany({ where, ...skipTake(q), orderBy: { updated_at: 'desc' }, select: { id: true, number: true, title: true, status: true, currency: true, total_value: true, start_date: true, end_date: true, renewal_date: true, signature_date: true } }),
            this.prisma.contract.count({ where }),
        ]);
        return paginate(rows.map((r) => ({ ...r, awaiting_signature: AWAITING_SIGNATURE.includes(r.status) })), total, q);
    }

    private contractWhere(p: PortalContext): Prisma.ContractWhereInput {
        return this.contractsService.customerVisibleWhere(p.organization_id, p.customer_id);
    }

    /**
     * The version a customer may read (04 §24, §61): the newest one sent for signature, signed, or marked customer-visible.
     * Drafts and internal revisions are never returned. Shared with the PDF download.
     */
    async customerContractVersion(p: PortalContext, contractId: string) {
        assertPortalFeature(p, 'contracts');
        const contract = await this.prisma.contract.findFirst({ where: { ...this.contractWhere(p), id: contractId }, select: { id: true, number: true } });
        if (!contract) throw new NotFoundException({ message: 'Contract not found', code: 'contract_not_found' });
        const version = await this.prisma.contractVersion.findFirst({
            where: { contract_id: contract.id, OR: [{ status: { in: ['LOCKED_FOR_SIGNATURE', 'SIGNED'] } }, { customer_visible: true, status: { not: 'DRAFT' } }] },
            orderBy: { version_number: 'desc' },
            select: { id: true, label: true, status: true, signed_at: true, variables: true },
        });
        return { contract, version };
    }

    /** One contract with the readable text of its customer version (sections and parties). */
    async contract(p: PortalContext, id: string) {
        const { version } = await this.customerContractVersion(p, id);
        const [c, sections] = await Promise.all([
            this.prisma.contract.findUniqueOrThrow({
                where: { id },
                select: {
                    id: true, number: true, title: true, status: true, currency: true, total_value: true, start_date: true, end_date: true, renewal_date: true, signature_date: true, effective_date: true, language: true,
                    type: { select: { name: true } },
                    parties: { orderBy: { sort_order: 'asc' }, select: { party_type: true, legal_name: true, vat_number: true, registration_number: true } },
                },
            }),
            version ? this.prisma.contractSection.findMany({ where: { version_id: version.id }, orderBy: { sort_order: 'asc' }, select: { key: true, title: true, body: true, is_appendix: true } }) : Promise.resolve([]),
        ]);
        await this.audit.record(p.actor, 'portal.contract.viewed', { resource_type: 'contract', resource_id: id, metadata: { portal_membership_id: p.portal_membership_id, version_id: version?.id ?? null } });
        return {
            ...c,
            version: version ? { id: version.id, label: version.label, status: version.status, signed_at: version.signed_at } : null,
            sections: version ? await this.contractVariables.fillSections(id, sections, version.variables) : sections,
            awaiting_signature: AWAITING_SIGNATURE.includes(c.status),
            can_sign: AWAITING_SIGNATURE.includes(c.status) && p.can('portal.contracts.sign'),
            can_download: !!version,
        };
    }

    async invoices(p: PortalContext, q: PortalListQuery) {
        assertPortalFeature(p, 'billing');
        const where: Prisma.InvoiceWhereInput = {
            organization_id: p.organization_id,
            company_id: p.customer_id,
            status: { notIn: [...HIDDEN_INVOICE_STATUSES] },
            ...(q.status === 'outstanding' && { status: { in: ['OPEN', 'PENDING', 'OVERDUE', 'PARTIALLY_PAID'] } }),
            ...(q.status === 'paid' && { status: 'PAID' }),
        };
        const [rows, total, outstanding] = await Promise.all([
            this.prisma.invoice.findMany({
                where,
                ...skipTake(q),
                orderBy: [{ issue_date: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
                select: {
                    id: true, number: true, status: true, currency: true, issue_date: true, due_date: true, total: true, amount_paid: true, amount_due: true, paid_at: true, hosted_invoice_url: true,
                    project: { select: { id: true, name: true } },
                    payment_links: { where: { status: 'ACTIVE' }, select: { url: true }, take: 1 },
                },
            }),
            this.prisma.invoice.count({ where }),
            this.prisma.invoice.groupBy({ by: ['currency'], where: { organization_id: p.organization_id, company_id: p.customer_id, status: { in: ['OPEN', 'PENDING', 'OVERDUE', 'PARTIALLY_PAID'] } }, _sum: { amount_due: true }, _count: { _all: true } }),
        ]);
        const canPay = p.can('portal.invoices.pay');
        return {
            ...paginate(
                rows.map(({ payment_links, hosted_invoice_url, ...i }) => ({
                    ...i,
                    pay_url: canPay && ['OPEN', 'PENDING', 'OVERDUE', 'PARTIALLY_PAID'].includes(i.status) ? hosted_invoice_url ?? payment_links[0]?.url ?? null : null,
                })),
                total,
                q,
            ),
            outstanding: outstanding.map((o) => ({ currency: o.currency, amount_due: o._sum.amount_due, count: o._count._all })),
        };
    }

    // ---------------------------------------------------------------------------------------------
    // Knowledge base (PUBLIC + CUSTOMERS articles)
    // ---------------------------------------------------------------------------------------------

    async knowledgeHome(p: PortalContext) {
        assertPortalFeature(p, 'knowledge');
        const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: p.organization_id }, select: { id: true, display_name: true, slug: true, logo_key: true } });
        return this.knowledge.helpCenterFor(org, true);
    }

    async knowledgeArticles(p: PortalContext, q: PortalListQuery & { category?: string }) {
        assertPortalFeature(p, 'knowledge');
        return this.knowledge.publicArticles('', { page: q.page, limit: q.limit, order_direction: 'desc', search: q.search, category: q.category }, true, p.organization_id);
    }

    async knowledgeArticle(p: PortalContext, slug: string) {
        assertPortalFeature(p, 'knowledge');
        return this.knowledge.publicArticle('', slug, true, p.organization_id);
    }

    async knowledgeFeedback(p: PortalContext, slug: string, isHelpful: boolean, comment?: string) {
        assertPortalFeature(p, 'knowledge');
        return this.knowledge.feedback('', slug, { is_helpful: isHelpful, comment }, p.user_id, true, p.organization_id);
    }

    // ---------------------------------------------------------------------------------------------
    // Company & team
    // ---------------------------------------------------------------------------------------------

    async company(p: PortalContext) {
        const [company, billing, contacts, pending] = await Promise.all([
            this.prisma.crmCompany.findFirst({ where: { id: p.customer_id, organization_id: p.organization_id }, select: { id: true, name: true, legal_name: true, website: true, email: true, phone: true, vat_number: true, tax_id: true, registration_number: true, address: true } }),
            // 08 "Customer Billing": the same billing details the agency sees on /billing/customers/:id (no internal notes, terms or payment setup).
            this.prisma.billingProfile.findFirst({ where: { organization_id: p.organization_id, company_id: p.customer_id }, select: BILLING_PUBLIC_SELECT }),
            this.prisma.crmContact.findMany({ where: { company_id: p.customer_id, organization_id: p.organization_id, archived_at: null }, select: { id: true, first_name: true, last_name: true, job_title: true, email: true, phone: true, mobile: true }, orderBy: { first_name: 'asc' }, take: 100 }),
            this.prisma.customerPortalProfileChangeRequest.findMany({ where: { organization_id: p.organization_id, company_id: p.customer_id, status: 'PENDING' }, select: { id: true, target: true, contact_id: true, changes: true, created_at: true }, orderBy: { created_at: 'desc' } }),
        ]);
        if (!company) throw new NotFoundException({ message: 'Company not found', code: 'company_not_found' });
        return {
            company,
            billing,
            contacts,
            pending_changes: pending,
            can_edit: p.can('portal.users.manage') || p.can('portal.settings.manage'),
            editable_company_fields: COMPANY_EDITABLE,
            editable_contact_fields: CONTACT_EDITABLE,
            editable_billing_fields: BILLING_EDITABLE,
        };
    }

    /** The record a change targets, pinned to the caller's company; billing details may not exist yet (created on apply). */
    private async profileChangeCurrent(p: PortalContext, target: PortalProfileChangeTarget, contactId?: string): Promise<Record<string, unknown>> {
        const where = { organization_id: p.organization_id };
        if (target === 'CONTACT') {
            const c = contactId ? await this.prisma.crmContact.findFirst({ where: { ...where, id: contactId, company_id: p.customer_id } }) : null;
            if (!c) throw new NotFoundException({ message: 'Contact not found', code: 'contact_not_found' });
            return c as unknown as Record<string, unknown>;
        }
        if (target === 'BILLING_PROFILE') {
            return ((await this.prisma.billingProfile.findFirst({ where: { ...where, company_id: p.customer_id }, select: BILLING_PUBLIC_SELECT })) ?? {}) as Record<string, unknown>;
        }
        const c = await this.prisma.crmCompany.findFirst({ where: { ...where, id: p.customer_id } });
        if (!c) throw new NotFoundException({ message: 'Company not found', code: 'company_not_found' });
        return c as unknown as Record<string, unknown>;
    }

    async requestProfileChange(p: PortalContext, dto: ProfileChangeRequestDto) {
        const target: PortalProfileChangeTarget = dto.contact_id ? 'CONTACT' : dto.target ?? 'COMPANY';
        if (target === 'CONTACT' && !dto.contact_id) throw new BadRequestException({ message: 'Choose the contact to edit', code: 'contact_required' });
        const current = await this.profileChangeCurrent(p, target, dto.contact_id);
        const changes = buildChangeSet(current, dto.changes, EDITABLE_FIELDS[target]);
        if (target === 'BILLING_PROFILE' && 'legal_name' in changes && !changes.legal_name.to) throw new BadRequestException({ message: 'The legal name cannot be empty', code: 'profile_field_invalid' });
        const settings = await this.prisma.customerPortalSettings.findUnique({ where: { organization_id: p.organization_id }, select: { profile_changes_require_approval: true } });
        const auto = settings ? !settings.profile_changes_require_approval : false;
        const row = await this.prisma.$transaction(async (tx) => {
            const r = await tx.customerPortalProfileChangeRequest.create({
                data: { organization_id: p.organization_id, company_id: p.customer_id, target, contact_id: target === 'CONTACT' ? dto.contact_id! : null, requested_by_user_id: p.user_id, changes: changes as Prisma.InputJsonValue, status: auto ? 'AUTO_APPLIED' : 'PENDING', ...(auto && { reviewed_at: new Date() }) },
            });
            if (auto) await applyChangeSet(tx, r);
            return r;
        });
        const label = PROFILE_TARGET_LABEL[target];
        await this.audit.record(p.actor, auto ? 'portal.profile_change.auto_applied' : 'portal.profile_change.requested', { resource_type: 'customer_portal_profile_change_request', resource_id: row.id, metadata: { company_id: p.customer_id, target, contact_id: dto.contact_id, changes } });
        // A pending change waits for the agency: everyone who reviews profile changes for this customer is asked.
        const review = auto ? null : await Promise.all([
            this.authorization.membersWithPermission(p.organization_id, 'portal.profile_changes.review', { record: { customer_id: p.customer_id } }),
            this.prisma.crmCompany.findFirst({ where: { id: p.customer_id, organization_id: p.organization_id }, select: { name: true } }),
        ]);
        const ask = review ? { approver_membership_ids: review[0], link: '/client-portal/profile-changes', notification_title: `${review[1]?.name ?? 'A customer'} proposed changes to ${label}` } : {};
        this.events.publish(p.actor, { event_key: auto ? 'portal.profile_change.applied' : 'portal.profile_change.requested', module: M, entity_kind: 'customer_portal_profile_change_request', entity_id: row.id, payload: { company_id: p.customer_id, target, fields: Object.keys(changes), ...ask }, activity: { summary: `Customer ${auto ? 'updated' : 'proposed changes to'} ${label}`, company_id: p.customer_id } });
        return row;
    }

    async team(p: PortalContext) {
        const [members, invitations, roles] = await Promise.all([
            this.prisma.customerPortalMembership.findMany({
                where: { organization_id: p.organization_id, customer_id: p.customer_id, status: { in: ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'] } },
                select: { id: true, status: true, joined_at: true, last_active_at: true, user: { select: { id: true, email: true, display_name: true, first_name: true, last_name: true, profile_photo_key: true } }, role: { select: { id: true, name: true, slug: true } } },
                orderBy: { joined_at: 'asc' },
            }),
            p.can('portal.users.manage') ? this.invitations.list(p.organization_id, { company_id: p.customer_id, status: 'PENDING', take: 50 }) : Promise.resolve(null),
            p.can('portal.users.manage') ? this.invitations.customerRoles(p.organization_id) : Promise.resolve([]),
        ]);
        return {
            members: members.map((m) => ({ ...m, is_me: m.user.id === p.user_id })),
            invitations: invitations?.rows.map(({ invited_by, ...i }) => ({ ...i, invited_by: invited_by ? { display_name: invited_by.display_name } : null })) ?? [],
            roles: roles.map(({ organization_id, ...r }) => { void organization_id; return r; }),
            can_manage: p.can('portal.users.manage'),
        };
    }

    async inviteColleagues(p: PortalContext, dto: PortalTeamInviteDto) {
        if (dto.role_id) {
            // A customer may not hand out more portal access than they hold themselves.
            const role = (await this.invitations.customerRoles(p.organization_id)).find((r) => r.id === dto.role_id);
            if (!role) throw new NotFoundException({ message: 'Role not found', code: 'customer_role_not_found' });
            const extra = role.permissions.filter((k) => !p.can(k));
            if (extra.length) throw new ForbiddenException({ message: 'You cannot give more access than you have', code: 'portal_role_escalation', permissions: extra });
        }
        const res = await this.invitations.invite(p.actor, { company_id: p.customer_id, invitees: dto.emails.map((email) => ({ email, role_id: dto.role_id })), message: dto.message });
        // Invite links are returned only to agency admins; customers rely on the email.
        return { results: res.results.map(({ invite_url, ...r }) => { void invite_url; return r; }) };
    }

    async cancelInvitation(p: PortalContext, id: string) {
        return this.invitations.cancel(p.actor, id, p.customer_id);
    }

    async updateTeamMember(p: PortalContext, id: string, dto: PortalTeamUpdateDto) {
        const m = await this.prisma.customerPortalMembership.findFirst({ where: { id, organization_id: p.organization_id, customer_id: p.customer_id } });
        if (!m) throw new NotFoundException({ message: 'Team member not found', code: 'portal_user_not_found' });
        if (m.user_id === p.user_id) throw new ForbiddenException({ message: 'You cannot change your own access', code: 'portal_self_change' });
        if (dto.role_id) {
            const role = (await this.invitations.customerRoles(p.organization_id)).find((r) => r.id === dto.role_id);
            if (!role) throw new NotFoundException({ message: 'Role not found', code: 'customer_role_not_found' });
            const extra = role.permissions.filter((k) => !p.can(k));
            if (extra.length) throw new ForbiddenException({ message: 'You cannot give more access than you have', code: 'portal_role_escalation', permissions: extra });
        }
        const row = await this.prisma.customerPortalMembership.update({
            where: { id },
            data: { ...(dto.role_id && { role_id: dto.role_id }), ...(dto.status && { status: dto.status, deactivated_at: dto.status === 'DEACTIVATED' ? new Date() : null }) },
            select: { id: true, status: true, role: { select: { id: true, name: true } } },
        });
        await this.audit.record(p.actor, dto.status === 'DEACTIVATED' ? 'portal.user.deactivated' : dto.status === 'ACTIVE' ? 'portal.user.active' : 'portal.user.role_changed', { resource_type: 'customer_portal_membership', resource_id: id, metadata: { before: { role_id: m.role_id, status: m.status }, after: dto, by_portal_membership_id: p.portal_membership_id } });
        this.events.publish(p.actor, { event_key: 'portal.user.updated', module: M, entity_kind: 'customer_portal_membership', entity_id: id, changes: dto as Record<string, unknown>, payload: { customer_id: p.customer_id } });
        return row;
    }

    // ---------------------------------------------------------------------------------------------
    // Dashboard (07 §3)
    // ---------------------------------------------------------------------------------------------

    /** Counts of what waits for the customer, for the navigation badges. Same filters and permissions as the lists. */
    async attention(p: PortalContext): Promise<PortalAttentionCounts> {
        const on = (f: PortalFeature, ...keys: string[]) => p.features[f] && keys.every((k) => p.can(k));
        const zero = Promise.resolve(0);
        const [approvals, requests, messages, proposals, contracts, billing] = await Promise.all([
            on('projects', 'portal.deliverables.approve')
                ? this.visibleProjectIds(p).then((ids) =>
                    this.prisma.projectDeliverable.count({
                        where: {
                            project_id: { in: ids }, customer_visible: true, status: { in: AWAITING_CUSTOMER_STATUSES },
                            // Same rule as mayDecide: no named approvers, or you are one of them.
                            OR: [{ approvers: { none: {} } }, { approvers: { some: { portal_membership_id: p.portal_membership_id } } }],
                        },
                    }))
                : null,
            on('requests', 'portal.requests.read') ? this.prisma.ticket.count({ where: { ...this.requestWhere(p), status: { category: 'PENDING_CUSTOMER' } } }) : null,
            on('conversations', 'portal.conversations.participate')
                ? this.prisma.supportConversation.count({
                    where: {
                        // AND: conversationWhere already uses OR (own conversations or the company's portal ones).
                        AND: [
                            this.conversationWhere(p),
                            { last_agent_message_at: { not: null } },
                            { OR: [{ customer_last_read_at: null }, { customer_last_read_at: { lt: this.prisma.supportConversation.fields.last_agent_message_at } }] },
                        ],
                    },
                })
                : null,
            on('proposals', 'portal.proposals.read') ? (p.can('portal.proposals.accept') ? this.prisma.proposal.count({ where: { organization_id: p.organization_id, company_id: p.customer_id, archived_at: null, status: { in: ['SENT', 'VIEWED'] } } }) : zero) : null,
            on('contracts', 'portal.contracts.read') ? (p.can('portal.contracts.sign') ? this.prisma.contract.count({ where: { AND: [this.contractWhere(p), { status: { in: AWAITING_SIGNATURE } }] } }) : zero) : null,
            on('billing', 'portal.invoices.read') ? this.prisma.invoice.count({ where: { organization_id: p.organization_id, company_id: p.customer_id, status: { in: ['OPEN', 'PENDING', 'OVERDUE', 'PARTIALLY_PAID'] } } }) : null,
        ]);
        return { approvals, requests, messages, agreements: proposals === null && contracts === null ? null : (proposals ?? 0) + (contracts ?? 0), billing };
    }

    async dashboard(p: PortalContext) {
        const show = (f: PortalFeature, key: string) => p.features[f] && p.can(key);
        const [projects, approvals, requests, invoices, documents, conversations, incidents] = await Promise.all([
            show('projects', 'portal.projects.read') ? this.projects(p, { page: 1, limit: 5, order_direction: 'desc' }) : null,
            show('projects', 'portal.deliverables.approve') ? this.approvals(p, { page: 1, limit: 5, order_direction: 'desc' }) : null,
            show('requests', 'portal.requests.read') ? this.requests(p, { page: 1, limit: 5, order_direction: 'desc', status: 'open' }) : null,
            show('billing', 'portal.invoices.read') ? this.invoices(p, { page: 1, limit: 5, order_direction: 'desc', status: 'outstanding' }) : null,
            show('documents', 'portal.documents.read') ? this.documents(p, { page: 1, limit: 5, order_direction: 'desc' }) : null,
            show('conversations', 'portal.conversations.participate') ? this.conversationsList(p, { page: 1, limit: 5, order_direction: 'desc' }) : null,
            this.prisma.supportIncidentUpdate.findMany({
                where: { organization_id: p.organization_id, customer_visible: true, created_at: { gte: new Date(Date.now() - 14 * 86400_000) }, incident: { status: { not: 'DISMISSED' }, deleted_at: null } },
                orderBy: { created_at: 'desc' },
                take: 3,
                select: { id: true, status: true, body: true, created_at: true, incident: { select: { title: true, severity: true, status: true } } },
            }),
        ]);
        return {
            projects: projects ? { items: projects.data, total: projects.pagination.total } : null,
            approvals: approvals ? { items: approvals.data, total: approvals.pagination.total } : null,
            requests: requests ? { items: requests.data, total: requests.pagination.total } : null,
            invoices: invoices ? { items: invoices.data, total: invoices.pagination.total, outstanding: invoices.outstanding } : null,
            documents: documents ? { items: documents.data, total: documents.pagination.total } : null,
            conversations: conversations ? { items: conversations.data, unread: conversations.data.filter((c) => c.unread).length } : null,
            announcements: incidents,
        };
    }
}
