import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { P } from '../common/people.utils';
import { PerformancePlansService } from './performance-plans.service';
import {
    CalibrateReviewDto, ClosePipDto, DeclineFeedbackRequestDto, FeedbackRequestDto, FeedbackRequestQuery, FeedbackRequestQuerySchema, PipDto, PipItemDto, PipQuery, PipQuerySchema,
    SubmitFeedbackRequestDto, UpdatePipDto, UpdatePipItemDto,
} from './dto/performance-plans.dto';
import { READ_PERFORMANCE } from './performance.constants';

const uuid = new ParseUUIDPipe();
const PLAN_ID = { name: 'id', description: 'ID of the improvement plan (UUID).' };
const REQUEST_ID = { name: 'id', description: 'ID of the feedback request (UUID).' };
@ApiTags('People · Performance')
@ApiBearerAuth()
@Controller('people/performance')
@UseGuards(JwtGuard, PermissionsGuard)
export class PerformancePlansController {
    constructor(private readonly plans: PerformancePlansService) { }

    // ------------------------------------------------------------ improvement plans

    @Get('improvement-plans')
    @RequireAnyPermission(...READ_PERFORMANCE)
    @ApiOperation({
        summary: 'List improvement plans',
        description: [
            'Returns a paginated list of performance improvement plans, ordered by status and end date. Each plan includes its employee, items, linked review, `is_mine`, `met_count` (items met) and `check_in_due` (an active plan whose next check-in date has arrived).',
            '',
            '**Visibility.** Plans of employees in your `employees.performance.read_all` scope, plans where you are the manager or HR partner, and with `employees.performance.read_own` your own plans once they are no longer drafts.',
            '',
            "**Filters.** `employee_id` and `status` (comma-separated); `search` matches the title and the employee's preferred name.",
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PipQuerySchema)) query: PipQuery) {
        return this.plans.plans(ctx, query);
    }

    @ApiOperation({
        summary: 'Get an improvement plan',
        description: 'Returns one improvement plan with its employee, items in order, linked review, `met_count` and `check_in_due`. Same visibility as the list; an employee cannot see their own plan while it is a draft. Answers `404` `pip_not_found` when you cannot see it.',
    })
    @ApiParam(PLAN_ID)
    @Get('improvement-plans/:id')
    @RequireAnyPermission(...READ_PERFORMANCE)
    get(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.plans.plan(ctx, id);
    }

