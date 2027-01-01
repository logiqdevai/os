import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleKey, Prisma, ProposalCustomerDecision, ProposalEventType, ProposalLinkAccessMode, ProposalStatus, VerificationChannel, VerificationPurpose } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { LIVE_STATUSES, ProposalsService } from './proposals.service';
import { ProposalMailer } from './proposal-mailer.service';
import { ProposalPdfService } from './proposal-pdf.service';
import { PublicCommentDto, PublicDecisionDto, PublicEngagementDto } from './dto/proposal.dto';
import { computeTotals, maskEmail, num } from './utils/proposal.utils';
import { fillTemplateVariables } from '@/shared/utils/templates/template-variables.utils';
import { PUBLIC_ORGANIZATION_SELECT, publicOrganization } from '@/shared/utils/organization/public-organization.utils';
import { emailLabels } from '@/shared/i18n/email-labels';
import { fillLabel } from '@/shared/i18n/document-labels';
import { RateLimiter } from '../../shared/utils/rate-limiter/rate-limiter';
import { documentLabels, publicFooterLabels } from '@/shared/i18n/document-labels';
import { proposalPageLabels } from '@/shared/i18n/proposal-page-labels';
import { signaturePadLabels } from '@/shared/i18n/signing-labels';
import { externalContext } from '../../shared/authorization/utils/system-context.utils';
import { PublicRequestMeta } from './interfaces/proposal-public.interface';
import { sha256, newVerificationCode } from '../../shared/utils/crypto/hash.utils';
import { startOfUtcDay } from '../../shared/utils/dates/date.utils';

const ACCESS_TTL_MS = 24 * 3_600_000;
const CODE_TTL_MS = 10 * 60_000;

/**
 * Customer-facing proposal link (`/p/:token`). Possession of the unguessable token = read access to the SENT version only.
 * Only the sha256 of the token is stored. Internal sections, internal comments, costs and staff data are never returned.
 */
