import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { BaseListQuery, BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';
import { P } from '../common/people.utils';
import { PerformanceService } from './performance.service';
import {
    CycleDto, FeedbackDto, FeedbackQuery, FeedbackQuerySchema, GoalDto, GoalQuery, GoalQuerySchema, GoalUpdateDto, LaunchCycleDto, ReviewDto, ReviewQuery, ReviewQuerySchema,
    UpdateCycleDto, UpdateGoalDto, UpdateReviewDto,
} from './dto/performance.dto';
import { READ_PERFORMANCE } from './performance.constants';

const uuid = new ParseUUIDPipe();
const CYCLE_ID = { name: 'id', description: 'ID of the review cycle (UUID).' };
const REVIEW_ID = { name: 'id', description: 'ID of the performance review (UUID).' };
const GOAL_ID = { name: 'id', description: 'ID of the goal (UUID).' };
@ApiTags('People · Performance')
@ApiBearerAuth()
@Controller('people/performance')
@UseGuards(JwtGuard, PermissionsGuard)
export class PerformanceController {
    constructor(private readonly performance: PerformanceService) { }

    @ApiOperation({
        summary: 'List review cycles',
        description: 'Returns a paginated list of review cycles, newest period first; `search` matches the name. Each cycle includes `review_count`, `completed_count` (completed or acknowledged reviews) and `by_status`, counted over all reviews of the cycle.',
    })
    @Get('cycles')
    @RequireAnyPermission(P.perfReadAll, P.perfManage)
    cycles(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BaseListQuerySchema)) query: BaseListQuery) {
        return this.performance.cycles(ctx, query);
    }

    @ApiOperation({
        summary: 'Create a review cycle',
        description: 'Creates a review cycle in `PLANNED` status for a period, with an optional due date and a `template` defining the rating criteria and scale. Without a template, a default is used: a 1–5 scale with the criteria delivery and quality, collaboration, ownership, and growth and learning. Records an audit event and publishes `employees.performance_cycle.created`. Answers `400` `invalid_range` when the period ends before it starts.',
    })
    @Post('cycles')
    @RequirePermission(P.perfManage)
    createCycle(@CurrentOrg() ctx: OrgContext, @Body() dto: CycleDto) {
        return this.performance.createCycle(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a review cycle',
        description: 'Updates a review cycle; omitted fields stay unchanged. Use `status` to move it through `PLANNED`, `ACTIVE`, `COMPLETED` or `CANCELLED`; moving it to `COMPLETED` publishes `employees.performance_cycle.completed`. Existing reviews are not changed. Records an audit event. Answers `404` `cycle_not_found`.',
    })
    @ApiParam(CYCLE_ID)
    @Patch('cycles/:id')
    @RequirePermission(P.perfManage)
    updateCycle(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateCycleDto) {
        return this.performance.updateCycle(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Launch a review cycle',
        description: [
            'Creates one review per eligible employee and sets the cycle to `ACTIVE`. Eligible are active or on-leave, non-archived employees in your `employees.performance.manage` scope who have no review in this cycle yet, optionally limited to `employee_ids`. Launching again only adds reviews for employees who were missed.',
            '',
            "Each review starts in `SELF_ASSESSMENT`, with the employee's manager as reviewer (you when there is none), and copies the cycle's type, period, due date and rating scale. Publishes `employees.review.assigned` per employee and records an audit event.",
            '',
            'Returns `{ launched }`, the number of reviews created. Answers `409` `cycle_closed` for a completed or cancelled cycle.',
        ].join('\n'),
    })
    @ApiParam(CYCLE_ID)
    @Post('cycles/:id/launch')
    @RequirePermission(P.perfManage)
    launch(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: LaunchCycleDto) {
        return this.performance.launch(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'List performance reviews',
        description: [
            'Returns a paginated list of performance reviews, earliest due date first, each with employee, reviewer, cycle, `is_mine` and `is_reviewer`.',
            '',
            "**Visibility.** Reviews of employees in your `employees.performance.read_all` scope, reviews where you are the reviewer, and with `employees.performance.read_own` your own reviews once they are past `DRAFT`. On your own review the manager's assessment, ratings, overall rating, strengths, improvement areas and summary are `null` until it is `COMPLETED`.",
            '',
            "**Filters.** `cycle_id`, `employee_id`, `status` (comma-separated) and `mine` (`employee` for reviews about you, `reviewer` for reviews you write). `search` matches the employee's name.",
        ].join('\n'),
    })
    @Get('reviews')
    @RequireAnyPermission(...READ_PERFORMANCE)
    reviews(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ReviewQuerySchema)) query: ReviewQuery) {
        return this.performance.reviews(ctx, query);
    }

    @ApiOperation({
        summary: 'Get a performance review',
        description: "Returns one review with its employee, reviewer, full cycle (including the rating template), linked goals and feedback. Same visibility as the list: on your own review the manager's assessment and ratings stay hidden until it is completed, and manager-only feedback is left out. Answers `404` `review_not_found` when you cannot see it.",
    })
    @ApiParam(REVIEW_ID)
    @Get('reviews/:id')
    @RequireAnyPermission(...READ_PERFORMANCE)
    review(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.review(ctx, id);
    }

    @ApiOperation({
        summary: 'Create a performance review',
        description: "Creates a single review outside a launched cycle (for example a probation review), in `DRAFT` status, for an employee in your `employees.performance.manage` scope or in your reporting line. The reviewer defaults to the employee's manager, otherwise you. Pass `cycle_id` to attach it to a cycle. Records an audit event. Errors: `404` `employee_not_found` or `cycle_not_found`.",
    })
    @Post('reviews')
    @RequirePermission(P.perfManage)
    createReview(@CurrentOrg() ctx: OrgContext, @Body() dto: ReviewDto) {
        return this.performance.createReview(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a performance review',
        description: [
            'Updates a review. Which fields you may send depends on your role:',
            '',
            '- **The employee** writes `self_assessment` (while the review is `DRAFT` or `SELF_ASSESSMENT`) and `employee_comment`.',
            '- **The reviewer**, or anyone with `employees.performance.manage` over the employee, writes the manager fields: `manager_assessment`, `ratings`, `overall_rating`, `strengths`, `improvement_areas`, `summary`, dates and `reviewer_membership_id`, until the review is completed. When `ratings` is sent without `overall_rating`, the overall rating becomes their average.',
            '',
            'Records an audit event with the changed field names.',
            '',
            '**Errors.** `403` `not_self` or `not_reviewer` for fields that are not yours; `409` `review_locked`; `400` `no_changes`; `404` `review_not_found`.',
        ].join('\n'),
    })
    @ApiParam(REVIEW_ID)
    @Patch('reviews/:id')
    @RequireAnyPermission(...READ_PERFORMANCE)
    updateReview(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateReviewDto) {
        return this.performance.updateReview(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Submit my self assessment',
        description: 'Submits your self assessment on your own review and moves it from `DRAFT` or `SELF_ASSESSMENT` to `MANAGER_ASSESSMENT`. The reviewer is notified through the `employees.review.status_changed` event. Errors: `400` `self_assessment_required` when the self assessment is empty; `403` `not_self`; `409` `review_wrong_status`.',
    })
    @ApiParam(REVIEW_ID)
    @Post('reviews/:id/submit-self')
    @RequirePermission(P.perfReadOwn)
    submitSelf(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.transition(ctx, id, 'submit-self');
    }

    @ApiOperation({
        summary: 'Submit a manager review',
        description: "Submits the reviewer's assessment and moves the review to `SUBMITTED`. Allowed for the reviewer or anyone with `employees.performance.manage` over the employee, never the employee. The review needs a manager assessment and an overall rating. Records an audit event and publishes `employees.review.status_changed`. Errors: `400` `review_incomplete`; `403` `not_reviewer`; `409` `review_wrong_status` when the review is already submitted.",
    })
    @ApiParam(REVIEW_ID)
    @Post('reviews/:id/submit')
    @RequirePermission(P.perfManage)
    submit(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.transition(ctx, id, 'submit');
    }

    @ApiOperation({
        summary: 'Complete a performance review',
        description: "Moves a `SUBMITTED` review to `COMPLETED`. From then on the employee sees the manager's assessment and ratings, and the review can no longer be edited. The employee is notified through the `employees.review.status_changed` event. Errors: `403` `not_reviewer`; `409` `review_wrong_status`.",
    })
    @ApiParam(REVIEW_ID)
    @Post('reviews/:id/complete')
    @RequirePermission(P.perfManage)
    complete(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.transition(ctx, id, 'complete');
    }

    @ApiOperation({
        summary: 'Acknowledge my review',
        description: 'Confirms that you have read your completed review and moves it to `ACKNOWLEDGED`. The reviewer is notified through the `employees.review.status_changed` event. Errors: `403` `not_self`; `409` `review_wrong_status` when the review is not completed yet.',
    })
    @ApiParam(REVIEW_ID)
    @Post('reviews/:id/acknowledge')
    @RequirePermission(P.perfReadOwn)
    acknowledge(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.transition(ctx, id, 'acknowledge');
    }

    @ApiOperation({
        summary: 'List goals',
        description: [
            'Returns a paginated list of goals, objectives and key results, top-level goals first, then by due date. Each goal includes the employee, linked project, its last three check-ins, the number of child goals and `is_mine`.',
            '',
            '**Visibility.** Goals of employees in your `employees.performance.read_all` scope, goals of your direct reports, and with `employees.performance.read_own` your own goals marked `employee_visible`.',
            '',
            '**Filters.** `employee_id`, `status` (comma-separated), `kind` and `review_id`; `search` matches the title.',
        ].join('\n'),
    })
    @Get('goals')
    @RequireAnyPermission(...READ_PERFORMANCE)
    goals(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(GoalQuerySchema)) query: GoalQuery) {
        return this.performance.goals(ctx, query);
    }

    @ApiOperation({
        summary: 'Create a goal',
        description: 'Creates a goal, objective or key result for an employee: for yourself with `employees.performance.read_own`, or for someone in your `employees.performance.manage` scope or reporting line. With `parent_goal_id` (a goal of the same employee) it defaults to `KEY_RESULT`, otherwise `GOAL`; parent progress is rolled up from its children by weight. Records an audit event and publishes `employees.goal.created`. Errors: `404` `employee_not_found`, `goal_not_found` (parent) or `project_not_found`.',
    })
    @Post('goals')
    @RequireAnyPermission(P.perfManage, P.perfReadOwn)
    createGoal(@CurrentOrg() ctx: OrgContext, @Body() dto: GoalDto) {
        return this.performance.createGoal(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a goal',
        description: "Updates a goal; omitted fields stay unchanged and `employee_id` cannot be changed. Setting `status` to `ACHIEVED` the first time sets progress to 100 and stamps `completed_at`. The parent objective's progress is recalculated. You can edit your own goals, your reports' goals and goals in your `employees.performance.manage` scope. Records an audit event. Errors: `404` `goal_not_found`; `403` `forbidden`.",
    })
    @ApiParam(GOAL_ID)
    @Patch('goals/:id')
    @RequireAnyPermission(P.perfManage, P.perfReadOwn)
    updateGoal(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateGoalDto) {
        return this.performance.updateGoal(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Delete a goal',
        description: "Moves a goal to the People trash, where it can be restored until the retention period ends; its check-ins stay with it. The parent objective's progress is recalculated without it. Same access rules as updating a goal. Returns `{ id, trashed: true, purge_at }`.",
    })
    @ApiParam(GOAL_ID)
    @Delete('goals/:id')
    @RequireAnyPermission(P.perfManage, P.perfReadOwn)
    removeGoal(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.performance.removeGoal(ctx, id);
    }

    @ApiOperation({
        summary: 'Add a goal check-in',
        description: [
            'Records a progress update on a goal and returns the check-in.',
            '',
            '- When `progress_percent` is omitted but `current_value` is given and the goal has a `target_value`, progress is calculated as current ÷ target (capped at 100).',
            '- When `status` is omitted, it becomes `ACHIEVED` at 100% progress, or `IN_PROGRESS` when a not-started goal gets progress.',
            '',
            'The goal is updated with the new values and its parent objective is rolled up. Same access rules as updating a goal. Records an audit event and publishes `employees.goal.updated`.',
        ].join('\n'),
    })
    @ApiParam(GOAL_ID)
    @Post('goals/:id/updates')
    @RequireAnyPermission(P.perfManage, P.perfReadOwn)
    addGoalUpdate(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: GoalUpdateDto) {
        return this.performance.addGoalUpdate(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'List feedback',
        description: [
            'Returns a paginated list of feedback and recognition, newest first, filtered by `employee_id` and `kind`.',
            '',
            '**Visibility.** All feedback about employees in your `employees.performance.read_all` scope, feedback about you that is `EMPLOYEE_VISIBLE` or `PUBLIC`, feedback you wrote, and all `PUBLIC` feedback (recognition). For anonymous feedback the author is `null` unless you wrote it.',
        ].join('\n'),
    })
    @Get('feedback')
    @RequireAnyPermission(...READ_PERFORMANCE)
    feedback(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(FeedbackQuerySchema)) query: FeedbackQuery) {
        return this.performance.feedback(ctx, query);
    }

    @ApiOperation({
        summary: 'Give feedback',
        description: [
            'Records feedback about an employee. `MANAGER_FEEDBACK` and `PERFORMANCE_NOTE` need `employees.performance.manage` over the employee (scope or reporting line); peer feedback, achievements and recognition can be given about anyone in the organization. About yourself you can only give `EMPLOYEE_FEEDBACK`.',
            '',
            'Visibility defaults to `PUBLIC` for recognition, `MANAGERS_ONLY` for manager feedback and performance notes, and `EMPLOYEE_VISIBLE` otherwise. Public feedback also appears in the activity feed. Records an audit event and publishes `employees.feedback.created`.',
            '',
            '**Errors.** `403` `self_feedback`; `404` `employee_not_found`.',
        ].join('\n'),
    })
    @Post('feedback')
    @RequireAnyPermission(...READ_PERFORMANCE)
    addFeedback(@CurrentOrg() ctx: OrgContext, @Body() dto: FeedbackDto) {
        return this.performance.addFeedback(ctx, dto);
    }
}
