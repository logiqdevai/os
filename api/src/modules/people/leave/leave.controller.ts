import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { P } from '../common/people.utils';
import { LeaveService } from './leave.service';
import { LeaveConfigService } from './leave-config.service';
import {
    AdjustBalanceDto, AssignPolicyDto, BranchHolidayDto, CancelLeaveDto, DecideLeaveDto, HolidayDto, HolidayQuerySchema, LeaveBalanceQuery, LeaveBalanceQuerySchema, LeaveCalendarQuery,
    LeaveCalendarQuerySchema, LeavePolicyDto, LeaveRequestDto, LeaveRequestQuery, LeaveRequestQuerySchema, LeaveTypeDto, UpdateHolidayDto, UpdateLeavePolicyDto, UpdateLeaveTypeDto,
} from './dto/leave.dto';

const uuid = new ParseUUIDPipe();
const REQ_ID = { name: 'id', description: 'ID of the leave request (UUID).' };
const TYPE_ID = { name: 'id', description: 'ID of the leave type (UUID).' };
const POLICY_ID = { name: 'id', description: 'ID of the leave policy (UUID).' };
const LEAVE_READ = [P.leaveReadOwn, P.leaveReadAll, P.leaveApprove, P.leaveRequestOwn, P.leavePolicies, P.leaveBalances];

@ApiTags('People · Leave')
@ApiBearerAuth()
@Controller('people')
@UseGuards(JwtGuard, PermissionsGuard)
export class LeaveController {
    constructor(private readonly leave: LeaveService, private readonly config: LeaveConfigService) { }

    // ------------------------------------------------------------ requests

    @Get('leave-requests')
    @RequireAnyPermission(P.leaveReadOwn, P.leaveReadAll, P.leaveApprove)
    @ApiOperation({
        summary: 'List leave requests',
        description: [
            'Returns a paginated list of leave requests, ordered by start date (newest first; `order_direction=asc` reverses it).',
            '',
            '**Visibility.** You see requests of employees in your `employees.leave.read_all` scope, your own requests when you hold `employees.leave.read_own`, and any request where you are the current approver.',
            '',
            '**Approval queue.** With `to_approve=true` the list holds only pending requests waiting for you: those where you are the current approver, plus, when you hold `employees.leave.approve` with a `read_all` scope, unassigned pending requests (for example the HR step) of employees in that scope. Your own requests never appear in the queue.',
            '',
            "**Filters.** `status` (comma-separated), `employee_id`, `leave_type_id`, `mine=true` (only your own), and `from`/`to` for requests overlapping that date range. `search` matches the employee's name, number and email.",
            '',
            'Each request includes the leave type, employee (`name`, `is_me`), covering employee, approval steps, `policy_warnings`, `conflicts` and `can_decide`.',
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LeaveRequestQuerySchema)) query: LeaveRequestQuery) {
        return this.leave.list(ctx, query);
    }

    @Post('leave-requests/preview')
    @RequireAnyPermission(P.leaveRequestOwn, P.leaveBalances)
    @ApiOperation({
        summary: 'Preview a leave request',
        description: [
            'Calculates what a leave request would mean without saving anything. Send the same body you would send to create the request.',
            '',
            'The response contains:',
            '',
            '- `days`: each working day counted, with `day_part`, `days` (1 or 0.5) and `hours`; days without scheduled hours and holidays are skipped (half-day holidays count half);',
            '- `holidays` in the range, `total_days` and `total_hours`;',
            '- `balance`: for leave types that deduct a balance, the `available` days, the balance `after` the request and the balance period;',
            '- `conflicts`: colleagues in the same department (or with the same manager) who are off on overlapping days;',
            '- `overlaps`: your own pending or approved leave on the same days;',
            '- `warnings`: policy warnings (`leave_notice_too_short`, `leave_too_long`, `leave_insufficient_balance`, `leave_team_threshold` when more of the team than the HR conflict threshold would be off on one day, `leave_overlap`).',
            '',
            '**Errors.** `400` `invalid_range`, `leave_half_day_not_allowed`, `leave_no_working_days` or `leave_type_not_applicable`; `403` `forbidden`; `404` `leave_type_not_found` or `employee_not_found`.',
        ].join('\n'),
    })
    preview(@CurrentOrg() ctx: OrgContext, @Body() dto: LeaveRequestDto) {
        return this.leave.preview(ctx, dto);
    }

