import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ApprovalsService } from '../services/approvals.service';
import { ApprovalDecisionDto, ApprovalQuery, ApprovalQuerySchema, CreateApprovalDto } from '../dto/approvals.dto';
import { BigIntInterceptor } from '../utils/serialize.utils';

const APPROVAL_ID = { name: 'id', description: 'ID of the approval request (UUID).' };

/** Document approvals bound to a version. */
@ApiTags('Files · Approvals')
@ApiBearerAuth()
@Controller('files/approvals')
@UseGuards(JwtGuard, PermissionsGuard)
@UseInterceptors(BigIntInterceptor)
export class ApprovalsController {
    constructor(private readonly approvals: ApprovalsService) { }

    @Get()
    @RequirePermission('documents.documents.read')
    @ApiOperation({
        summary: 'List approval requests',
        description: [
            'Returns a paginated list of approval requests on documents you can see, newest first (`order_direction` flips the order). Requests on documents in the trash are left out.',
            '',
            '**Filters.** `mine=true` returns pending requests still waiting for your decision; `requested=true` returns requests you created. Filter further by `status` or `document_id`. `search` matches the request title and the document title.',
            '',
            'Each request includes the document, the exact version under review, the requester, the approvers with their decisions, `my_decision` (your decision, `PENDING`, or null when you are not an approver), `can_decide`, `can_cancel` (you made the request or administer approvals organization-wide), and `version_superseded` (true when a newer version has been uploaded since).',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ApprovalQuerySchema)) query: ApprovalQuery) {
        return this.approvals.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('documents.documents.read')
    @ApiParam(APPROVAL_ID)
    @ApiOperation({
        summary: 'Get an approval request',
        description: 'Returns one approval request with its document, version, requester, approvers and their decisions and comments, plus `my_decision`, `can_decide`, `can_cancel` and `version_superseded`. Returns `404` `approval_not_found` when the request does not exist or you cannot see its document.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.approvals.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('documents.documents.approve')
    @ApiOperation({
        summary: 'Request approval of a document version',
        description: [
            'Asks one or more members to approve a specific version of a document (the current version unless you pass `version_id`). The approval is bound to that version: uploading a newer version does not carry the approval over.',
            '',
            'With `require_all` (default `true`) every approver must approve; with `false` the first approval completes the request. The title defaults to "Approve <document> v<N>". The document approval status becomes `PENDING`.',
            '',
            '- `404` `version_not_found` or `approver_not_found` (approvers must be active members)',
            '- `409` `version_unavailable` when the version is not available, or `approval_pending` when this version already has a pending request',
            '- `400` `approval_due_past` when `due_at` is not in the future',
            '',
            'Records a `document.approval_requested` audit event and publishes `documents.approval.requested`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateApprovalDto) {
        return this.approvals.create(ctx, dto);
    }

    @Post(':id/decision')
    @RequirePermission('documents.documents.approve')
    @ApiParam(APPROVAL_ID)
    @ApiOperation({
        summary: 'Decide on an approval request',
        description: [
            'Records your decision as an approver: `APPROVED`, `REJECTED` or `CHANGES_REQUESTED`. A `comment` is required unless you approve (`400` `approval_comment_required`).',
            '',
            '**Outcome.** A rejection or change request completes the request at once with that status. An approval completes it as `APPROVED` when `require_all` is false or every approver has approved; otherwise it stays `PENDING`. When approved, the document records the approved version, and its status becomes `APPROVED` if that version is still the current one.',
            '',
            'Returns `403` `not_an_approver`, `409` `approval_already_decided` or `409` `approval_completed`. Records a `document.approval_decided` audit event and publishes `documents.document.approved`, `documents.approval.rejected` (rejected or changes requested) or `documents.approval.decided` (still pending). Returns the updated request.',
        ].join('\n'),
    })
    decide(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ApprovalDecisionDto) {
        return this.approvals.decide(ctx, id, dto);
    }

    @Post(':id/cancel')
    @RequirePermission('documents.documents.approve')
    @ApiParam(APPROVAL_ID)
    @ApiOperation({
        summary: 'Cancel an approval request',
        description: 'Cancels a pending approval request; approvers can no longer decide on it and the document approval status becomes `CANCELLED`. Only the member who requested the approval can cancel it, or someone whose `documents.documents.approve` applies organization-wide (`403` `approval_cancel_forbidden` otherwise). Returns `409` `approval_completed` when the request is no longer pending. Records a `document.approval_cancelled` audit event and returns the updated request.',
    })
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.approvals.cancel(ctx, id);
    }
}
