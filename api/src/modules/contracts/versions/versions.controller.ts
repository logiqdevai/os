import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ContractVersionsService } from './versions.service';
import {
    ApprovalDecisionDto, CommentsQuery, CommentsQuerySchema, CompareQuery, CompareQuerySchema, CreateCommentDto, CreateVersionDto, RequestReviewDto, ResolveCommentDto, ReviewDecisionDto,
    SubmitApprovalDto, UpdateSectionsDto, UpdateVersionDto,
} from './dto/version.dto';

const READ = 'contracts.contracts.read';

const CONTRACT_PARAM = { name: 'id', description: 'ID of the contract (UUID).' };
const VERSION_PARAM = { name: 'vid', description: 'ID of the contract version (UUID). It must belong to the contract.' };

@ApiTags('Contracts · Versions, review & approval')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class ContractVersionsController {
    constructor(private readonly versions: ContractVersionsService) { }

    @Get('contract-approvals/mine') @RequirePermission('contracts.contracts.approve')
    @ApiOperation({
        summary: 'List contract approvals waiting on you',
        description: 'Returns your approver inbox as `{ data }`: pending approval steps assigned to you on versions that are still in approval, oldest request first, each with the version label and the contract (number, title, status). Steps whose earlier steps are still open are included too; deciding them answers `409` `approval_step_not_current` until their turn.',
    })
    mine(@CurrentOrg() ctx: OrgContext) { return this.versions.myApprovals(ctx); }

    @Get('contracts/:id/compare') @RequirePermission(READ)
    @ApiParam(CONTRACT_PARAM)
    @ApiOperation({
        summary: 'Compare two contract versions',
        description: 'Compares the versions `from` and `to` of this contract section by section, matching sections by `key`. Each section has a `status` (`added`, `removed`, `changed`, `same`), the old and new title and a line diff (`op`: `same`, `add`, `del`). `summary` counts the sections per status. `404` `contract_version_not_found` when either version is not part of the contract.',
    })
    compare(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(CompareQuerySchema)) q: CompareQuery) { return this.versions.compare(ctx, id, q); }

    @Get('contracts/:id/versions/:vid') @RequirePermission(READ)
    @ApiParam(CONTRACT_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'Get a contract version',
        description: 'Returns the version with its ordered sections (and the library clause each one embeds), approval steps with approvers, review requests with reviewers, the source template version and its signature requests. It adds `unresolved_blocking_comments` (signing is blocked while above 0) and `editable` (`true` only for `DRAFT` versions).',
    })
    getVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('vid', ParseUUIDPipe) vid: string) { return this.versions.getVersion(ctx, id, vid); }

    @Post('contracts/:id/versions') @RequirePermission('contracts.versions.create')
    @ApiParam(CONTRACT_PARAM)
    @ApiOperation({
        summary: 'Create a contract version',
        description: [
            'Creates a new `DRAFT` version (labelled `v0.<n>`) by copying the current version, or the version in `from_version_id` to restore an older text. The new version becomes current, the previous current version is marked `SUPERSEDED` when it was a draft, in review or approved, and the contract goes back to `DRAFT`.',
            '',
            'Errors (`409`): `contract_not_editable` once the contract is signed or closed (create an amendment instead); `version_locked` while the current version is out for signature (cancel the request first). `404` `contract_version_not_found` for an unknown `from_version_id`. Records an audit event and publishes `contracts.version.created`.',
        ].join('\n'),
    })
    createVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateVersionDto) { return this.versions.createVersion(ctx, id, dto); }

    @Patch('contracts/:id/versions/:vid') @RequirePermission('contracts.contracts.update')
    @ApiParam(CONTRACT_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'Update a contract version',
        description: 'Changes the `change_summary` or the `customer_visible` flag, which controls whether the version is shown in the customer portal. Works on versions in any status because the text is not touched. Returns the version. `404` `contract_version_not_found` when the version is not part of the contract. Records an audit event.',
    })
    updateVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('vid', ParseUUIDPipe) vid: string, @Body() dto: UpdateVersionDto) { return this.versions.updateVersion(ctx, id, vid, dto); }

    @Put('contracts/:id/versions/:vid/sections') @RequirePermission('contracts.contracts.update')
    @ApiParam(CONTRACT_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'Save the sections of a draft version',
        description: [
            'Replaces the text of a `DRAFT` version with the ordered list you send. Sections are matched by `key`, so existing sections keep their IDs (comments and obligations stay attached); keys you leave out are deleted. The content hash is recomputed. Suitable for autosave.',
            '',
            'Errors: `409` `version_not_editable` when the version is not a draft (create a new version); `400` `duplicate_section_key`; `404` `clause_version_not_found`. Records an audit event with added and removed keys and publishes `contracts.version.updated`.',
        ].join('\n'),
    })
    updateSections(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('vid', ParseUUIDPipe) vid: string, @Body() dto: UpdateSectionsDto) { return this.versions.updateSections(ctx, id, vid, dto); }

    @Post('contracts/:id/versions/:vid/reviews') @RequirePermission('contracts.contracts.update')
    @ApiParam(CONTRACT_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'Request a review of a contract version',
        description: [
            'Asks team members (`reviewer_membership_ids`) and/or customer contacts (`reviewer_contact_ids`) to review a draft version, with an optional due date and comment. The version becomes `IN_REVIEW` and the contract `INTERNAL_REVIEW` (or `CUSTOMER_REVIEW` when only contacts are asked).',
            '',
            'Reviews are advisory and separate from approval. Errors: `409` `version_not_reviewable` unless the version is `DRAFT` or `IN_REVIEW`; `400` `reviewers_required`; `404` `reviewer_not_found`. Records an audit event and publishes `contracts.contract.review_requested`.',
        ].join('\n'),
    })
    requestReview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('vid', ParseUUIDPipe) vid: string, @Body() dto: RequestReviewDto) { return this.versions.requestReview(ctx, id, vid, dto); }

    @Post('contracts/:id/reviews/:reviewId/decision') @RequirePermission('contracts.contracts.review')
    @ApiParam(CONTRACT_PARAM) @ApiParam({ name: 'reviewId', description: 'ID of the review request (UUID).' })
    @ApiOperation({
        summary: 'Decide a contract review',
        description: [
            'Records your review decision: `APPROVED`, `REJECTED` or `CHANGES_REQUESTED`, with an optional comment. A rejection or change request sends a version that is `IN_REVIEW` back to `DRAFT` (and the contract to `DRAFT`).',
            '',
            'Errors: `403` `not_the_reviewer` unless you are the requested reviewer; `409` `review_decided`; `404` `contract_review_not_found`. Returns the version. Records an audit event and publishes `contracts.contract.review_decided`.',
        ].join('\n'),
    })
    decideReview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('reviewId', ParseUUIDPipe) reviewId: string, @Body() dto: ReviewDecisionDto) { return this.versions.decideReview(ctx, id, reviewId, dto); }

    @Get('contracts/:id/versions/:vid/approval-preview') @RequirePermission(READ)
    @ApiParam(CONTRACT_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'Preview the approval steps of a version',
        description: 'Shows which approval steps submitting this version would create, without changing anything. `source` is `rules` (enabled approval rules whose conditions match the contract), `type` (the contract type workflow, used when no rule adds steps) or `none` (the version would be approved at once). Returns `matched_rules` and the resolved `steps`; team approvers are resolved to the team lead.',
    })
    approvalPreview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('vid', ParseUUIDPipe) vid: string) { return this.versions.approvalPreview(ctx, id, vid); }

    @Post('contracts/:id/versions/:vid/submit-for-approval') @RequirePermission('contracts.contracts.update')
    @ApiParam(CONTRACT_PARAM) @ApiParam(VERSION_PARAM)
    @ApiOperation({
        summary: 'Submit a contract version for approval',
        description: [
            'Starts the approval chain for the current version. Any `{{placeholders}}` that the contract details can now fill are filled first. The steps come from `steps` when you send them, otherwise from the matching approval rules or the contract type workflow (see the approval preview).',
            '',
            '- With steps: the version becomes `IN_REVIEW`, the contract `APPROVAL_REQUIRED`, and `contracts.contract.approval_requested` is published for the first step.',
            '- Without steps: the version is approved at once (`APPROVED`), the contract becomes `READY_FOR_SIGNATURE`, and `contracts.contract.approved` is published.',
            '',
            'Errors: `409` `version_not_current` or `version_not_submittable`; `400` `required_metadata_missing` (with `missing`) when contract type fields are empty; `400` `unresolved_variables` (with `missing`); `404` `approver_not_found`. Records an audit event.',
        ].join('\n'),
    })
    submit(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('vid', ParseUUIDPipe) vid: string, @Body() dto: SubmitApprovalDto) { return this.versions.submitForApproval(ctx, id, vid, dto); }

    @Post('contracts/:id/approvals/:approvalId/decision') @RequirePermission('contracts.contracts.approve')
    @ApiParam(CONTRACT_PARAM) @ApiParam({ name: 'approvalId', description: 'ID of the approval step (UUID).' })
    @ApiOperation({
        summary: 'Decide a contract approval step',
        description: [
            'Approves or rejects one approval step assigned to you. Steps are decided in order: lower step numbers first; approvers with the same number decide in parallel.',
            '',
            '- `REJECTED` sends the version and the contract back to `DRAFT` and publishes `contracts.contract.approval_rejected`.',
            '- `APPROVED` on the last open step approves the version and makes the contract `READY_FOR_SIGNATURE` (`contracts.contract.approved`); otherwise the next step is requested (`contracts.contract.approval_requested`).',
            '',
            'Errors: `403` `not_the_approver`; `409` `approval_decided`, `version_not_in_approval` or `approval_step_not_current`; `404` `contract_approval_not_found`. Returns the version. Records an audit event.',
        ].join('\n'),
    })
    decideApproval(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('approvalId', ParseUUIDPipe) approvalId: string, @Body() dto: ApprovalDecisionDto) { return this.versions.decideApproval(ctx, id, approvalId, dto); }

    @Get('contracts/:id/comments') @RequirePermission(READ)
    @ApiParam(CONTRACT_PARAM)
    @ApiOperation({
        summary: 'List contract comments',
        description: 'Returns the comments on all versions of the contract as `{ data, current_version_id }`, oldest first, each with its author, section and version label. Filter by `version_id`, `section_id` or `resolved`. Internal comments are included only when you hold `contracts.comments.internal.read`.',
    })
    listComments(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(CommentsQuerySchema)) q: CommentsQuery) { return this.versions.listComments(ctx, id, q); }

    @Post('contracts/:id/comments') @RequireAnyPermission('contracts.contracts.update', 'contracts.contracts.review')
    @ApiParam(CONTRACT_PARAM)
    @ApiOperation({
        summary: 'Add a contract comment',
        description: [
            'Adds a comment to a version (default: the current version), optionally on a section or as a reply. Comments are internal by default; writing an internal comment needs `contracts.comments.internal.read` (`403` `internal_comments_forbidden` otherwise). A blocking comment (`is_blocking: true`) prevents sending the version for signature until it is resolved.',
            '',
            'Errors: `404` `contract_version_not_found` or `section_not_found`; `400` `invalid_parent_comment` when a reply is on another version or has a different visibility than its parent. Records an audit event and publishes `contracts.comment.created`.',
        ].join('\n'),
    })
    createComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateCommentDto) { return this.versions.createComment(ctx, id, dto); }

    @Patch('contracts/:id/comments/:commentId') @RequireAnyPermission('contracts.contracts.update', 'contracts.contracts.review')
    @ApiParam(CONTRACT_PARAM) @ApiParam({ name: 'commentId', description: 'ID of the comment (UUID).' })
    @ApiOperation({
        summary: 'Resolve or reopen a contract comment',
        description: 'Marks the comment resolved (`resolved: true`, stamping who and when) or reopens it (`false`). Resolving the last blocking comment lets the version be sent for signature. `404` `comment_not_found`, also for internal comments when you lack `contracts.comments.internal.read`. Records an audit event.',
    })
    resolveComment(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('commentId', ParseUUIDPipe) commentId: string, @Body() dto: ResolveCommentDto) { return this.versions.resolveComment(ctx, id, commentId, dto); }
}
