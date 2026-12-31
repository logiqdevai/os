import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { randomUUID } from 'crypto';
import { MembershipStatus, MembershipType, OrganizationCopyStatus, Prisma, ScopeType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { ORGANIZATION_COPY_QUEUE } from '@/core/queues/queues.constants';
import { AuditService } from '@/shared/audit/audit.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { StarterDataService } from '@/shared/starter-data/starter-data.service';
import { StorageService } from '@/modules/files/storage/storage.service';
import { ORGANIZATION_LOGO_KEY_RE } from '@/shared/media/media-urls';
import { InvitationsService } from '../../invitations/invitations.service';
import { allowedCategories, allowedParts, COPY_CATEGORIES, CopyCategoryKey } from './organization-copy.categories';
import { CopyEngineResult, OrganizationCopyEngine } from './organization-copy.engine';

export interface CopySourceInput {
    organization_id: string;
    categories: CopyCategoryKey[];
}

export interface CopySummaryItem {
    label: string;
    count: number;
}

export interface CopyCategorySummary {
    category: CopyCategoryKey;
    label: string;
    /** Records copied (new ones plus defaults of the new organization that took the copied values). */
    records: number;
    items: CopySummaryItem[];
}

export interface CopyJobView {
    id: string;
    source_organization_id: string;
    source_organization_name: string;
    categories: string[];
    status: OrganizationCopyStatus;
    result: CopyCategorySummary[] | null;
    error: string | null;
    started_at: Date | null;
    finished_at: Date | null;
    created_at: Date;
}

/** Organization columns copied with "Settings and branding" (never names, slug, status or lifecycle dates). */
const PROFILE_FIELDS = [
    'website', 'country', 'contact_email', 'contact_phone', 'address', 'tax_identifiers', 'default_currency', 'default_timezone', 'default_language',
    'default_locale', 'date_format', 'number_format', 'week_start', 'working_days', 'business_hours', 'branding', 'settings', 'trash_retention_days',
] as const;

/**
 * Starter lists a new organization gets (starter data / provisioning) that the copy replaces when the source has its
 * own: otherwise the new organization would show both ("To do" twice). Single settings rows and keyed lists (modules,
 * numbering) are updated in place instead, by their unique key.
 */
const REPLACED_DEFAULTS = [
    'TaskStatus', 'TaskType', 'TaskLabel', 'ProjectType', 'ProjectStatus', 'CrmPipeline', 'CrmLeadSource', 'CrmLeadStatus', 'CrmLifecycleStage',
    'CrmLossReason', 'Tag', 'NotificationTemplate', 'ContractType', 'KnowledgeCategory',
];

const LOGO_MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

/**
 * Create an organization from an existing one (docs/features/01 §149). `prepare` checks the request before the new
 * organization exists, `enqueue` records and queues the copy, and the worker calls `run`, which copies the chosen
 * categories with OrganizationCopyEngine, invites the members again and writes what was copied to the job.
 */
@Injectable()
export class OrganizationCopyService {
    private readonly logger = new Logger(OrganizationCopyService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly authorization: AuthorizationService,
        private readonly audit: AuditService,
        private readonly engine: OrganizationCopyEngine,
        private readonly invitations: InvitationsService,
        private readonly storage: StorageService,
        private readonly starterData: StarterDataService,
        @InjectQueue(ORGANIZATION_COPY_QUEUE) private readonly queue: Queue<{ job_id: string }>,
    ) { }

    /** Categories `userId` may copy from the organization of `membershipId` (empty without `organizations.organization.copy`). */
    async copyableCategories(organizationId: string, membershipId: string): Promise<CopyCategoryKey[]> {
        const effective = await this.authorization.effectiveFor({ organization_id: organizationId, membership_id: membershipId });
        const can = (key: string) => !!effective.permissions[key];
        return can('organizations.organization.copy') ? allowedCategories(can) : [];
    }

    /** Validates a copy request: the user is an active member of the source and may copy every chosen category. */
    async prepare(userId: string, input: CopySourceInput): Promise<CopySourceInput> {
        const categories = [...new Set(input.categories)];
        if (!categories.length) throw new BadRequestException({ message: 'Choose at least one thing to copy', code: 'copy_categories_required' });
        const membership = await this.prisma.membership.findUnique({
            where: { user_id_organization_id: { user_id: userId, organization_id: input.organization_id } },
            select: { id: true, status: true, organization: { select: { deleted_at: true } } },
        });
        if (!membership || membership.status !== MembershipStatus.ACTIVE || membership.organization.deleted_at) {
            throw new NotFoundException({ message: 'Organization not found', code: 'organization_not_found' });
        }
        const effective = await this.authorization.effectiveFor({ organization_id: input.organization_id, membership_id: membership.id });
        if (!effective.permissions['organizations.organization.copy']) {
            throw new ForbiddenException({ message: 'You cannot copy this organization', code: 'copy_not_allowed', permissions: ['organizations.organization.copy'] });
        }
        const allowed = allowedCategories((key) => !!effective.permissions[key]);
        const refused = categories.filter((c) => !allowed.includes(c));
        if (refused.length) {
            throw new ForbiddenException({ message: `You cannot copy: ${refused.map((c) => COPY_CATEGORIES.find((x) => x.key === c)?.label ?? c).join(', ')}`, code: 'copy_category_not_allowed', categories: refused });
        }
        return { organization_id: input.organization_id, categories };
    }

    /** Records the copy for the new organization and queues it. */
    async enqueue(targetOrganizationId: string, userId: string, input: CopySourceInput) {
        const job = await this.prisma.organizationCopyJob.create({
            data: { organization_id: targetOrganizationId, source_organization_id: input.organization_id, created_by_user_id: userId, categories: input.categories },
        });
        // One attempt: a copy is not repeatable (a second run would add the records again).
        await this.queue.add('copy', { job_id: job.id }, { jobId: job.id, attempts: 1 });
        return job;
    }

    /** The latest copy into each of `organizationIds` started by `userId`. */
    async latestFor(userId: string, organizationIds: string[]): Promise<Map<string, CopyJobView>> {
        const jobs = await this.prisma.organizationCopyJob.findMany({
            where: { organization_id: { in: organizationIds }, created_by_user_id: userId },
            orderBy: { created_at: 'desc' },
            include: { source_organization: { select: { display_name: true } } },
        });
        const out = new Map<string, CopyJobView>();
        for (const j of jobs) {
            if (out.has(j.organization_id)) continue;
            out.set(j.organization_id, {
                id: j.id, source_organization_id: j.source_organization_id, source_organization_name: j.source_organization.display_name, categories: j.categories,
                status: j.status, result: (j.result as unknown as CopyCategorySummary[] | null) ?? null, error: j.error, started_at: j.started_at, finished_at: j.finished_at, created_at: j.created_at,
            });
        }
        return out;
    }

    // ---------------------------------------------------------------------------------------------
    // The copy (worker)
    // ---------------------------------------------------------------------------------------------

    async run(jobId: string): Promise<string> {
        const job = await this.prisma.organizationCopyJob.findUnique({ where: { id: jobId } });
        if (!job || job.status !== OrganizationCopyStatus.QUEUED) return 'skipped';
        await this.prisma.organizationCopyJob.update({ where: { id: jobId }, data: { status: OrganizationCopyStatus.RUNNING, started_at: new Date() } });
        const summary: CopyCategorySummary[] = [];
        try {
            const [sourceMembership, targetMembership] = await Promise.all([
                this.prisma.membership.findUnique({ where: { user_id_organization_id: { user_id: job.created_by_user_id, organization_id: job.source_organization_id } }, select: { id: true, status: true } }),
                this.prisma.membership.findUniqueOrThrow({ where: { user_id_organization_id: { user_id: job.created_by_user_id, organization_id: job.organization_id } }, select: { id: true } }),
            ]);
            if (!sourceMembership || sourceMembership.status !== MembershipStatus.ACTIVE) throw new Error('You are no longer a member of the organization you copied from');
            // Checked again now: access may have changed since the request.
            const effective = await this.authorization.effectiveFor({ organization_id: job.source_organization_id, membership_id: sourceMembership.id });
            const can = (key: string) => !!effective.permissions[key];
            if (!can('organizations.organization.copy')) throw new Error('You can no longer copy the organization you copied from');
            const categories = COPY_CATEGORIES.filter((c) => job.categories.includes(c.key));
            const parts = new Map(categories.map((c) => [c.key, allowedParts(c, can)]));

            if (job.categories.includes('settings') && parts.get('settings')?.length) await this.copyProfile(job.source_organization_id, job.organization_id);

            const models = [...parts.values()].flat().flatMap((p) => p.models.map((m) => m.model));
            const now = new Date();
            const copied = await this.engine.copy({
                source_organization_id: job.source_organization_id,
                target_organization_id: job.organization_id,
                models,
                creator_user_id: job.created_by_user_id,
                source_creator_membership_id: sourceMembership.id,
                target_creator_membership_id: targetMembership.id,
                premap: await this.headquarters(job.source_organization_id, job.organization_id, models),
                replace_defaults: REPLACED_DEFAULTS,
                transform: {
                    AutomationRule: (row) => ({ ...row, enabled: false, enabled_at: null, disabled_at: now, next_run_at: null, last_run_at: null, last_run_status: null, run_count: 0, failure_count: 0, duplicated_from_rule_id: null }),
                },
            });

            // A model shared by two categories (project types: projects and templates) is counted once, in the first.
            const counted = new Set<string>();
            for (const category of categories) {
                const items: CopySummaryItem[] = [];
                for (const part of parts.get(category.key) ?? []) {
                    for (const m of part.models) {
                        if (counted.has(m.model)) continue;
                        const r = copied.models[m.model];
                        const count = r ? r.created + r.updated : 0;
                        counted.add(m.model);
                        if (count) items.push({ label: m.label, count });
                    }
                }
                if (category.key === 'settings' && parts.get('settings')?.length) items.unshift({ label: 'Profile, defaults and branding', count: 1 });
                if (category.key === 'members' && parts.get('members')?.length) {
                    const invited = await this.inviteMembers(job.source_organization_id, job.organization_id, job.created_by_user_id, targetMembership.id, copied);
                    items.push({ label: 'Invited members', count: invited });
                }
                summary.push({ category: category.key, label: category.label, records: items.reduce((n, i) => n + i.count, 0), items });
            }

            if (copied.models.WikiSpace) await this.grantSpaces(copied, targetMembership.id, job.created_by_user_id);
            await this.authorization.invalidate(job.organization_id);
            // Starter data that waited for the copied country (tax rates) and providers that apply after the copy.
            await this.starterData.apply(job.organization_id);

            await this.prisma.organizationCopyJob.update({ where: { id: jobId }, data: { status: OrganizationCopyStatus.COMPLETED, finished_at: new Date(), result: summary as unknown as Prisma.InputJsonValue } });
            await this.auditBoth(job, sourceMembership.id, targetMembership.id, summary);
            return 'completed';
        } catch (error) {
            const message = (error as Error).message.split('\n').pop() ?? 'The copy failed';
            this.logger.error(`organization copy ${jobId} failed: ${(error as Error).stack ?? message}`);
            await this.prisma.organizationCopyJob.update({ where: { id: jobId }, data: { status: OrganizationCopyStatus.FAILED, finished_at: new Date(), error: message, result: summary as unknown as Prisma.InputJsonValue } });
            return 'failed';
        }
    }

    /** Organization profile, defaults and branding, logos included (each logo becomes its own file). */
    private async copyProfile(sourceId: string, targetId: string) {
        const source = await this.prisma.organization.findUniqueOrThrow({ where: { id: sourceId } });
        const data: Record<string, unknown> = {};
        for (const f of PROFILE_FIELDS) {
            const v = source[f];
            data[f] = v === null && ['address', 'tax_identifiers', 'working_days', 'business_hours', 'branding', 'settings'].includes(f) ? Prisma.DbNull : v;
        }
        data.logo_key = await this.copyLogo(source.logo_key, targetId, 'light');
        data.logo_dark_key = await this.copyLogo(source.logo_dark_key, targetId, 'dark');
        await this.prisma.organization.update({ where: { id: targetId }, data });
    }

    private async copyLogo(key: string | null, targetId: string, variant: 'light' | 'dark'): Promise<string | null> {
        const ext = key?.match(ORGANIZATION_LOGO_KEY_RE)?.[4];
        if (!key || !ext) return null;
        try {
            const chunks: Buffer[] = [];
            for await (const c of await this.storage.getStream(key)) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c as Uint8Array));
            const next = `organizations/${targetId}/branding/${variant}/${randomUUID()}.${ext}`;
            await this.storage.put(next, Buffer.concat(chunks), LOGO_MIME[ext]);
            return next;
        } catch (error) {
            this.logger.warn(`organization copy: logo ${key} not copied: ${(error as Error).message}`);
            return null;
        }
    }

    /** The source headquarters fills in the new organization's headquarters instead of becoming a second one. */
    private async headquarters(sourceId: string, targetId: string, models: string[]): Promise<Map<string, string>> {
        if (!models.includes('Branch')) return new Map();
        const [from, to] = await Promise.all([
            this.prisma.branch.findFirst({ where: { organization_id: sourceId, is_headquarters: true }, select: { id: true } }),
            this.prisma.branch.findFirst({ where: { organization_id: targetId, is_headquarters: true }, select: { id: true } }),
        ]);
        return from && to ? new Map([[from.id, to.id]]) : new Map();
    }

    /**
     * Members are invited again (§149): every active internal member of the source except the creator, with their
     * organization-wide role when it exists in the new organization (a system role, or a copied custom role).
     */
    private async inviteMembers(sourceId: string, targetId: string, userId: string, targetMembershipId: string, copied: CopyEngineResult): Promise<number> {
        const members = await this.prisma.membership.findMany({
            where: { organization_id: sourceId, status: MembershipStatus.ACTIVE, type: MembershipType.INTERNAL, user_id: { not: userId } },
            select: {
                user: { select: { email: true } },
                role_assignments: { where: { scope_type: ScopeType.ORGANIZATION, revoked_at: null }, select: { role: { select: { id: true, organization_id: true } } }, orderBy: { created_at: 'asc' } },
            },
        });
        const byRole = new Map<string, string[]>();
        for (const m of members) {
            const role = m.role_assignments[0]?.role;
            const roleId = role ? (role.organization_id ? copied.ids.get(role.id) ?? '' : role.id) : '';
            byRole.set(roleId, [...(byRole.get(roleId) ?? []), m.user.email]);
        }
        const ctx = await this.authorization.contextFor({ organization_id: targetId, membership_id: targetMembershipId, channel: 'ui' });
        let invited = 0;
        for (const [roleId, emails] of byRole) {
            for (let i = 0; i < emails.length; i += 50) {
                const batch = emails.slice(i, i + 50);
                const send = (role_id?: string) => this.invitations.create(ctx, { emails: batch, ...(role_id && { role_id }) });
                // A role the creator cannot hand out (the owner role) falls back to the default member access.
                const { results } = await send(roleId || undefined).catch(() => send());
                invited += results.filter((r) => r.status === 'invited').length;
            }
        }
        return invited;
    }

    /** Copied Docs spaces: the creator manages each of them (the original members are not copied). */
    private async grantSpaces(copied: CopyEngineResult, membershipId: string, userId: string) {
        const spaceIds = await this.prisma.wikiSpace.findMany({ where: { id: { in: [...copied.ids.values()] } }, select: { id: true } });
        if (!spaceIds.length) return;
        await this.prisma.wikiSpaceMember.createMany({
            data: spaceIds.map((s) => ({ space_id: s.id, principal_type: 'MEMBERSHIP' as const, principal_id: membershipId, level: 'MANAGE' as const, added_by_user_id: userId })),
            skipDuplicates: true,
        });
    }

    /** The copy is audited in both organizations (§149). */
    private async auditBoth(job: { id: string; organization_id: string; source_organization_id: string; categories: string[] }, sourceMembershipId: string, targetMembershipId: string, summary: CopyCategorySummary[]) {
        const metadata = { copy_job_id: job.id, source_organization_id: job.source_organization_id, target_organization_id: job.organization_id, categories: job.categories, records: Object.fromEntries(summary.map((s) => [s.category, s.records])) };
        const [sourceCtx, targetCtx] = await Promise.all([
            this.authorization.contextFor({ organization_id: job.source_organization_id, membership_id: sourceMembershipId, channel: 'ui' }),
            this.authorization.contextFor({ organization_id: job.organization_id, membership_id: targetMembershipId, channel: 'ui' }),
        ]);
        await this.audit.record(sourceCtx, 'organization.copied', { resource_type: 'organization', resource_id: job.source_organization_id, metadata: { ...metadata, direction: 'copied_to' } });
        await this.audit.record(targetCtx, 'organization.copied', { resource_type: 'organization', resource_id: job.organization_id, metadata: { ...metadata, direction: 'copied_from' } });
    }
}
