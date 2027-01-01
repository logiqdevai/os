import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { TimesheetsService } from './timesheets.service';
import { BulkTimesheetDto, CommentDto, RequiredCommentDto, SubmitTimesheetDto, TimesheetQuery, TimesheetQuerySchema, WeekQuery, WeekQuerySchema } from './dto/timesheet.dto';
import { TIME_ANY_READ } from '../common/time-permissions';
import { ReasonDto } from '../entries/dto/time-entry.dto';

const TIMESHEET_ID = { name: 'id', description: 'ID of the timesheet (UUID).' };

@ApiTags('Time · Timesheets')
@ApiBearerAuth()
@Controller('time')
@UseGuards(JwtGuard, PermissionsGuard)
export class TimesheetsController {
    constructor(private readonly sheets: TimesheetsService) { }

    @Get('timesheets/current')
    @RequireAnyPermission(...TIME_ANY_READ)
    @ApiOperation({
        summary: 'Get a week of time',
        description: [
            'Returns everything needed to show one member\'s week: the member, `period_start` and `period_end`, the `timesheet` with its action history (`null` until the first entry of the week exists), the week\'s `entries`, `expected_minutes` and the entry `rules` that apply (`max_hours_per_day`, `allow_future_entries`, `require_approval`).',
            '',
            'Defaults to your own week containing today. Pass any day in `period_start` for another week (weeks start on the organization\'s `week_start`) and `membership_id` for another member in your read scope (`404` `membership_not_found` otherwise). Money fields are left out unless you hold `time.rates.read`.',
        ].join('\n'),
    })
    week(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(WeekQuerySchema)) query: WeekQuery) {
        return this.sheets.week(ctx, query);
    }

    @Get('timesheets/team')
    @RequireAnyPermission('time.entries.read_team', 'time.entries.read_all')
    @ApiOperation({
        summary: 'Get team timesheet status for a week',
        description: [
            'Shows, for every active internal member in your scope, where their timesheet stands for one week: `status` (`OPEN`, `SUBMITTED`, `APPROVED`, `REJECTED`, `LOCKED`, or `NOT_STARTED` when the member has no timesheet yet), logged and billable minutes, expected minutes and the timesheet itself. Use it to chase missing or unsubmitted time.',
            '',
            'Defaults to the current week and the widest scope you hold (`scope=team` narrows it). Filter by `team_id` and by `status` (one value, including `NOT_STARTED`). `counts` gives the number of members per status.',
        ].join('\n'),
    })
    team(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(WeekQuerySchema)) query: WeekQuery) {
        return this.sheets.team(ctx, query);
    }

    @Get('timesheets')
    @RequireAnyPermission(...TIME_ANY_READ)
    @ApiOperation({
        summary: 'List timesheets',
        description: 'Returns a page of weekly timesheets in your read scope (`mine`, `team` or `all`, capped at your highest `time.entries.read_*` permission), newest week first by default, each with its member, approver and totals. Filter by `status` (comma-separated), member, `team_id` or the week containing `period_start`. Sort with `order_by` = `period_start`, `submitted_at` or `total_minutes`. `billable_amount` is left out unless you hold `time.rates.read`.',
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TimesheetQuerySchema)) query: TimesheetQuery) {
        return this.sheets.findAll(ctx, query);
    }

    @Get('approvals')
    @RequirePermission('time.timesheets.approve')
    @ApiOperation({
        summary: 'List timesheets awaiting approval',
        description: [
            'Returns a page of `SUBMITTED` timesheets you can decide, oldest submission first, each with a `projects` breakdown of minutes and billable minutes per project.',
            '',
            'With an organization-wide approve grant you see all of them; otherwise those where you are the assigned approver or the member is in your team (your active teams and projects you own). Your own timesheets are left out unless self-approval is allowed. Filter by member, or pass `status` to see timesheets in other statuses under the same rules.',
        ].join('\n'),
    })
    approvals(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TimesheetQuerySchema)) query: TimesheetQuery) {
        return this.sheets.approvals(ctx, query);
    }

    @Post('timesheets/submit')
    @RequirePermission('time.timesheets.submit_own')
    @ApiOperation({
        summary: 'Submit my timesheet',
        description: [
            'Submits your timesheet for the week containing `period_start`: its `DRAFT` and `REJECTED` entries become `SUBMITTED` and the timesheet moves to `SUBMITTED`, with your optional `comment`.',
            '',
            '**Approver.** Picked by the organization\'s approver policy (project owner, team lead, manager or a specific member), plus any approver set on the projects in the week; the default approver is the fallback. The approvers are notified through the `time.timesheet.submitted` event.',
            '',
            '**Auto-approval.** When the organization does not require approval, the timesheet is approved at once (and locked if it locks on approval).',
            '',
            'Errors: `400` `nothing_to_submit` for a week without time, `409` `timesheet_closed` when it is already submitted, approved or locked. Records the `time.timesheet.submitted` audit event. Returns the timesheet like the get endpoint.',
        ].join('\n'),
    })
    submit(@CurrentOrg() ctx: OrgContext, @Body() dto: SubmitTimesheetDto) {
        return this.sheets.submit(ctx, dto.period_start, dto.comment);
    }

    @Post('timesheets/bulk')
    @RequirePermission('time.timesheets.approve')
    @ApiOperation({
        summary: 'Approve or reject timesheets in bulk',
        description: 'Applies `approve` or `reject` to up to 200 timesheets, one by one, with the same checks as the single endpoints. Rejecting needs a `comment` (`400` `comment_required`). A timesheet that fails does not stop the others: the response lists `results` (`id`, `ok`, `message`) with `succeeded` and `failed` counts. Records the `time.timesheet.bulk_decided` audit event plus one event per timesheet.',
    })
    bulk(@CurrentOrg() ctx: OrgContext, @Body() dto: BulkTimesheetDto) {
        return this.sheets.bulk(ctx, dto);
    }

    @Get('timesheets/:id')
    @RequireAnyPermission(...TIME_ANY_READ, 'time.timesheets.approve')
    @ApiOperation({
        summary: 'Get a timesheet',
        description: 'Returns a timesheet with its member, approver, totals, entries and the full action history (submitted, approved, rejected, reopened, locked, unlocked, with comments). `can_approve` tells whether you may decide it now. Visible when the member is in your read scope or you are their approver; money fields need `time.rates.read`.',
    })
    @ApiParam(TIMESHEET_ID)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.sheets.findOne(ctx, id);
    }

    @Post('timesheets/:id/approve')
    @RequirePermission('time.timesheets.approve')
    @ApiOperation({
        summary: 'Approve a timesheet',
        description: [
            'Approves a `SUBMITTED` timesheet and all its submitted entries, with an optional `comment`. When the organization locks on approval, the timesheet becomes `LOCKED` and its entries are locked; otherwise it is `APPROVED`. Approved entries become available for invoicing.',
            '',
            'You must be an approver for it: an organization-wide approve grant, the assigned approver, or the member is in your team (`403` `not_approver`). Approving your own needs self-approval (`403` `self_approval_blocked`). Already decided timesheets answer `409` `timesheet_already_decided`. Emits `time.timesheet.approved`.',
        ].join('\n'),
    })
    @ApiParam(TIMESHEET_ID)
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CommentDto) {
        return this.sheets.approve(ctx, id, dto.comment);
    }

    @Post('timesheets/:id/reject')
    @RequirePermission('time.timesheets.approve')
    @ApiOperation({
        summary: 'Reject a timesheet',
        description: 'Sends a `SUBMITTED` timesheet back to its member with a required `comment` (3–1,000 characters). The timesheet and its submitted entries become `REJECTED`, the comment is stored as the rejection reason, and the member can edit and resubmit. Same approver checks as approving. Emits `time.timesheet.rejected`.',
    })
    @ApiParam(TIMESHEET_ID)
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RequiredCommentDto) {
        return this.sheets.reject(ctx, id, dto.comment);
    }

    @Post('timesheets/:id/reopen')
    @RequireAnyPermission('time.timesheets.submit_own', 'time.timesheets.approve')
    @ApiOperation({
        summary: 'Reopen a timesheet',
        description: [
            'Puts a timesheet back to `OPEN` so time can be changed; its submitted and approved (unlocked) entries return to `DRAFT`.',
            '',
            '- The member can withdraw their own `SUBMITTED` timesheet or reopen a `REJECTED` one (`time.timesheets.submit_own`).',
            '- An approver can reopen someone else\'s `SUBMITTED` or `APPROVED` timesheet.',
            '',
            'Locked timesheets must be unlocked instead; other cases answer `409` `timesheet_not_reopenable`. The optional `comment` is kept in the history. Emits `time.timesheet.reopened`.',
        ].join('\n'),
    })
    @ApiParam(TIMESHEET_ID)
    reopen(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CommentDto) {
        return this.sheets.reopen(ctx, id, dto.comment);
    }

    @Post('timesheets/:id/unlock')
    @RequirePermission('time.entries.unlock')
    @ApiOperation({
        summary: 'Unlock a timesheet',
        description: 'Reopens an `APPROVED` or `LOCKED` timesheet with a required `reason`: the timesheet becomes `OPEN` and its approved or locked entries go back to `DRAFT`, except entries already invoiced, which stay as they are. Who unlocked it, when and why are stored. Other statuses answer `409` `timesheet_not_locked`. Emits `time.timesheet.unlocked`.',
    })
    @ApiParam(TIMESHEET_ID)
    unlock(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
        return this.sheets.unlock(ctx, id, dto.reason);
    }
}
