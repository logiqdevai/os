import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { RetentionService } from '../services/retention.service';
import { FoldersService } from '../services/folders.service';
import { CreateRetentionPolicyDto, DeletionQuery, DeletionQuerySchema, RejectDeletionDto, RequestDeletionDto, RetentionPolicyQuery, RetentionPolicyQuerySchema, UpdateRetentionPolicyDto } from '../dto/retention.dto';
import { BigIntInterceptor } from '../utils/serialize.utils';

/** Retention policies, legal holds overview and permanent deletion requests (17 §13). */
@ApiTags('Files · Retention')
@ApiBearerAuth()
@Controller('files/retention')
@UseGuards(JwtGuard, PermissionsGuard)
@UseInterceptors(BigIntInterceptor)
export class RetentionController {
    constructor(
        private readonly retention: RetentionService,
        private readonly folders: FoldersService,
    ) { }

    @Get('policies')
    @RequirePermission('documents.retention.manage')
    @ApiOperation({
        summary: 'List retention policies',
        description: [
            "Returns the organization's document retention policies. By default only live policies are listed; pass `archived=true` to list the archived ones instead.",
            '',
            'Active policies come first, then policies are sorted by name. Each policy includes its `category` (`id`, `name`) and `_count` with the number of `documents` it governs and the number of categories that use it as their default (`default_for_categories`). Policies with `enforced_by_module` set are mandated by another module and are read-only.',
        ].join('\n'),
    })
    policies(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(RetentionPolicyQuerySchema)) query: RetentionPolicyQuery) {
        return this.retention.listPolicies(ctx, query.archived);
    }

    @Post('policies')
    @RequirePermission('documents.retention.manage')
    @ApiOperation({
        summary: 'Create a retention policy',
        description: [
            'Creates a retention policy: how long documents are kept (`retain_days`, counted from `anchor`) and what happens when that period ends (`action`). Leave `retain_days` out to retain documents indefinitely.',
            '',
            'A policy can be tied to a document category (`category_id`) and a scope. When a category uses an active policy as its default, new documents uploaded in that category get the policy, with an expiry date when the anchor is `CREATED`.',
            '',
            '**Enforcement.** A daily job applies every active policy: documents whose period has ended are archived (`ARCHIVE`), moved to the trash (`SOFT_DELETE`), or moved to the trash with a permanent deletion request of kind `RETENTION` that someone with `documents.deletions.approve` must approve (`PERMANENT_DELETE`). A document follows its own policy, otherwise the most specific matching policy (category and scope, then category, then scope, then any; the longer period wins a tie). `LAST_MODIFIED` counts from the newest file version; `RECORD_CLOSED` applies once the owning module sets the document expiry. Legal holds always win, and an organization-wide legal hold allows only archiving.',
            '',
            'Records an audit event and publishes the `documents.retention_policy.created` event. `404` `category_not_found` when `category_id` does not belong to the organization.',
        ].join('\n'),
    })
    createPolicy(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateRetentionPolicyDto) {
        return this.retention.createPolicy(ctx, dto);
    }

    @Patch('policies/:id')
    @RequirePermission('documents.retention.manage')
    @ApiParam({ name: 'id', description: 'ID of the retention policy (UUID).' })
    @ApiOperation({
        summary: 'Update a retention policy',
        description: [
            'Changes any field of a live retention policy; omitted fields stay as they are. Changes apply to documents that receive the policy from now on and do not recompute expiry dates already set on documents.',
            '',
            'Records an audit event with the previous and new values.',
            '',
            '- `404` `retention_policy_not_found` when the policy does not exist or is archived.',
            '- `409` `retention_policy_enforced` when the policy is mandated by another module (`enforced_by_module`).',
            '- `404` `category_not_found` when `category_id` does not belong to the organization.',
        ].join('\n'),
    })
    updatePolicy(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRetentionPolicyDto) {
        return this.retention.updatePolicy(ctx, id, dto);
    }

    @Post('policies/:id/archive')
    @RequirePermission('documents.retention.manage')
    @ApiParam({ name: 'id', description: 'ID of the retention policy (UUID).' })
    @ApiOperation({
        summary: 'Archive a retention policy',
        description: [
            'Archives a live retention policy and switches it off (`is_active: false`). Archived policies are hidden from the default list and are never purged; restore one to use it again.',
            '',
            'Records an audit event. `404` `retention_policy_not_found` when the policy does not exist or is already archived; `409` `retention_policy_enforced` when another module mandates it.',
        ].join('\n'),
    })
    archivePolicy(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.retention.archivePolicy(ctx, id);
    }

    @Post('policies/:id/restore')
    @RequirePermission('documents.retention.manage')
    @ApiParam({ name: 'id', description: 'ID of the retention policy (UUID).' })
    @ApiOperation({
        summary: 'Restore a retention policy',
        description: [
            'Brings an archived retention policy back to the live list. It comes back inactive, because archiving switched it off: set `is_active: true` with an update to apply it again.',
            '',
            'Idempotent: restoring a policy that is not archived returns it unchanged. Records an audit event when something changed. `404` `retention_policy_not_found` when the policy does not exist.',
        ].join('\n'),
    })
    restorePolicy(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.retention.restorePolicy(ctx, id);
    }

    @Get('holds')
    @RequireAnyPermission('documents.legal_hold.manage', 'documents.retention.manage')
    @ApiOperation({
        summary: 'List legal holds',
        description: [
            'Returns everything currently on legal hold in the organization, in two arrays: `folders` (not deleted) and `documents` (including documents in the trash, with `deleted_at` set).',
            '',
            'Each entry carries its `legal_hold_reason` and `legal_hold_set_at`; documents also return `title` (the filename when no title is set). A legal hold blocks permanent deletion of the item, and a hold on a folder covers the documents inside it.',
        ].join('\n'),
    })
    holds(@CurrentOrg() ctx: OrgContext) {
        return this.folders.holds(ctx);
    }

    @Get('deletion-requests')
    @RequireAnyPermission('documents.deletions.approve', 'documents.documents.delete')
    @ApiOperation({
        summary: 'List permanent deletion requests',
        description: [
            'Returns a paginated list of permanent deletion requests for documents, newest first by default (`order_direction` flips the order).',
            '',
            'Filter by `status` (`REQUESTED` for the approval queue) and search by document title with `search`. Each request includes the document title captured at request time and `is_mine`, which is `true` when you made the request (you can cancel those, and cannot approve them).',
        ].join('\n'),
    })
    deletionRequests(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DeletionQuerySchema)) query: DeletionQuery) {
        return this.retention.listDeletionRequests(ctx, query);
    }

    @Post('deletion-requests')
    @RequirePermission('documents.documents.delete')
    @ApiOperation({
        summary: 'Request permanent deletion of a document',
        description: [
            'Asks for a document in the trash to be deleted permanently. Permanent deletion is a four-eyes workflow: the request waits with status `REQUESTED` until a different person approves or rejects it.',
            '',
            'Records an audit event and publishes the `documents.deletion.requested` event.',
            '',
            '- `409` `document_not_deleted` when the document is not in the trash yet.',
            '- `409` `document_legal_hold` when the document, or a folder above it, is on legal hold.',
            '- `409` `deletion_already_requested` when a request for the document is already waiting.',
        ].join('\n'),
    })
    requestDeletion(@CurrentOrg() ctx: OrgContext, @Body() dto: RequestDeletionDto) {
        return this.retention.requestPermanent(ctx, dto);
    }

    @Post('deletion-requests/:id/approve')
    @RequirePermission('documents.deletions.approve')
    @ApiParam({ name: 'id', description: 'ID of the permanent deletion request (UUID).' })
    @ApiOperation({
        summary: 'Approve a permanent deletion request',
        description: [
            'Approves a waiting request and executes it straight away: the stored bytes of every version are removed and the document record is deleted. This cannot be undone. The request moves to `EXECUTED` and is returned with the approver and the purged storage keys.',
            '',
            'Records a `document.purged` audit event and publishes `documents.document.deleted` with `permanent: true`.',
            '',
            '- `403` `deletion_self_approval` when you made the request: a different person must approve.',
            '- `409` `deletion_request_decided` when the request is no longer `REQUESTED`.',
            '- `409` `legal_hold` when an organization-wide legal hold is on, or `document_legal_hold` when the document is held.',
            '- `404` `deletion_request_not_found` or `document_not_found`.',
        ].join('\n'),
    })
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.retention.approve(ctx, id);
    }

    @Post('deletion-requests/:id/reject')
    @RequirePermission('documents.deletions.approve')
    @ApiParam({ name: 'id', description: 'ID of the permanent deletion request (UUID).' })
    @ApiOperation({
        summary: 'Reject a permanent deletion request',
        description: [
            'Rejects a waiting request; the document stays in the trash. The optional `reason` is stored on the request as `rejected_reason`, and you are recorded as the decider.',
            '',
            'Records an audit event. `409` `deletion_request_decided` when the request is no longer `REQUESTED`; `404` `deletion_request_not_found` when it does not exist.',
        ].join('\n'),
    })
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectDeletionDto) {
        return this.retention.reject(ctx, id, dto.reason);
    }

    @Post('deletion-requests/:id/cancel')
    @RequirePermission('documents.documents.delete')
    @ApiParam({ name: 'id', description: 'ID of the permanent deletion request (UUID).' })
    @ApiOperation({
        summary: 'Cancel a permanent deletion request',
        description: [
            'Withdraws a waiting permanent deletion request you made. The request moves to `CANCELLED` and the document stays in the trash.',
            '',
            'Records an audit event. `403` `deletion_cancel_forbidden` when someone else made the request; `409` `deletion_request_decided` when it is no longer `REQUESTED`.',
        ].join('\n'),
    })
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.retention.cancel(ctx, id);
    }
}
