import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { AccessReviewsService } from './access-reviews.service';
import {
    AccessReviewItemQuery,
    AccessReviewItemQuerySchema,
    AccessReviewQuery,
    AccessReviewQuerySchema,
    CreateAccessReviewInput,
    CreateAccessReviewSchema,
    DecideItemInput,
    DecideItemSchema,
    ReassignItemInput,
    ReassignItemSchema,
} from './dto/access-review.dto';
import { AdminBody } from '@/shared/pipes/zod-body.pipe';

const VIEW = ['organizations.access_reviews.read', 'organizations.access_reviews.manage', 'organizations.access_reviews.decide'];
const MANAGE = 'organizations.access_reviews.manage';

/** Access reviews (01 §98). Reviewers only need `decide` and only see / decide their own items. */
@ApiTags('Admin · Access reviews')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class AccessReviewsController {
    constructor(private readonly reviews: AccessReviewsService) { }

    @Get('access-reviews')
    @RequireAnyPermission(...VIEW)
    @ApiOperation({
        summary: 'List access reviews',
        description: [
            'Returns a page of access reviews (certification campaigns), newest first by default. Filter by `status` and search by name with `search`; sort by `created_at`, `due_at` or `name`.',
            '',
            'Each review carries `stats` with item counts: `total`, `decided`, `pending`, `certified`, `revoked`, `modified` and `pending_apply` (revoke or modify decisions not applied yet).',
            '',
            '**Visibility.** With `organizations.access_reviews.read` or `organizations.access_reviews.manage` at organization scope you see every review; at branch or team scope you see reviews of those branches or teams. With only `organizations.access_reviews.decide` you see the reviews that have items assigned to you, and `stats` counts only your items.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AccessReviewQuerySchema)) query: AccessReviewQuery) {
        return this.reviews.findAll(ctx, query);
    }

    @Get('access-reviews/:id')
    @ApiParam({ name: 'id', description: 'ID of the access review (UUID).' })
    @RequireAnyPermission(...VIEW)
    @ApiOperation({
        summary: 'Get an access review',
        description: [
            'Returns one access review with its `stats`, a human-readable `scope_label` (branch or team name), the number of `unassigned_items`, and `reviewers`: per reviewer, the items `assigned` and `decided`, plus `has_decide_permission`. A reviewer without `organizations.access_reviews.decide` cannot record decisions, so grant the permission or reassign their items.',
            '',
            'Callers who only hold the decide permission see stats and reviewer progress for their own items only. Answers `404` `access_review_not_found` when the review does not exist or is not visible to you.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.reviews.get(ctx, id);
    }

    @Get('access-reviews/:id/items')
    @ApiParam({ name: 'id', description: 'ID of the access review (UUID).' })
    @RequireAnyPermission(...VIEW)
    @ApiOperation({
        summary: 'List items of an access review',
        description: [
            'Returns a page of review items, one per member under review, pending items first. Each item includes the member, the assigned reviewer, the `decision`, the `comment`, `applied_at`, the frozen `access_snapshot` (roles, permission grants, module overrides, branches, teams, modules, permission count, MFA status and last activity at the time the review started) and `can_decide`, which tells whether you can record a decision on it.',
            '',
            'Filter by `decision`, by `reviewer_membership_id`, or pass `mine=true` for items assigned to you; `search` matches the member name or email.',
            '',
            '**Visibility.** Callers with only `organizations.access_reviews.decide` (no read or manage permission) always see only the items assigned to them.',
        ].join('\n'),
    })
    items(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(AccessReviewItemQuerySchema)) query: AccessReviewItemQuery) {
        return this.reviews.items(ctx, id, query);
    }

    @Post('access-reviews')
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Create an access review',
        description: [
            'Creates an access review in `DRAFT` status. Choose who is reviewed with `scope_type` and `scope_id` (the whole organization, a branch, a branch and its sub-branches, or a team), optionally narrow it to members who hold permissions in certain `modules`, and choose how reviewers are picked with `reviewer_strategy`.',
            '',
            'Pass `start: true` to create and start the review in one call; the response is then the started review.',
            '',
            '**Errors.** `400` `access_review_due_past` when `due_at` is not in the future; `400` `access_review_dates` when `starts_at` is after `due_at`; `400` `scope_required` or `404` `scope_not_found` for a missing or unknown scope target; `404` `reviewer_not_found` when a listed reviewer is not an active member.',
            '',
            'Records the `access_review.created` audit event and publishes the `organizations.access_review.created` event.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(AdminBody(CreateAccessReviewSchema)) dto: CreateAccessReviewInput) {
        return this.reviews.create(ctx, dto);
    }

    @Post('access-reviews/:id/start')
    @ApiParam({ name: 'id', description: 'ID of the access review (UUID).' })
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Start an access review',
        description: [
            'Moves a `DRAFT` review to `IN_PROGRESS`. Every active or suspended member in scope (and, when `modules` is set, holding a permission in one of those modules) gets an item with a frozen snapshot of their current access and a reviewer resolved by the review\'s strategy:',
            '',
            '- `BRANCH_MANAGERS`: a manager of the member\'s branch, primary branch first.',
            '- `TEAM_LEADS`: a lead of one of the member\'s teams.',
            '- `LINE_MANAGER`: the member\'s manager in the employee directory.',
            '- `SPECIFIC`: the listed reviewers, assigned in turn.',
            '',
            'When no reviewer is found, the review creator, then an organization owner, is assigned. Nobody ever reviews their own access. `starts_at` is set to now when it was empty.',
            '',
            'Assigned reviewers are notified. Records the `access_review.started` audit event. Errors: `409` `access_review_not_draft`; `400` `access_review_empty` when nobody matches the scope and module filter.',
        ].join('\n'),
    })
    start(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.reviews.start(ctx, id);
    }

    @Post('access-reviews/:id/apply')
    @ApiParam({ name: 'id', description: 'ID of the access review (UUID).' })
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Apply access review decisions',
        description: [
            'Carries out every `REVOKED` and `MODIFIED` decision not applied yet. A revoke removes all of the member\'s role assignments and `ALLOW` permission grants (explicit denies stay). A modify removes the role assignments, revokes the grants and disables the modules picked in the decision; assignments or grants already removed since the snapshot are skipped. `CERTIFIED` items need no action.',
            '',
            'Each item is applied independently: the response gives `applied` and `failed` counts and per-item `results` with the number of `changes` or an `error`. Failed items stay unapplied so you can retry. Each applied item records the `access_review.decision_applied` audit event, and the underlying role and grant changes are audited as usual.',
            '',
            'Answers `409` `access_review_not_in_progress` unless the review is `IN_PROGRESS`.',
        ].join('\n'),
    })
    apply(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.reviews.apply(ctx, id);
    }

    @Post('access-reviews/:id/complete')
    @ApiParam({ name: 'id', description: 'ID of the access review (UUID).' })
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Complete an access review',
        description: [
            'Closes an `IN_PROGRESS` review as `COMPLETED` and sets `completed_at`. Every item must have a decision, and every revoke or modify decision must have been applied first.',
            '',
            'Errors: `409` `access_review_not_in_progress`; `409` `access_review_pending_items` while items still need a decision; `409` `access_review_unapplied` while decisions are waiting to be applied. Records the `access_review.completed` audit event.',
        ].join('\n'),
    })
    complete(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.reviews.complete(ctx, id);
    }

    @Post('access-reviews/:id/cancel')
    @ApiParam({ name: 'id', description: 'ID of the access review (UUID).' })
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Cancel an access review',
        description: 'Cancels a `DRAFT` or `IN_PROGRESS` review. Decisions already applied are not rolled back. Answers `409` `access_review_closed` when the review is already completed or cancelled. Records the `access_review.cancelled` audit event.',
    })
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.reviews.cancel(ctx, id);
    }

    @Patch('access-review-items/:id')
    @ApiParam({ name: 'id', description: 'ID of the access review item (UUID).' })
    @RequirePermission('organizations.access_reviews.decide')
    @ApiOperation({
        summary: 'Decide on an access review item',
        description: [
            'Records your decision on an item assigned to you: `CERTIFIED` keeps the access, `REVOKED` removes all roles and allow grants, `MODIFIED` removes only what you pick in `changes`. A `comment` is required for revoke and modify. You can change your decision until it is applied; nothing changes on the member until the review is applied.',
            '',
            'For `MODIFIED`, the role assignment and grant ids must come from the item\'s `access_snapshot`, otherwise `400` `access_review_change_unknown`.',
            '',
            '**Errors.** `409` `access_review_not_in_progress`; `403` `access_review_self` for your own access; `403` `access_review_not_assigned` when the item is assigned to someone else; `409` `access_review_item_applied` once the decision was applied. Records the `access_review.decision_recorded` audit event.',
        ].join('\n'),
    })
    decide(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(AdminBody(DecideItemSchema)) dto: DecideItemInput) {
        return this.reviews.decide(ctx, id, dto);
    }

    @Post('access-review-items/:id/reassign')
    @ApiParam({ name: 'id', description: 'ID of the access review item (UUID).' })
    @HttpCode(200)
    @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Reassign an access review item',
        description: [
            'Assigns an item to another reviewer, for example an unassigned item or one whose reviewer is away. The new reviewer must be an active member and cannot be the member under review. The new reviewer is notified.',
            '',
            'Errors: `409` `access_review_not_in_progress`; `400` `access_review_self`; `404` `membership_not_found`; `400` `membership_not_active`. Records the `access_review.reviewer_changed` audit event.',
        ].join('\n'),
    })
    reassign(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(AdminBody(ReassignItemSchema)) dto: ReassignItemInput) {
        return this.reviews.reassign(ctx, id, dto);
    }
}