    @Post('improvement-plans')
    @RequirePermission(P.perfManage)
    @ApiOperation({
        summary: 'Create an improvement plan',
        description: [
            'Opens a performance improvement plan in `DRAFT` for an employee in your `employees.performance.manage` scope or reporting line, with its reason, objectives, period, check-in frequency and up to 30 measurable items. The employee does not see it until it is activated.',
            '',
            "The manager defaults to the employee's manager, otherwise you; you can also name an HR partner. Records an audit event and publishes `employees.pip.created`.",
            '',
            '**Errors.** `403` `self_pip` for yourself; `400` `invalid_range`; `409` `pip_open` when the employee already has a draft or active plan; `404` `employee_not_found` or `membership_not_found`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: PipDto) {
        return this.plans.createPlan(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update an improvement plan',
        description: "Updates a draft or active plan; omitted fields stay unchanged. `employee_id` and `items` are ignored here: add and evaluate items with their own endpoints. Allowed for the plan's manager or HR partner (with `employees.performance.manage`) and for anyone managing the employee. Records an audit event. Errors: `409` `pip_closed`; `400` `invalid_range`; `404` `pip_not_found` or `membership_not_found`.",
    })
    @ApiParam(PLAN_ID)
    @Patch('improvement-plans/:id')
    @RequirePermission(P.perfManage)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdatePipDto) {
        return this.plans.updatePlan(ctx, id, dto);
    }

    @Post('improvement-plans/:id/activate')
    @RequirePermission(P.perfManage)
    @ApiOperation({
        summary: 'Activate an improvement plan',
        description: 'Moves a draft plan to `ACTIVE`, which shares it with the employee. The first check-in is scheduled `check_in_frequency_days` after the start date (or today, if later). The employee and HR partner are notified through `employees.pip.activated`, and an audit event is recorded. Errors: `409` `pip_not_draft`; `400` `pip_no_items` when the plan has no items.',
    })
    @ApiParam(PLAN_ID)
    activate(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.plans.activatePlan(ctx, id);
    }

    @Post('improvement-plans/:id/close')
    @RequirePermission(P.perfManage)
    @ApiOperation({
        summary: 'Close an improvement plan',
        description: 'Closes an open plan with an `outcome` (`COMPLETED_SUCCESSFUL`, `COMPLETED_UNSUCCESSFUL` or `CANCELLED`) and an `outcome_note`. A draft plan can only be cancelled. Open items keep their status and no further check-ins are scheduled. Records an audit event and publishes `employees.pip.closed` (notifying the employee when the plan was active). Errors: `409` `pip_closed` or `pip_not_active`.',
    })
    @ApiParam(PLAN_ID)
    close(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: ClosePipDto) {
        return this.plans.closePlan(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Add an improvement plan item',
        description: 'Adds a measurable item at the end of a draft or active plan and returns the updated plan. Records an audit event. Answers `409` `pip_closed` when the plan is closed.',
    })
    @ApiParam(PLAN_ID)
    @Post('improvement-plans/:id/items')
    @RequirePermission(P.perfManage)
    addItem(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: PipItemDto) {
        return this.plans.addItem(ctx, id, dto);
    }

    @Patch('improvement-plans/:id/items/:itemId')
    @RequirePermission(P.perfManage)
    @ApiOperation({
        summary: 'Update an improvement plan item',
        description: 'Edits an item or evaluates it by setting `status` to `MET` or `NOT_MET` (stamps `evaluated_at`; back to `OPEN` clears it), with an optional note. A status change on an active plan counts as a check-in and schedules the next one. Returns the updated plan and records an audit event. Errors: `404` `pip_item_not_found`; `409` `pip_closed`.',
    })
    @ApiParam(PLAN_ID)
    @ApiParam({ name: 'itemId', description: 'ID of the plan item (UUID).' })
    updateItem(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Param('itemId', uuid) itemId: string, @Body() dto: UpdatePipItemDto) {
        return this.plans.updateItem(ctx, id, itemId, dto);
    }

    // ------------------------------------------------------------ feedback requests

    @Get('feedback-requests')
    @RequireAnyPermission(...READ_PERFORMANCE)
    @ApiOperation({
        summary: 'List feedback requests',
        description: [
            'Returns a paginated list of feedback requests, pending first, then by due date. Choose the box with `box`:',
            '',
            '- `inbox` (default): requests asked of you;',
            '- `sent`: requests you sent;',
            '- `all`: both, plus every request about employees in your `employees.performance.read_all` scope.',
            '',
            'Filter by `employee_id` and `status` (comma-separated). Each request includes the employee, requester, recipient, linked review and cycle, `is_recipient`, `is_requester`, `overdue` and `feedback_id` (the answer, readable through the feedback list with its own visibility rules).',
        ].join('\n'),
    })
    requests(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(FeedbackRequestQuerySchema)) query: FeedbackRequestQuery) {
        return this.plans.requests(ctx, query);
    }

    @Post('feedback-requests')
    @RequireAnyPermission(P.perfManage, P.perfReadOwn)
    @ApiOperation({
        summary: 'Request feedback',
        description: [
            'Asks up to 20 active members for feedback about an employee, optionally anonymous, with a message, due date and a linked review or cycle. You can ask about yourself, or about an employee you manage (`employees.performance.manage` scope or reporting line). One request is created per recipient; the employee themselves and recipients who already have a pending request about this employee are skipped.',
            '',
            'Returns `{ created, already_pending }`. Recipients are notified through `employees.feedback_request.created`, and an audit event is recorded.',
            '',
            '**Errors.** `400` `no_recipients`; `404` `employee_not_found`, `membership_not_found`, `review_not_found` or `cycle_not_found`.',
        ].join('\n'),
    })
    createRequests(@CurrentOrg() ctx: OrgContext, @Body() dto: FeedbackRequestDto) {
        return this.plans.createRequests(ctx, dto);
    }