@Injectable()
export class ProposalPublicService {
    private readonly limiter = new RateLimiter(60, 60_000);
    private readonly codeLimiter = new RateLimiter(5, 15 * 60_000);
    private readonly beaconLimiter = new RateLimiter(20, 60_000);

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly proposals: ProposalsService,
        private readonly mailer: ProposalMailer,
        private readonly config: ConfigService,
        private readonly pdf: ProposalPdfService,
    ) { }

    private throttle(meta: PublicRequestMeta) {
        if (!this.limiter.allow(meta.ip ?? 'unknown')) throw new HttpException({ message: 'Too many requests. Try again in a minute.', code: 'rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
    }

    private async load(token: string) {
        if (!token || token.length < 20) throw new NotFoundException({ message: 'This link is not valid', code: 'proposal_link_invalid' });
        const link = await this.prisma.proposalAccessToken.findUnique({
            where: { token_hash: sha256(token) },
            include: {
                proposal: {
                    include: {
                        organization: { select: { id: true, ...PUBLIC_ORGANIZATION_SELECT } },
                        company: { select: { name: true } },
                        contact: { select: { id: true, first_name: true, last_name: true, email: true } },
                    },
                },
            },
        });
        const p = link && !link.revoked_at ? link.proposal : null;
        if (!p || !p.sent_version_id) throw new NotFoundException({ message: 'This link is not valid', code: 'proposal_link_invalid' });
        // Lazy expiry (the hourly job does the same for proposals nobody opens).
        if (LIVE_STATUSES.includes(p.status) && p.valid_until && p.valid_until < startOfUtcDay(new Date())) {
            await this.prisma.proposal.update({ where: { id: p.id }, data: { status: ProposalStatus.EXPIRED, expired_at: new Date() } });
            await this.prisma.proposalEvent.create({ data: { proposal_id: p.id, type: ProposalEventType.EXPIRED, metadata: { by: 'system' } } });
            p.status = ProposalStatus.EXPIRED;
        }
        if (!link.last_used_at || link.last_used_at.getTime() < Date.now() - 60_000) {
            await this.prisma.proposalAccessToken.update({ where: { id: link.id }, data: { last_used_at: new Date() } }).catch(() => undefined);
        }
        return p;
    }

    private async assertAccess(p: Awaited<ReturnType<ProposalPublicService['load']>>, meta: PublicRequestMeta) {
        if (p.link_access_mode !== ProposalLinkAccessMode.EMAIL_VERIFIED) return true;
        if (!meta.access) return false;
        const code = await this.prisma.verificationCode.findFirst({ where: { id: meta.access, proposal_id: p.id, purpose: VerificationPurpose.PROPOSAL_ACCESS, verified_at: { not: null } } });
        return !!code && (code.verified_at as Date).getTime() + ACCESS_TTL_MS > Date.now();
    }

    private stateOf(status: ProposalStatus) {
        if (status === ProposalStatus.CANCELLED) return 'CANCELLED';
        if (status === ProposalStatus.EXPIRED) return 'EXPIRED';
        if (status === ProposalStatus.ACCEPTED || status === ProposalStatus.REJECTED) return 'DECIDED';
        return 'ACTIVE';
    }

    async view(token: string, meta: PublicRequestMeta) {
        this.throttle(meta);
        const p = await this.load(token);
        const state = this.stateOf(p.status);
        const header = {
            /** The agency's public details (logo, name, address, contacts) for the page header and footer. */
            organization: publicOrganization(p.organization),
            proposal: { number: p.number, title: p.title, currency: p.currency, language: p.language, valid_until: p.valid_until, status: p.status, requires_contract: p.requires_contract },
            /** Fixed document wording (headings, totals) in the proposal's language. */
            labels: documentLabels(p.language),
            /** The signature pad and its Draw / Type switch, in the proposal's language. */
            signature_labels: signaturePadLabels(p.language),
            /** The page's own wording (buttons, forms, states) in the proposal's language (`shared/i18n/proposal-page-labels.ts`). */
            page_labels: proposalPageLabels(p.language),
            /** Captions of the agency details in the page footer (VAT, registration number). */
            footer_labels: publicFooterLabels(p.language),
        };
        if (state === 'CANCELLED') return { state, ...header };
        if (!(await this.assertAccess(p, meta))) {
            const email = p.contact?.email;
            return { state: 'VERIFICATION_REQUIRED', ...header, hint: email ? maskEmail(email) : null };
        }

        const version = await this.prisma.proposalVersion.findUniqueOrThrow({
            where: { id: p.sent_version_id as string },
            include: {
                sections: { where: { is_internal: false }, orderBy: { sort_order: 'asc' } },
                line_items: { orderBy: { sort_order: 'asc' } },
                payment_schedule: { orderBy: { sort_order: 'asc' } },
            },
        });
        const vars = (version.variables ?? {}) as Record<string, string>;
        const [decision, comments, lastView] = await Promise.all([
            this.prisma.proposalAcceptance.findFirst({ where: { proposal_id: p.id, version_id: version.id }, orderBy: { created_at: 'desc' }, select: { decision: true, signer_name: true, signer_title: true, created_at: true, feedback: true, selected_optional_item_ids: true } }),
            this.prisma.proposalComment.findMany({ where: { proposal_id: p.id, is_internal: false }, orderBy: { created_at: 'asc' }, select: { id: true, body: true, created_at: true, section_id: true, author_contact_id: true, author_membership_id: true, author_name: true } }),
            // The customer's previous view (before this one is recorded): tells them a newer version was sent since.
            this.prisma.proposalEvent.findFirst({ where: { proposal_id: p.id, type: ProposalEventType.VIEWED, version_id: { not: null } }, orderBy: { created_at: 'desc' }, select: { version_id: true } }),
        ]);
        const lastViewedVersion = lastView?.version_id && lastView.version_id !== version.id
            ? await this.prisma.proposalVersion.findUnique({ where: { id: lastView.version_id }, select: { version_number: true } })
            : null;

        if (state === 'ACTIVE') {
            const recent = await this.prisma.proposalEvent.findFirst({ where: { proposal_id: p.id, version_id: version.id, type: ProposalEventType.VIEWED, ip_address: meta.ip ?? null, created_at: { gte: new Date(Date.now() - 30 * 60_000) } } });
            const now = new Date();
            await this.prisma.proposal.update({
                where: { id: p.id },
                data: { view_count: { increment: 1 }, last_viewed_at: now, ...(p.first_viewed_at ? {} : { first_viewed_at: now }), ...(p.status === ProposalStatus.SENT && { status: ProposalStatus.VIEWED }) },
            });
            if (!recent) {
                await this.prisma.proposalEvent.create({ data: { proposal_id: p.id, version_id: version.id, type: ProposalEventType.VIEWED, actor_contact_id: p.contact_id, ip_address: meta.ip ?? null, user_agent: meta.user_agent ?? null } });
                if (!p.first_viewed_at) {
                    this.events.publish(externalContext(p.organization_id, meta), {
                        event_key: 'proposals.proposal.viewed', module: ModuleKey.PROPOSALS, entity_kind: 'proposal', entity_id: p.id,
                        payload: { number: p.number, title: p.title, first_view: true, owner_membership_id: p.owner_membership_id },
                        activity: { summary: `Proposal ${p.number} opened by the customer`, entity_label: p.title, company_id: p.company_id },
                    });
                }
            }
        }

        const lines = version.line_items.map((l) => ({
            id: l.id, group_name: l.group_name, name: l.name, description: l.description, quantity: l.quantity, unit: l.unit, unit_price: l.unit_price,
            discount_percent: l.discount_percent, discount_amount: l.discount_amount, tax_percent: l.tax_percent, net_amount: l.net_amount, tax_amount: l.tax_amount, gross_amount: l.gross_amount,
            is_recurring: l.is_recurring, billing_frequency: l.billing_frequency, is_optional: l.is_optional, selected_by_customer: l.selected_by_customer,
        }));
        return {
            state,
            ...header,
            recipient: { company: p.company?.name ?? null, contact: p.contact ? `${p.contact.first_name} ${p.contact.last_name ?? ''}`.trim() : null, email: p.contact?.email ?? null },
            version: {
                version_number: version.version_number,
                sent_at: version.sent_at,
                /** Version the customer saw last time when an older one (null: first view, or the same version). */
                previous_viewed_version_number: lastViewedVersion && lastViewedVersion.version_number < version.version_number ? lastViewedVersion.version_number : null,
                payment_terms: fillTemplateVariables(version.payment_terms, vars),
                sections: version.sections.map((s) => ({ id: s.id, type: s.type, title: s.title, body: fillTemplateVariables(s.body, vars) })),
                line_items: lines,
                payment_schedule: version.payment_schedule.map((s) => ({ name: s.name, trigger: s.trigger, percentage: s.percentage, amount: s.amount, due_date: s.due_date, milestone_name: s.milestone_name, frequency: s.frequency })),
                totals: this.quote(version.line_items, decision?.selected_optional_item_ids ?? version.line_items.filter((l) => l.is_optional && l.selected_by_customer).map((l) => l.id)),
            },
            decision,
            comments: comments.map((c) => ({ id: c.id, body: c.body, created_at: c.created_at, section_id: c.section_id, author_name: c.author_name, from: c.author_membership_id ? 'agency' : 'customer' })),
        };
    }

    private quote(lines: { id: string; quantity: unknown; unit_price: unknown; discount_percent: unknown; discount_amount: unknown; tax_percent: unknown; is_optional: boolean; is_recurring: boolean; billing_frequency: string | null }[], selected: string[]) {
        return computeTotals(lines.map((l) => ({
            quantity: num(l.quantity), unit_price: num(l.unit_price), discount_percent: num(l.discount_percent), discount_amount: num(l.discount_amount), tax_percent: num(l.tax_percent),
            is_optional: l.is_optional, is_recurring: l.is_recurring, billing_frequency: l.billing_frequency, selected_by_customer: selected.includes(l.id),
        })));
    }

    private async activeOrThrow(token: string, meta: PublicRequestMeta) {
        this.throttle(meta);
        const p = await this.load(token);
        if (!(await this.assertAccess(p, meta))) throw new ForbiddenException({ message: 'Verify your email first', code: 'proposal_verification_required' });
        if (this.stateOf(p.status) !== 'ACTIVE') throw new ConflictException({ message: p.status === ProposalStatus.EXPIRED ? 'This proposal has expired. Ask for a new one.' : 'A decision was already recorded for this proposal', code: 'proposal_not_active', status: p.status });
        return p;
    }

    private async optionalIds(versionId: string, ids: string[]) {
        const optional = await this.prisma.proposalLineItem.findMany({ where: { version_id: versionId, is_optional: true }, select: { id: true } });
        const allowed = new Set(optional.map((o) => o.id));
        const bad = ids.filter((id) => !allowed.has(id));
        if (bad.length) throw new BadRequestException({ message: 'Only optional items can be selected', code: 'not_optional_item' });
        return [...new Set(ids)];
    }

    /** Price for a selection of optional items (nothing is stored until the customer decides). */
    async select(token: string, ids: string[], meta: PublicRequestMeta) {
        const p = await this.activeOrThrow(token, meta);
        const selected = await this.optionalIds(p.sent_version_id as string, ids);
        const lines = await this.prisma.proposalLineItem.findMany({ where: { version_id: p.sent_version_id as string } });
        await this.prisma.proposalEvent.create({ data: { proposal_id: p.id, version_id: p.sent_version_id, type: ProposalEventType.OPTIONAL_ITEM_TOGGLED, actor_contact_id: p.contact_id, ip_address: meta.ip ?? null, user_agent: meta.user_agent ?? null, metadata: { selected_optional_item_ids: selected } } });
        return { totals: this.quote(lines, selected), selected_optional_item_ids: selected };
    }

    async decide(token: string, dto: PublicDecisionDto, meta: PublicRequestMeta) {
        const p = await this.activeOrThrow(token, meta);
        if (dto.decision === ProposalCustomerDecision.ACCEPTED && !dto.terms_accepted) throw new BadRequestException({ message: 'Please confirm that you accept the terms', code: 'terms_not_accepted' });
        if (dto.decision !== ProposalCustomerDecision.ACCEPTED && !dto.feedback?.trim()) throw new BadRequestException({ message: 'Tell us what you would like to change or why you decline', code: 'feedback_required' });
        const drawn = dto.decision === ProposalCustomerDecision.ACCEPTED && dto.signature_type === 'DRAWN';
        if (drawn && !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dto.signature_data_url ?? '')) throw new BadRequestException({ message: 'Draw your signature to accept', code: 'signature_image_required' });
        const versionId = p.sent_version_id as string;
        const selected = await this.optionalIds(versionId, dto.selected_optional_item_ids ?? []);
        const now = new Date();
        const ctx = externalContext(p.organization_id, meta);
        const status = dto.decision === ProposalCustomerDecision.ACCEPTED ? ProposalStatus.ACCEPTED : dto.decision === ProposalCustomerDecision.REJECTED ? ProposalStatus.REJECTED : ProposalStatus.CHANGES_REQUESTED;
        const eventType = dto.decision === ProposalCustomerDecision.ACCEPTED ? ProposalEventType.ACCEPTED : dto.decision === ProposalCustomerDecision.REJECTED ? ProposalEventType.REJECTED : ProposalEventType.CHANGES_REQUESTED;

        const acceptance = await this.prisma.$transaction(async (tx) => {
            const a = await tx.proposalAcceptance.create({
                data: {
                    proposal_id: p.id, version_id: versionId, decision: dto.decision, contact_id: p.contact_id,
                    signer_name: dto.signer_name.trim(), signer_email: dto.signer_email.toLowerCase(), signer_title: dto.signer_title ?? null,
                    terms_accepted: !!dto.terms_accepted, selected_optional_item_ids: selected, feedback: dto.feedback ?? null,
                    // The signature image (drawn on the shared signature pad) is kept with the acceptance as evidence.
                    signature_metadata: { method: drawn ? 'drawn' : 'typed_name', typed_name: dto.signer_name.trim(), ...(drawn && { image_data_url: dto.signature_data_url }), accepted_at: now.toISOString() },
                    ip_address: meta.ip ?? null, user_agent: meta.user_agent ?? null,
                },
            });
            await tx.proposal.update({
                where: { id: p.id },
                data: {
                    status,
                    ...(status === ProposalStatus.ACCEPTED && { accepted_at: now, accepted_version_id: versionId }),
                    ...(status === ProposalStatus.REJECTED && { rejected_at: now }),
                },
            });
            if (status === ProposalStatus.ACCEPTED) {
                await tx.proposalLineItem.updateMany({ where: { version_id: versionId, is_optional: true }, data: { selected_by_customer: false } });
                if (selected.length) await tx.proposalLineItem.updateMany({ where: { id: { in: selected } }, data: { selected_by_customer: true } });
                await this.proposals.refreshTotals(tx, p.id, versionId);
            }
            if (dto.feedback?.trim()) {
                await tx.proposalComment.create({ data: { proposal_id: p.id, version_id: versionId, author_contact_id: p.contact_id, is_internal: false, body: dto.feedback.trim() } });
            }
            await tx.proposalEvent.create({ data: { proposal_id: p.id, version_id: versionId, type: eventType, actor_contact_id: p.contact_id, ip_address: meta.ip ?? null, user_agent: meta.user_agent ?? null, metadata: { signer_name: dto.signer_name, signer_email: dto.signer_email, acceptance_id: a.id } } });
            if (status === ProposalStatus.ACCEPTED) await tx.proposalEvent.create({ data: { proposal_id: p.id, version_id: versionId, type: ProposalEventType.SIGNED, actor_contact_id: p.contact_id, ip_address: meta.ip ?? null, metadata: { method: 'typed_name', acceptance_id: a.id } } });
            await this.audit.record(ctx, `proposal.customer_${dto.decision.toLowerCase()}`, {
                resource_type: 'proposal', resource_id: p.id,
                metadata: { version_id: versionId, signer_name: dto.signer_name, signer_email: dto.signer_email, selected_optional_item_ids: selected, acceptance_id: a.id, actor: 'customer' },
            }, tx);
            return a;
        });

        const key = status === ProposalStatus.ACCEPTED ? 'accepted' : status === ProposalStatus.REJECTED ? 'rejected' : 'changes_requested';
        this.events.publish(ctx, {
            event_key: `proposals.proposal.${key}`,
            module: ModuleKey.PROPOSALS,
            entity_kind: 'proposal',
            entity_id: p.id,
            payload: { number: p.number, title: p.title, decision: dto.decision, signer_name: dto.signer_name, version_id: versionId, owner_membership_id: p.owner_membership_id, deal_id: p.deal_id, company_id: p.company_id, requires_contract: p.requires_contract },
            activity: { summary: `${dto.signer_name} ${key === 'accepted' ? 'accepted' : key === 'rejected' ? 'declined' : 'requested changes to'} proposal ${p.number}`, entity_label: p.title, company_id: p.company_id },
        });
        return { state: status === ProposalStatus.CHANGES_REQUESTED ? 'ACTIVE' : 'DECIDED', decision: acceptance.decision, recorded_at: acceptance.created_at };
    }

    async comment(token: string, dto: PublicCommentDto, meta: PublicRequestMeta) {
        const p = await this.activeOrThrow(token, meta);
        if (dto.section_id && !(await this.prisma.proposalSection.findFirst({ where: { id: dto.section_id, version_id: p.sent_version_id as string, is_internal: false } }))) {
            throw new NotFoundException({ message: 'Section not found', code: 'reference_not_found' });
        }
        const contactName = p.contact ? `${p.contact.first_name} ${p.contact.last_name ?? ''}`.trim().toLowerCase() : '';
        const email = dto.author_email?.trim().toLowerCase() || null;
        const isContact = (contactName && dto.author_name.trim().toLowerCase() === contactName) || (!!email && email === p.contact?.email?.toLowerCase());
        const c = await this.prisma.proposalComment.create({
            data: {
                proposal_id: p.id, version_id: p.sent_version_id, section_id: dto.section_id ?? null, author_contact_id: isContact ? p.contact_id : null, author_name: dto.author_name.trim(),
                // Staff see who wrote it: the email the customer typed, else the matching contact's.
                author_email: email ?? (isContact ? p.contact?.email ?? null : null), is_internal: false, body: dto.body,
            },
        });
        await this.prisma.proposalEvent.create({ data: { proposal_id: p.id, version_id: p.sent_version_id, type: ProposalEventType.COMMENTED, actor_contact_id: p.contact_id, ip_address: meta.ip ?? null, user_agent: meta.user_agent ?? null, metadata: { comment_id: c.id, author_name: dto.author_name } } });
        this.events.publish(externalContext(p.organization_id, meta), {
            event_key: 'proposals.proposal.customer_commented', module: ModuleKey.PROPOSALS, entity_kind: 'proposal', entity_id: p.id,
            payload: { number: p.number, comment_id: c.id, author_name: dto.author_name, owner_membership_id: p.owner_membership_id },
        });
        return { id: c.id, body: c.body, created_at: c.created_at, section_id: c.section_id, author_name: c.author_name, from: 'customer' };
    }

    /**
     * Engagement beacon (time on page, sections on screen) merged into the visitor's latest VIEWED event (03 "Proposal
     * Tracking"). Deltas are capped per beacon; unknown sections are ignored. Never changes proposal state.
     */
    async engagement(token: string, dto: PublicEngagementDto, meta: PublicRequestMeta) {
        if (!this.beaconLimiter.allow(meta.ip ?? 'unknown')) return { recorded: false };
        const p = await this.load(token);
        if (p.status === ProposalStatus.CANCELLED || !(await this.assertAccess(p, meta))) return { recorded: false };
        const versionId = p.sent_version_id as string;
        const valid = new Set((await this.prisma.proposalSection.findMany({ where: { version_id: versionId, is_internal: false }, select: { id: true } })).map((s) => s.id));
        const since = new Date(Date.now() - 2 * 3_600_000);
        const recent = await this.prisma.proposalEvent.findMany({ where: { proposal_id: p.id, type: ProposalEventType.VIEWED, created_at: { gte: since } }, orderBy: { created_at: 'desc' }, take: 20 });
        const event = recent.find((e) => dto.session_id && (e.metadata as { session_id?: string } | null)?.session_id === dto.session_id)
            ?? recent.find((e) => e.ip_address === (meta.ip ?? null) && !(e.metadata as { session_id?: string } | null)?.session_id);
        const m = { ...((event?.metadata as Record<string, unknown> | null) ?? {}) } as { time_on_page_seconds?: number; sections?: Record<string, number>; session_id?: string };
        m.time_on_page_seconds = Math.min(6 * 3600, (m.time_on_page_seconds ?? 0) + Math.min(120, dto.seconds));
        const sections = { ...(m.sections ?? {}) };
        for (const s of dto.sections ?? []) if (valid.has(s.id)) sections[s.id] = Math.min(6 * 3600, (sections[s.id] ?? 0) + Math.min(120, s.seconds));
        m.sections = sections;
        if (dto.session_id) m.session_id = dto.session_id;
        if (event) await this.prisma.proposalEvent.update({ where: { id: event.id }, data: { metadata: m as Prisma.InputJsonValue } });
        else await this.prisma.proposalEvent.create({ data: { proposal_id: p.id, version_id: versionId, type: ProposalEventType.VIEWED, actor_contact_id: p.contact_id, ip_address: meta.ip ?? null, user_agent: meta.user_agent ?? null, metadata: m as Prisma.InputJsonValue } });
        return { recorded: true };
    }

    /** The sent version as PDF (records a DOWNLOADED event). Available while the link works, also after a decision. */
    async downloadPdf(token: string, meta: PublicRequestMeta) {
        this.throttle(meta);
        const p = await this.load(token);
        if (p.status === ProposalStatus.CANCELLED) throw new NotFoundException({ message: 'This link is not valid', code: 'proposal_link_invalid' });
        if (!(await this.assertAccess(p, meta))) throw new ForbiddenException({ message: 'Verify your email first', code: 'proposal_verification_required' });
        const file = await this.pdf.forVersion(null, p.organization_id, p.id, p.sent_version_id as string);
        await this.prisma.proposalEvent.create({ data: { proposal_id: p.id, version_id: p.sent_version_id, type: ProposalEventType.DOWNLOADED, actor_contact_id: p.contact_id, ip_address: meta.ip ?? null, user_agent: meta.user_agent ?? null, metadata: { format: 'pdf' } } });
        this.events.publish(externalContext(p.organization_id, meta), {
            event_key: 'proposals.proposal.downloaded', module: ModuleKey.PROPOSALS, entity_kind: 'proposal', entity_id: p.id,
            payload: { number: p.number, title: p.title, owner_membership_id: p.owner_membership_id },
        });
        return file;
    }

    // --- EMAIL_VERIFIED links -------------------------------------------------------------------------

    async sendCode(token: string, email: string, meta: PublicRequestMeta) {
        this.throttle(meta);
        const p = await this.load(token);
        if (p.link_access_mode !== ProposalLinkAccessMode.EMAIL_VERIFIED) throw new BadRequestException({ message: 'This link does not need verification', code: 'verification_not_required' });
        if (!this.codeLimiter.allow(`${p.id}:${meta.ip ?? ''}`)) throw new HttpException({ message: 'Too many codes requested. Try again later.', code: 'rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
        const normalized = email.trim().toLowerCase();
        const allowed = new Set([p.contact?.email?.toLowerCase(), ...(await this.prisma.proposalDelivery.findMany({ where: { proposal_id: p.id, recipient_email: { not: null } }, select: { recipient_email: true } })).map((d) => d.recipient_email?.toLowerCase())].filter(Boolean));
        // Same answer whether or not the address is a recipient (no enumeration).
        const response: { sent: true; expires_in_seconds: number; dev_code?: string } = { sent: true, expires_in_seconds: CODE_TTL_MS / 1000 };
        if (!allowed.has(normalized)) return response;
        const code = newVerificationCode();
        await this.prisma.verificationCode.create({
            data: { organization_id: p.organization_id, purpose: VerificationPurpose.PROPOSAL_ACCESS, channel: VerificationChannel.EMAIL, proposal_id: p.id, recipient: normalized, code_hash: sha256(`${p.id}:${code}`), expires_at: new Date(Date.now() + CODE_TTL_MS), ip_address: meta.ip ?? null },
        });
        if (await this.mailer.enabled(p.organization_id, p.branch_id)) {
            try {
                const l = emailLabels(p.language);
                await this.mailer.send(p.organization_id, normalized, fillLabel(l.proposal_code_subject, { number: p.number }), [fillLabel(l.proposal_code_body, { code }), l.ignore_if_not_you], undefined, { branchId: p.branch_id, language: p.language });
            } catch {
                /* the customer can request a new code */
            }
        } else if (this.config.get<string>('NODE_ENV') !== 'production') {
            response.dev_code = code;
        }
        return response;
    }

    async verify(token: string, code: string, meta: PublicRequestMeta) {
        this.throttle(meta);
        const p = await this.load(token);
        const row = await this.prisma.verificationCode.findFirst({ where: { proposal_id: p.id, purpose: VerificationPurpose.PROPOSAL_ACCESS, verified_at: null }, orderBy: { created_at: 'desc' } });
        if (!row || row.expires_at < new Date()) throw new BadRequestException({ message: 'The code expired. Request a new one.', code: 'code_expired' });
        if (row.locked_until && row.locked_until > new Date()) throw new HttpException({ message: 'Too many wrong attempts. Request a new code later.', code: 'code_locked' }, HttpStatus.TOO_MANY_REQUESTS);
        if (row.code_hash !== sha256(`${p.id}:${code.trim()}`)) {
            const attempts = row.attempts + 1;
            await this.prisma.verificationCode.update({ where: { id: row.id }, data: { attempts, ...(attempts >= row.max_attempts && { locked_until: new Date(Date.now() + 15 * 60_000) }) } });
            throw new BadRequestException({ message: 'That code is not correct', code: 'code_invalid', attempts_left: Math.max(0, row.max_attempts - attempts) });
        }
        await this.prisma.verificationCode.update({ where: { id: row.id }, data: { verified_at: new Date(), ip_address: meta.ip ?? null } });
        return { access: row.id, expires_in_seconds: ACCESS_TTL_MS / 1000 };
    }
}
