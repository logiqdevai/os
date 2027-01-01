import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DocumentDeletionKind, DocumentDeletionStatus, DocumentRetentionAction, DocumentRetentionAnchor, DocumentRetentionPolicy, DocumentStatus, ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { DocumentsService } from './documents.service';
import { CreateRetentionPolicyDto, DeletionQuery, RequestDeletionDto, UpdateRetentionPolicyDto } from '../dto/retention.dto';

/** Documents handled per policy and run; the next run continues. */
const RETENTION_BATCH = 500;

/**
 * Retention policies and the restricted permanent-deletion workflow (17 §13).
 * Permanent deletion needs a request and an approval by a different person; legal hold always blocks it.
 */
@Injectable()
export class RetentionService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly documents: DocumentsService,
        private readonly authorization: AuthorizationService,
    ) { }

    private readonly logger = new Logger(RetentionService.name);

    // --- Policies ---------------------------------------------------------------------------------

    listPolicies(ctx: OrgContext, archived = false) {
        return this.prisma.documentRetentionPolicy.findMany({
            where: { organization_id: ctx.organization_id, archived_at: archived ? { not: null } : null },
            orderBy: [{ is_active: 'desc' }, { name: 'asc' }],
            include: { category: { select: { id: true, name: true } }, _count: { select: { documents: true, default_for_categories: true } } },
        });
    }

    async createPolicy(ctx: OrgContext, dto: CreateRetentionPolicyDto) {
        if (dto.category_id) await this.assertCategory(ctx, dto.category_id);
        const policy = await this.prisma.documentRetentionPolicy.create({ data: { ...dto, organization_id: ctx.organization_id, created_by_user_id: ctx.user_id } });
        await this.audit.record(ctx, 'documents.retention_policy_created', { resource_type: 'document_retention_policy', resource_id: policy.id, metadata: { after: dto } });
        this.events.publish(ctx, { event_key: 'documents.retention_policy.created', module: ModuleKey.DOCUMENTS, entity_kind: 'document_retention_policy', entity_id: policy.id, payload: { name: policy.name } });
        return policy;
    }

    async updatePolicy(ctx: OrgContext, id: string, dto: UpdateRetentionPolicyDto) {
        const before = await this.getPolicy(ctx, id);
        if (before.enforced_by_module) throw new ConflictException({ message: `This policy is enforced by ${before.enforced_by_module} and cannot be changed here`, code: 'retention_policy_enforced' });
        if (dto.category_id) await this.assertCategory(ctx, dto.category_id);
        const policy = await this.prisma.documentRetentionPolicy.update({ where: { id }, data: dto });
        await this.audit.record(ctx, 'documents.retention_policy_updated', {
            resource_type: 'document_retention_policy', resource_id: id,
            metadata: { before: { name: before.name, retain_days: before.retain_days, anchor: before.anchor, action: before.action, is_active: before.is_active, category_id: before.category_id, scope: before.scope }, after: dto },
        });
        return policy;
    }

    async archivePolicy(ctx: OrgContext, id: string) {
        const before = await this.getPolicy(ctx, id);
        if (before.enforced_by_module) throw new ConflictException({ message: `This policy is enforced by ${before.enforced_by_module}`, code: 'retention_policy_enforced' });
        const policy = await this.prisma.documentRetentionPolicy.update({ where: { id }, data: { archived_at: new Date(), is_active: false } });
        await this.audit.record(ctx, 'documents.retention_policy_archived', { resource_type: 'document_retention_policy', resource_id: id });
        return policy;
    }

    /** Un-archive a policy. It stays inactive (archiving switched it off) until someone turns it on again. Idempotent. */
    async restorePolicy(ctx: OrgContext, id: string) {
        const before = await this.prisma.documentRetentionPolicy.findFirst({ where: { id, organization_id: ctx.organization_id } });
        if (!before) throw new NotFoundException({ message: 'Retention policy not found', code: 'retention_policy_not_found' });
        if (!before.archived_at) return before;
        const policy = await this.prisma.documentRetentionPolicy.update({ where: { id }, data: { archived_at: null } });
        await this.audit.record(ctx, 'documents.retention_policy_restored', { resource_type: 'document_retention_policy', resource_id: id });
        return policy;
    }

    private async getPolicy(ctx: OrgContext, id: string) {
        const policy = await this.prisma.documentRetentionPolicy.findFirst({ where: { id, organization_id: ctx.organization_id, archived_at: null } });
        if (!policy) throw new NotFoundException({ message: 'Retention policy not found', code: 'retention_policy_not_found' });
        return policy;
    }

    private async assertCategory(ctx: OrgContext, id: string) {
        if (!(await this.prisma.documentCategory.findFirst({ where: { id, organization_id: ctx.organization_id } }))) throw new NotFoundException({ message: 'Category not found', code: 'category_not_found' });
    }

    // --- Permanent deletion -----------------------------------------------------------------------

    async listDeletionRequests(ctx: OrgContext, query: DeletionQuery) {
        const where: Prisma.DocumentDeletionRequestWhereInput = {
            organization_id: ctx.organization_id,
            ...(query.status && { status: query.status }),
            ...(query.search && { document_title: { contains: query.search, mode: 'insensitive' } }),
        };
        const [items, total] = await Promise.all([
            this.prisma.documentDeletionRequest.findMany({ where, ...skipTake(query), orderBy: { created_at: query.order_direction ?? 'desc' } }),
            this.prisma.documentDeletionRequest.count({ where }),
        ]);
        return paginate(items.map((r) => ({ ...r, is_mine: r.requested_by_user_id === ctx.user_id })), total, query);
    }

    /** Ask for permanent deletion of a document in the trash. */
    async requestPermanent(ctx: OrgContext, dto: RequestDeletionDto) {
        const doc = await this.documents.getAccessible(ctx, dto.document_id, { includeDeleted: true });
        if (!doc.deleted_at) throw new ConflictException({ message: 'Move the document to the trash first', code: 'document_not_deleted' });
        const hold = await this.documents.effectiveHold(doc);
        if (hold.held) throw new ConflictException({ message: 'This document is under legal hold', code: 'document_legal_hold' });
        const open = await this.prisma.documentDeletionRequest.findFirst({ where: { document_id: doc.id, status: DocumentDeletionStatus.REQUESTED } });
        if (open) throw new ConflictException({ message: 'A permanent deletion request is already waiting for approval', code: 'deletion_already_requested' });
        const request = await this.prisma.documentDeletionRequest.create({
            data: { organization_id: ctx.organization_id, document_id: doc.id, document_title: doc.title ?? doc.filename, kind: DocumentDeletionKind.PERMANENT, reason: dto.reason, requested_by_user_id: ctx.user_id },
        });
        await this.audit.record(ctx, 'document.permanent_deletion_requested', { resource_type: 'document', resource_id: doc.id, metadata: { request_id: request.id, reason: dto.reason } });
        this.events.publish(ctx, { event_key: 'documents.deletion.requested', module: ModuleKey.DOCUMENTS, entity_type: RecordEntityType.DOCUMENT, entity_id: doc.id, payload: { request_id: request.id, title: request.document_title, reason: dto.reason, ...(await this.deletionApprovers(ctx, request.document_title)) } });
        return request;
    }

    /** Everyone who may execute a permanent deletion is asked; never the requester (four-eyes). */
    private async deletionApprovers(ctx: OrgContext, title: string) {
        const ids = await this.authorization.membersWithPermission(ctx.organization_id, 'documents.deletions.approve', { exclude: [ctx.membership_id] });
        return { approver_membership_ids: ids, link: '/files/trash', notification_title: `Permanent deletion waiting for approval: ${title}` };
    }

    private async getRequest(ctx: OrgContext, id: string) {
        const request = await this.prisma.documentDeletionRequest.findFirst({ where: { id, organization_id: ctx.organization_id } });
        if (!request) throw new NotFoundException({ message: 'Deletion request not found', code: 'deletion_request_not_found' });
        if (request.status !== DocumentDeletionStatus.REQUESTED) throw new ConflictException({ message: 'This request is already decided', code: 'deletion_request_decided' });
        return request;
    }

    /**
     * Approve (four-eyes: never the requester) and execute: every version's bytes, then the record
     * (`DocumentsService.purgePermanently`, the same code as the Files trash's daily clean-up).
     */
    async approve(ctx: OrgContext, id: string) {
        const request = await this.getRequest(ctx, id);
        if (request.requested_by_user_id && request.requested_by_user_id === ctx.user_id) {
            throw new ForbiddenException({ message: 'A different person must approve a permanent deletion', code: 'deletion_self_approval' });
        }
        if (!request.document_id) throw new NotFoundException({ message: 'The document no longer exists', code: 'document_not_found' });
        const now = new Date();
        await this.documents.purgePermanently(ctx, request.document_id, {
            request_id: id,
            inTransaction: (tx, keys) => tx.documentDeletionRequest.update({
                where: { id },
                data: { status: DocumentDeletionStatus.EXECUTED, approved_by_user_id: ctx.user_id, approved_at: now, executed_at: now, executed_by_user_id: ctx.user_id, purged_storage_keys: keys },
            }),
        });
        return this.prisma.documentDeletionRequest.findUniqueOrThrow({ where: { id } });
    }

    async reject(ctx: OrgContext, id: string, reason?: string) {
        const request = await this.getRequest(ctx, id);
        const updated = await this.prisma.documentDeletionRequest.update({ where: { id }, data: { status: DocumentDeletionStatus.REJECTED, rejected_reason: reason, approved_by_user_id: ctx.user_id, approved_at: new Date() } });
        await this.audit.record(ctx, 'document.permanent_deletion_rejected', { resource_type: 'document', resource_id: request.document_id, metadata: { request_id: id, reason } });
        return updated;
    }

    async cancel(ctx: OrgContext, id: string) {
        const request = await this.getRequest(ctx, id);
        if (request.requested_by_user_id !== ctx.user_id) throw new ForbiddenException({ message: 'Only the requester can cancel this request', code: 'deletion_cancel_forbidden' });
        const updated = await this.prisma.documentDeletionRequest.update({ where: { id }, data: { status: DocumentDeletionStatus.CANCELLED } });
        await this.audit.record(ctx, 'document.permanent_deletion_cancelled', { resource_type: 'document', resource_id: request.document_id, metadata: { request_id: id } });
        return updated;
    }

    // --- Retention expiry (daily job, 17 §13) -------------------------------------------------------

    /**
     * Applies every active retention policy of one organization: documents whose retention period ended are archived,
     * moved to the trash, or moved to the trash with a permanent-deletion request waiting for approval (two-person rule).
     * The period ends at `retention_expires_at` when one was set for the document under its policy, otherwise at the
     * policy anchor (created, last change, archived) plus `retain_days`; RECORD_CLOSED needs the owning module to set
     * `retention_expires_at`. A document follows its own policy, otherwise the most specific matching policy (category and
     * scope, then category, then scope, then any; the longest period wins a tie). Legal holds always win.
     */
    async applyExpiredFor(organizationId: string, now = new Date()) {
        const policies = await this.prisma.documentRetentionPolicy.findMany({ where: { organization_id: organizationId, is_active: true, archived_at: null } });
        if (!policies.length) return { archived: 0, trashed: 0, deletion_requested: 0, skipped: 0 };
        const ctx = { ...(await this.authorization.contextFor({ organization_id: organizationId, channel: 'automation' })), actor_type: 'SYSTEM' as const };
        const orgHold = await this.documents.organizationLegalHold(organizationId);
        const result = { archived: 0, trashed: 0, deletion_requested: 0, skipped: 0 };

        for (const policy of policies) {
            if (policy.retain_days === null && policy.anchor !== DocumentRetentionAnchor.RECORD_CLOSED) continue;
            if (orgHold && policy.action !== DocumentRetentionAction.ARCHIVE) continue;
            const docs = await this.prisma.document.findMany({
                where: {
                    organization_id: organizationId,
                    deleted_at: null,
                    legal_hold: false,
                    ...(policy.action === DocumentRetentionAction.ARCHIVE && { status: { not: DocumentStatus.ARCHIVED } }),
                    OR: [
                        { retention_policy_id: policy.id },
                        { retention_policy_id: null, ...(policy.category_id && { category_id: policy.category_id }), ...(policy.scope && { scope: policy.scope }) },
                    ],
                    AND: [this.expiredWhere(policy, now)],
                },
                select: { id: true, title: true, filename: true, folder_id: true, legal_hold: true, category_id: true, scope: true, retention_policy_id: true },
                orderBy: { created_at: 'asc' },
                take: RETENTION_BATCH,
            });
            for (const doc of docs) {
                if (!doc.retention_policy_id && this.effectivePolicy(policies, doc)?.id !== policy.id) continue;
                try {
                    if ((await this.documents.effectiveHold(doc)).held) {
                        result.skipped += 1;
                        continue;
                    }
                    const outcome = await this.applyAction(ctx, policy, doc);
                    result[outcome] += 1;
                } catch (error) {
                    result.skipped += 1;
                    this.logger.warn(`retention ${policy.id} on document ${doc.id} skipped: ${(error as Error).message}`);
                }
            }
        }
        if (result.archived || result.trashed || result.deletion_requested) {
            await this.audit.record(ctx, 'documents.retention_applied', { resource_type: 'document_retention_policy', resource_id: organizationId, metadata: result });
        }
        return result;
    }

    /** Documents whose retention period under this policy has ended. */
    private expiredWhere(policy: DocumentRetentionPolicy, now: Date): Prisma.DocumentWhereInput {
        const explicit: Prisma.DocumentWhereInput = { retention_policy_id: policy.id, retention_expires_at: { lte: now } };
        if (policy.retain_days === null || policy.anchor === DocumentRetentionAnchor.RECORD_CLOSED) return explicit;
        const cutoff = new Date(now.getTime() - policy.retain_days * 86_400_000);
        // "Last change" is the newest file version (reading a document touches updated_at, so that column is not used).
        const anchor: Prisma.DocumentWhereInput =
            policy.anchor === DocumentRetentionAnchor.LAST_MODIFIED ? { OR: [{ current_version: { created_at: { lte: cutoff } } }, { current_version_id: null, created_at: { lte: cutoff } }] }
                : policy.anchor === DocumentRetentionAnchor.ARCHIVED ? { archived_at: { lte: cutoff } }
                    : { created_at: { lte: cutoff } };
        // Its own policy: the stored expiry when there is one, else the anchor. Matched by category / scope: the anchor.
        return { OR: [explicit, { retention_policy_id: policy.id, retention_expires_at: null, ...anchor }, { retention_policy_id: null, ...anchor }] };
    }

    /** The policy that governs a document without its own: most specific match, then the longest period. */
    private effectivePolicy(policies: DocumentRetentionPolicy[], doc: { category_id: string | null; scope: string }) {
        const matching = policies.filter((p) => (!p.category_id || p.category_id === doc.category_id) && (!p.scope || p.scope === doc.scope));
        const rank = (p: DocumentRetentionPolicy) => (p.category_id ? 2 : 0) + (p.scope ? 1 : 0);
        return matching.sort((a, b) => rank(b) - rank(a) || (b.retain_days ?? Infinity) - (a.retain_days ?? Infinity))[0] ?? null;
    }

    private async applyAction(ctx: Parameters<DocumentsService['trashForRetention']>[0], policy: DocumentRetentionPolicy, doc: { id: string; title: string | null; filename: string }) {
        const title = doc.title ?? doc.filename;
        const metadata = { retention_policy_id: policy.id, policy_name: policy.name, action: policy.action, title };
        if (policy.action === DocumentRetentionAction.ARCHIVE) {
            const row = await this.prisma.document.update({ where: { id: doc.id }, data: { status: DocumentStatus.ARCHIVED, archived_at: new Date() } });
            await this.audit.record(ctx, 'document.archived', { resource_type: 'document', resource_id: doc.id, branch_id: row.branch_id, metadata: { ...metadata, automatic: true } });
            this.events.publish(ctx, { event_key: 'documents.document.archived', module: ModuleKey.DOCUMENTS, entity_type: RecordEntityType.DOCUMENT, entity_id: doc.id, payload: { title, retention_policy_id: policy.id } });
            return 'archived' as const;
        }
        await this.documents.trashForRetention(ctx, doc.id);
        if (policy.action === DocumentRetentionAction.SOFT_DELETE) return 'trashed' as const;
        // PERMANENT_DELETE: in the trash with a deletion request that a person with documents.deletions.approve executes.
        const request = await this.prisma.documentDeletionRequest.create({
            data: { organization_id: ctx.organization_id, document_id: doc.id, document_title: title, kind: DocumentDeletionKind.RETENTION, retention_policy_id: policy.id, reason: `Retention policy "${policy.name}" ended` },
        });
        await this.audit.record(ctx, 'document.permanent_deletion_requested', { resource_type: 'document', resource_id: doc.id, metadata: { ...metadata, request_id: request.id } });
        this.events.publish(ctx, { event_key: 'documents.deletion.requested', module: ModuleKey.DOCUMENTS, entity_type: RecordEntityType.DOCUMENT, entity_id: doc.id, payload: { request_id: request.id, title, reason: request.reason, retention_policy_id: policy.id, ...(await this.deletionApprovers(ctx, request.document_title)) } });
        return 'deletion_requested' as const;
    }
}