    @Post('feedback-requests/:id/submit')
    @RequireAnyPermission(...READ_PERFORMANCE)
    @ApiOperation({
        summary: 'Answer a feedback request',
        description: 'Answers a pending request asked of you. The answer is stored as `PEER_FEEDBACK` about the employee, anonymous when the request was, and visible to the employee only if they asked for it themselves (otherwise managers only). The request becomes `SUBMITTED`, the requester is notified through `employees.feedback_request.submitted` and an audit event is recorded. Returns `{ request_id, feedback_id }`. Errors: `404` `feedback_request_not_found`; `409` `feedback_request_closed`.',
    })
    @ApiParam(REQUEST_ID)
    submit(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: SubmitFeedbackRequestDto) {
        return this.plans.submitRequest(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Decline a feedback request',
        description: 'Declines a pending request asked of you, with an optional reason. The request becomes `DECLINED`, the requester is notified through `employees.feedback_request.declined` and an audit event is recorded. Returns `{ success: true }`. Errors: `404` `feedback_request_not_found`; `409` `feedback_request_closed`.',
    })
    @ApiParam(REQUEST_ID)
    @Post('feedback-requests/:id/decline')
    @RequireAnyPermission(...READ_PERFORMANCE)
    decline(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: DeclineFeedbackRequestDto) {
        return this.plans.declineRequest(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Cancel a feedback request',
        description: 'Withdraws a pending feedback request. Allowed for the person who sent it, or anyone managing the employee with `employees.performance.manage`. The request becomes `CANCELLED` and an audit event is recorded. Returns `{ success: true }`. Errors: `404` `feedback_request_not_found` or `employee_not_found`; `409` `feedback_request_closed`.',
    })
    @ApiParam(REQUEST_ID)
    @Post('feedback-requests/:id/cancel')
    @RequireAnyPermission(P.perfManage, P.perfReadOwn)
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.plans.cancelRequest(ctx, id);
    }

    // ------------------------------------------------------------ calibration

    @Get('cycles/:id/calibration')
    @RequirePermission(P.perfManage)
    @ApiOperation({
        summary: 'Get cycle calibration',
        description: "Returns the data for a calibration session of a review cycle: every non-cancelled review of employees in your `employees.performance.manage` scope, highest overall rating first, with employee, department, reviewer, calibration history and `can_calibrate`; the rating `distribution` (count per whole rating on the cycle's scale) and the `average` rating. Errors: `404` `cycle_not_found`; `403` `permission_denied`.",
    })
    @ApiParam({ name: 'id', description: 'ID of the review cycle (UUID).' })
    calibration(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.plans.calibration(ctx, id);
    }

    @Post('reviews/:id/calibrate')
    @RequirePermission(P.perfManage)
    @ApiOperation({
        summary: 'Calibrate a review rating',
        description: [
            "Changes the overall rating of a review in a cycle after calibration, with a reason. A calibration record keeps the original and new rating, the reason and who made the change, and the review's `overall_rating` is replaced. Allowed for employees you manage (`employees.performance.manage` scope or reporting line), never on your own review, and only once the manager assessment has started and before the review is acknowledged.",
            '',
            'Records an audit event with the old and new rating and publishes `employees.review.calibrated`. Returns the calibration record.',
            '',
            '**Errors.** `400` `review_not_in_cycle` or `rating_out_of_scale`; `403` `self_calibration`; `409` `review_not_calibratable`; `404` `review_not_found` or `employee_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the performance review (UUID).' })
    calibrate(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: CalibrateReviewDto) {
        return this.plans.calibrate(ctx, id, dto);
    }
}