    @ApiOperation({
        summary: 'Get a leave request',
        description: 'Returns one leave request with its leave type, employee, covering employee, approval steps, the individual `days` and the balance transactions it created, plus `can_decide`. You can read it when the employee is in your `employees.leave.read_all` scope, when it is your own (with `employees.leave.read_own`) or when you are its current approver; otherwise the API answers `404` `leave_request_not_found`.',
    })
    @ApiParam(REQ_ID)
    @Get('leave-requests/:id')
    @RequireAnyPermission(P.leaveReadOwn, P.leaveReadAll, P.leaveApprove)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.leave.findOne(ctx, id);
    }

    @Post('leave-requests')
    @RequireAnyPermission(P.leaveRequestOwn, P.leaveBalances)
    @ApiOperation({
        summary: 'Create a leave request',
        description: [
            "Requests leave for yourself, or for an employee in your `employees.leave.manage_balances` scope when you pass `employee_id`. Working days are calculated from the employee's work schedule and holidays, as in the preview.",
            '',
            '**What happens.**',
            '',
            '- With `submit: false` the request is saved as `DRAFT` and nothing else happens.',
            '- When the leave type needs no approval, the request is `APPROVED` at once: the days are booked as used on the balance and an availability entry is created (and the current availability changes when the leave covers today).',
            '- Otherwise it is `PENDING`: the days are held as pending on the balance and the first approver is set by the approval strategy in HR settings (the direct manager for `DIRECT_MANAGER` and `MANAGER_THEN_HR`; open to HR approvers for `HR`).',
            '',
            'Short notice, too many consecutive days, insufficient balance and too much of the team off (the HR setting `leave_conflict_threshold_percent`, warning `leave_team_threshold`) never block the request: they are stored in `policy_warnings` and shown to approvers. Colleagues off on the same days are stored in `conflicts`; `has_conflicts` is set when the team threshold is exceeded, or, without a threshold, when any colleague overlaps. Records an audit event; a submitted request also publishes `employees.leave.requested` (or `employees.leave.approved` when auto-approved).',
            '',
            '**Errors.** `409` `leave_overlap` (with `overlaps`) when you already have pending or approved leave on one of the days; `400` `leave_attachment_required`, `invalid_range`, `leave_half_day_not_allowed`, `leave_no_working_days` or `leave_type_not_applicable`; `403` `forbidden`; `404` `leave_type_not_found` or `employee_not_found`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: LeaveRequestDto) {
        return this.leave.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Submit a draft leave request',
        description: [
            'Submits a `DRAFT` leave request for approval. The request keeps its `id`; its days are recalculated and all creation rules apply (approval routing, balance, policy warnings, overlap check). Everything happens in one transaction: when submitting fails, the draft stays as it was.',
            '',
            "You can submit your own drafts, or anyone's with `employees.leave.manage_balances`. Answers `409` `leave_not_draft` when the request is not a draft and `404` `leave_request_not_found` when you cannot reach it.",
        ].join('\n'),
    })
    @ApiParam(REQ_ID)
    @Post('leave-requests/:id/submit')
    @RequireAnyPermission(P.leaveRequestOwn, P.leaveBalances)
    submit(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.leave.submit(ctx, id);
    }

    @ApiOperation({
        summary: 'Approve a leave request',
        description: [
            "Approves a pending leave request. You can decide when you are the current approver, a manager in the employee's reporting line, or the employee is in your `employees.leave.read_all` scope. You can never decide your own request.",
            '',
            '- With the `MANAGER_THEN_HR` strategy, a first-step approval by someone without HR scope over the employee only completes the manager step: the request stays `PENDING`, waits for an HR approver and `employees.leave.step_approved` is published.',
            '- Otherwise the request becomes `APPROVED`: pending days move to used days on the balance (with a usage transaction), an availability entry is created for the leave period and `employees.leave.approved` is published.',
            '',
            'Your optional `note` is stored on the approval step. Records an audit event. Errors: `403` `self_approval`; `404` `leave_request_not_found`; `409` `leave_already_decided`.',
        ].join('\n'),
    })
    @ApiParam(REQ_ID)
    @Post('leave-requests/:id/approve')
    @RequirePermission(P.leaveApprove)
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: DecideLeaveDto) {
        return this.leave.approve(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Reject a leave request',
        description: 'Rejects a pending leave request at its current step. The request becomes `REJECTED`, the days held as pending on the balance are released and your optional `note` is stored as the decision note. Same rules on who may decide as approving. Records an audit event and publishes `employees.leave.rejected`. Errors: `403` `self_approval`; `404` `leave_request_not_found`; `409` `leave_already_decided`.',
    })
    @ApiParam(REQ_ID)
    @Post('leave-requests/:id/reject')
    @RequirePermission(P.leaveApprove)
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: DecideLeaveDto) {
        return this.leave.reject(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Cancel a leave request',
        description: [
            'Cancels a draft, pending or approved leave request. You can cancel your own requests, and with `employees.leave.manage_balances` the requests of employees in that scope.',
            '',
            '- Your own draft or pending request becomes `WITHDRAWN`; everything else becomes `CANCELLED`.',
            "- Pending days are released; for approved leave the used days are given back with a `REVERSAL` balance transaction, the availability entries of the leave are removed and the employee's current availability is refreshed.",
            '',
            'Records an audit event and publishes `employees.leave.cancelled`.',
            '',
            '**Errors.** `409` `leave_started` when you cancel your own approved leave that has already started (only HR can); `409` `leave_not_cancellable` when the request is already rejected, cancelled or withdrawn; `404` `leave_request_not_found`.',
        ].join('\n'),
    })
    @ApiParam(REQ_ID)
    @Post('leave-requests/:id/cancel')
    @RequireAnyPermission(P.leaveRequestOwn, P.leaveBalances)
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: CancelLeaveDto) {
        return this.leave.cancel(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Get the leave calendar',
        description: [
            'Returns the data for a team leave calendar between `from` and `to` (inclusive, at most about three months).',
            '',
            '- `employees`: non-archived, non-terminated employees you can see (your `employees.leave.read_all` scope, or only yourself with `read_own`), optionally narrowed by `team_id` (department or team membership) and `branch_id` (primary branch);',
            '- `days`: one entry per employee per leave day of pending or approved requests, with `day_part`, `status`, `request_id` and the leave type;',
            '- `holidays`: company and branch holidays in the range (branch holidays only when `branch_id` is given);',
            '- `availability`: manually set availability entries that overlap the range.',
            '',
            'Answers `400` `invalid_range` when `to` is before `from` or the range is longer than 92 days.',
        ].join('\n'),
    })
    @Get('leave-calendar')
    @RequireAnyPermission(P.leaveReadOwn, P.leaveReadAll)
    calendar(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LeaveCalendarQuerySchema)) query: LeaveCalendarQuery) {
        return this.leave.calendar(ctx, query);
    }

    // ------------------------------------------------------------ balances

    @ApiOperation({
        summary: 'List leave balances',
        description: [
            'Returns a paginated list of employees, ordered by employee number, each with one balance per leave type that deducts a balance and applies to their employment type.',
            '',
            "Balances are for the leave period containing `year` (mid-year of that year) or today, and are created on first read from the employee's policy: an assigned policy first, otherwise the default policy (a branch-specific default before the organization-wide one). Monthly accrual is brought up to date on each read. Each balance has entitled, accrued, carried-over, adjusted, used and pending days, `available_days`, the period and the policy.",
            '',
            '**Scope.** Employees in your `employees.leave.read_all` scope; with only `employees.leave.read_own` just yourself. Filter by `employee_id` or `department_team_id`; `search` matches name and employee number.',
        ].join('\n'),
    })
    @Get('leave-balances')
    @RequireAnyPermission(P.leaveReadOwn, P.leaveReadAll)
    balances(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LeaveBalanceQuerySchema)) query: LeaveBalanceQuery) {
        return this.leave.balances(ctx, query);
    }

    @ApiOperation({
        summary: 'List leave balance transactions',
        description: 'Returns the ledger of one leave balance, newest first: accruals, usage from approved leave, reversals from cancelled leave and manual adjustments, each with days (positive or negative), effective date, reason and the request it belongs to. The balance must belong to an employee you can see; otherwise the API answers `404` `leave_balance_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the leave balance (UUID).' })
    @Get('leave-balances/:id/transactions')
    @RequireAnyPermission(P.leaveReadOwn, P.leaveReadAll)
    transactions(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.leave.transactions(ctx, id);
    }

    @ApiOperation({
        summary: 'Adjust a leave balance',
        description: 'Adds or removes days on a leave balance of an employee in your `employees.leave.manage_balances` scope, for example to correct a carry-over. Writes an `ADJUSTMENT` transaction with your reason and returns the balance with `available_days`. Records an audit event and publishes `employees.leave_balance.adjusted`. Errors: `400` `invalid_days` when `days` is 0; `404` `leave_balance_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the leave balance (UUID).' })
    @Post('leave-balances/:id/adjust')
    @RequirePermission(P.leaveBalances)
    adjust(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: AdjustBalanceDto) {
        return this.leave.adjust(ctx, id, dto);
    }

    // ------------------------------------------------------------ configuration

    @ApiOperation({
        summary: 'List leave types',
        description: "Returns the organization's leave types ordered by `sort_order` and name, each with its active policies. The first time Leave is used in an organization, default types (Vacation, Sick leave, Personal day, Unpaid leave) and their standard policies are created. Archived types are left out unless `archived=true`.",
    })
    @ApiQuery({ name: 'archived', required: false, description: '`true` also returns archived leave types.', schema: { type: 'string', enum: ['true', 'false'] } })
    @Get('leave-types')
    @RequireAnyPermission(...LEAVE_READ)
    types(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.config.listTypes(ctx, archived === 'true');
    }

    @ApiOperation({
        summary: 'Create a leave type',
        description: 'Creates a leave type such as Vacation or Parental leave, with its rules: paid or not, whether it needs approval or an attachment, half days, balance deduction, minimum notice and maximum consecutive days, and the employment types it applies to. Records an audit event and publishes `employees.leave_type.created`. Answers `409` `conflict` when the `code` is already used.',
    })
    @Post('leave-types')
    @RequirePermission(P.leavePolicies)
    createType(@CurrentOrg() ctx: OrgContext, @Body() dto: LeaveTypeDto) {
        return this.config.createType(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a leave type',
        description: 'Updates a leave type; omitted fields stay unchanged. New rules apply to requests created from now on; existing requests keep their calculated days. Records an audit event. Answers `404` `leave_type_not_found` and `409` `conflict` when the new `code` is already used.',
    })
    @ApiParam(TYPE_ID)
    @Patch('leave-types/:id')
    @RequirePermission(P.leavePolicies)
    updateType(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateLeaveTypeDto) {
        return this.config.updateType(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Archive a leave type',
        description: 'Archives a leave type: it can no longer be requested and is left out of lists and balances, but existing requests keep it. Restore it at any time. Records an audit event.',
    })
    @ApiParam(TYPE_ID)
    @Post('leave-types/:id/archive')
    @RequirePermission(P.leavePolicies)
    archiveType(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.archiveType(ctx, id, true);
    }

    @ApiOperation({
        summary: 'Restore a leave type',
        description: 'Brings an archived leave type back so it can be requested again. Records an audit event. Answers `404` `leave_type_not_found`.',
    })
    @ApiParam(TYPE_ID)
    @Post('leave-types/:id/restore')
    @RequirePermission(P.leavePolicies)
    restoreType(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.archiveType(ctx, id, false);
    }

    @ApiOperation({
        summary: 'List leave policies',
        description: 'Returns the leave policies (entitlement rules per leave type, optionally per branch), ordered by leave type and name, each with its leave type, branch and the number of explicit employee assignments (`_count.assignments`). Default types and policies are created on first use. Archived policies are left out unless `archived=true`.',
    })
    @ApiQuery({ name: 'archived', required: false, description: '`true` also returns archived policies.', schema: { type: 'string', enum: ['true', 'false'] } })
    @Get('leave-policies')
    @RequireAnyPermission(P.leavePolicies, P.leaveBalances, P.leaveReadAll)
    policies(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.config.listPolicies(ctx, archived === 'true');
    }

    @ApiOperation({
        summary: 'Create a leave policy',
        description: [
            'Creates an entitlement policy for a leave type: annual days, accrual method, first-year proration, seniority bonus, cap, carry-over, negative balance allowance, the start of the leave year and the employment types it applies to.',
            '',
            'Employees get a policy by explicit assignment, otherwise from the default policy of the leave type (a branch-specific default wins over the organization-wide one). Setting `is_default: true` removes the default flag from the other policies of the same leave type and branch. Records an audit event. Errors: `404` `leave_type_not_found` or `branch_not_found`.',
        ].join('\n'),
    })
    @Post('leave-policies')
    @RequirePermission(P.leavePolicies)
    createPolicy(@CurrentOrg() ctx: OrgContext, @Body() dto: LeavePolicyDto) {
        return this.config.createPolicy(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a leave policy',
        description: 'Updates a leave policy; omitted fields stay unchanged. Setting `is_default: true` removes the flag from the other policies of the same leave type and branch. Changes affect balance periods created afterwards and monthly accruals; existing entitlements are not recalculated. Records an audit event. Errors: `404` `leave_policy_not_found` or `branch_not_found`.',
    })
    @ApiParam(POLICY_ID)
    @Patch('leave-policies/:id')
    @RequirePermission(P.leavePolicies)
    updatePolicy(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateLeavePolicyDto) {
        return this.config.updatePolicy(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Archive a leave policy',
        description: 'Archives a leave policy and clears its default flag, so it no longer applies to new balance periods. Restoring it does not make it the default again. Records an audit event.',
    })
    @ApiParam(POLICY_ID)
    @Post('leave-policies/:id/archive')
    @RequirePermission(P.leavePolicies)
    archivePolicy(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.archivePolicy(ctx, id);
    }

    @ApiOperation({
        summary: 'Restore a leave policy',
        description: 'Brings an archived leave policy back. It stays non-default; update it with `is_default: true` to make it the default again. Records an audit event. Answers `404` `leave_policy_not_found`.',
    })
    @ApiParam(POLICY_ID)
    @Post('leave-policies/:id/restore')
    @RequirePermission(P.leavePolicies)
    restorePolicy(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.restorePolicy(ctx, id);
    }

    @ApiOperation({
        summary: 'Assign a leave policy',
        description: 'Assigns a leave policy to one employee from `effective_from`, overriding the default policy for that leave type. Assigning the same policy with the same date again reopens that assignment. Records an audit event. Errors: `404` `leave_policy_not_found` or `employee_not_found`.',
    })
    @ApiParam(POLICY_ID)
    @Post('leave-policies/:id/assign')
    @RequirePermission(P.leavePolicies)
    assignPolicy(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: AssignPolicyDto) {
        return this.config.assignPolicy(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'List company holidays',
        description: "Returns the organization's company holidays ordered by date. With `year`, only holidays in that year plus all recurring ones (which repeat every year on the same day). Holidays limited to branches list them in `applies_to_branch_ids`. Holidays remove working days from leave requests and capacity.",
    })
    @Get('holidays')
    @RequireAnyPermission(...LEAVE_READ, P.attReadOwn, P.attReadAll, P.capacity)
    holidays(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(HolidayQuerySchema)) query: { year?: number }) {
        return this.config.listHolidays(ctx, query.year);
    }

    @ApiOperation({
        summary: 'Create a company holiday',
        description: 'Creates a company holiday, for all branches or only those in `applies_to_branch_ids`. Half-day holidays count as half a working day in leave calculations; recurring holidays repeat every year. Records an audit event and publishes `employees.holiday.created`. Answers `409` `conflict` when the holiday already exists.',
    })
    @Post('holidays')
    @RequirePermission(P.leavePolicies)
    createHoliday(@CurrentOrg() ctx: OrgContext, @Body() dto: HolidayDto) {
        return this.config.createHoliday(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a company holiday',
        description: 'Updates a company holiday; omitted fields stay unchanged. Existing leave requests are not recalculated. Records an audit event and publishes `employees.holiday.updated`. Errors: `404` `holiday_not_found` or `branch_not_found`; `409` `conflict`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the company holiday (UUID).' })
    @Patch('holidays/:id')
    @RequirePermission(P.leavePolicies)
    updateHoliday(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: UpdateHolidayDto) {
        return this.config.updateHoliday(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'List leave policy assignments',
        description: 'Returns the explicit assignments of a leave policy, newest `effective_from` first, each with the employee (`id`, `employee_number`, `name`) and the effective dates. Employees covered only through the default policy are not listed. Answers `404` `leave_policy_not_found`.',
    })
    @ApiParam(POLICY_ID)
    @Get('leave-policies/:id/assignments')
    @RequireAnyPermission(P.leavePolicies, P.leaveBalances)
    policyAssignments(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.policyAssignments(ctx, id);
    }

    @Get('branch-holidays')
    @RequireAnyPermission(...LEAVE_READ, P.attReadOwn, P.attReadAll, P.capacity)
    @ApiOperation({
        summary: 'List branch holidays',
        description: 'Returns holidays that apply to a single branch, ordered by date, each with its branch. Filter by `branch_id`; with `year`, only holidays in that year plus recurring ones. Branch holidays reduce working days only for employees whose primary branch it is.',
    })
    branchHolidays(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(HolidayQuerySchema)) query: { year?: number; branch_id?: string }) {
        return this.config.listBranchHolidays(ctx, query.year, query.branch_id);
    }

    @ApiOperation({
        summary: 'Create a branch holiday',
        description: 'Creates a holiday for one branch, optionally recurring every year. Records an audit event and publishes `employees.holiday.created`. Errors: `404` `branch_not_found`; `409` `conflict` when the branch already has this holiday.',
    })
    @Post('branch-holidays')
    @RequirePermission(P.leavePolicies)
    createBranchHoliday(@CurrentOrg() ctx: OrgContext, @Body() dto: BranchHolidayDto) {
        return this.config.createBranchHoliday(ctx, dto);
    }

    @ApiOperation({
        summary: 'Delete a branch holiday',
        description: 'Permanently deletes a branch holiday (it does not go to the trash) and records an audit event. Returns `{ success: true }`. Answers `404` `holiday_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the branch holiday (UUID).' })
    @Delete('branch-holidays/:id')
    @RequirePermission(P.leavePolicies)
    removeBranchHoliday(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.removeBranchHoliday(ctx, id);
    }

    @ApiOperation({
        summary: 'Delete a company holiday',
        description: 'Permanently deletes a company holiday (it does not go to the trash) and records an audit event. Returns `{ success: true }`. Answers `404` `holiday_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the company holiday (UUID).' })
    @Delete('holidays/:id')
    @RequirePermission(P.leavePolicies)
    removeHoliday(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.config.removeHoliday(ctx, id);
    }
}
