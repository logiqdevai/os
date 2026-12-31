import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { TimeEntriesService } from './time-entries.service';
import { CreateTimeEntryDto, OptionalReasonDto, ReasonDto, UpdateTimeEntryDto, WeekGridDto } from './dto/time-entry.dto';
import { TimeEntryQuery, TimeEntryQuerySchema } from './dto/time-entry-query.schema';
import { TIME_ANY_READ } from '../common/time-permissions';

const ENTRY_ID = { name: 'id', description: 'ID of the time entry (UUID).' };

/** /time/entries — scope (own / team / all) is enforced in the service, never by the route alone. */
@ApiTags('Time · Entries')
@ApiBearerAuth()
@Controller('time/entries')
@UseGuards(JwtGuard, PermissionsGuard)
export class TimeEntriesController {
    constructor(private readonly entries: TimeEntriesService) { }

    @Get()
    @RequireAnyPermission(...TIME_ANY_READ)
    @ApiOperation({
        summary: 'List time entries',
        description: [
            'Returns a page of time entries, newest date first by default, together with the `scope` that was applied and `totals` (`duration_minutes` and `billable_minutes` summed over every matching entry, not only the current page).',
            '',
            '**Scope.** `scope` asks for `mine`, `team` or `all`, and is capped at the widest read permission you hold: `time.entries.read_own` (your entries), `time.entries.read_team` (members of your active teams and of projects you own) or `time.entries.read_all` (the whole organization, or the branches, teams or projects your grant is limited to). Without `scope` you get the widest scope you hold.',
            '',
            '**Filters.** Combine `from` / `to` (inclusive, `YYYY-MM-DD`), member, project, task, ticket, activity type, timesheet, `status` (comma-separated), `source`, `billable`, `invoiced` and `no_project`. `search` matches the description. Sort with `order_by` = `date`, `duration_minutes` or `created_at`.',
            '',
            'Money fields (`billing_rate_amount`, `billable_amount`, `cost_rate_amount`, `cost_amount` and the rate ids) are left out unless you hold `time.rates.read`. Deleted entries are never listed.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TimeEntryQuerySchema)) query: TimeEntryQuery) {
        return this.entries.findAll(ctx, query);
    }

    @Put('bulk')
    @RequireAnyPermission('time.entries.update_own', 'time.entries.update_team')
    @ApiOperation({
        summary: 'Save a week grid',
        description: [
            'Saves a whole week of time in one call, the way a weekly timesheet grid works. Each row is a combination of project, task, activity type and billability; each `days` cell holds the minutes for one day. A cell maps to exactly one manual time entry.',
            '',
            '- A cell with minutes and no entry creates one (source `MANUAL`).',
            '- A cell whose minutes changed updates the existing entry; `0` deletes it (moved to the Time trash).',
            '- Cells whose total already matches are counted as `unchanged`.',
            '- Cells holding several entries (from a timer or an import) are read-only and reported in `skipped` with reason `multiple_entries`; days outside the week are skipped with `outside_period`.',
            '',
            '`period_start` can be any day of the week; the week is derived from the organization\'s `week_start` setting. Every cell goes through the same validation as a single entry; a failing cell is reported in `errors` and does not stop the others. The response counts `created`, `updated`, `deleted` and `unchanged` and echoes the week\'s `period_start` and `period_end`.',
            '',
            'To fill another member\'s week pass `membership_id`; you need `time.entries.update_team` and `time.entries.create_team` for that member.',
        ].join('\n'),
    })
    saveWeek(@CurrentOrg() ctx: OrgContext, @Body() dto: WeekGridDto) {
        return this.entries.saveWeek(ctx, dto);
    }

    @Get(':id')
    @RequireAnyPermission(...TIME_ANY_READ)
    @ApiOperation({
        summary: 'Get a time entry',
        description: [
            'Returns one time entry with its member, project, task, ticket, activity type and timesheet, plus who approved or rejected it, its adjustments and the invoice that billed it.',
            '',
            'You only see entries inside your read scope; others answer `404` `time_entry_not_found`. Money fields are left out unless you hold `time.rates.read`.',
        ].join('\n'),
    })
    @ApiParam(ENTRY_ID)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.entries.findOne(ctx, id);
    }

    @Post()
    @RequireAnyPermission('time.entries.create_own', 'time.entries.create_team')
    @ApiOperation({
        summary: 'Create a time entry',
        description: [
            'Logs time as a `DRAFT` entry on the timesheet of its week (the timesheet is created when needed). Send either `start_at` and `end_at` (the duration is computed) or `duration_minutes`. The duration is rounded with the organization\'s rounding rule and must end up between 1 minute and 24 hours.',
            '',
            '**For someone else.** Pass `membership_id` to log time for another member; that needs `time.entries.create_team` and the member must be in your team scope. API keys of service accounts cannot own time and get `400` `membership_required` unless they log for a member.',
            '',
            '**Defaults.** A task or ticket sets the project. When `is_billable` is omitted the default comes from the activity type, then the project, then the organization; internal time with neither project nor ticket is non-billable. Billing and cost rates valid on the entry date are snapshotted on the entry.',
            '',
            '**Rules enforced** (from the time settings): future dates (`400` `future_date`), locked periods (`409` `period_locked`), the edit window (`409` `edit_window_closed`), required project / task / activity / description, the minimum entry length, the daily maximum (`400` `max_hours_per_day`), overlaps (`409` `entry_overlap`), a reason when overriding the billable default (`400` `billable_override_reason_required`), projects with time tracking disabled or limited to members (`403` `not_project_member`), and a closed timesheet (`409` `timesheet_closed`).',
            '',
            'Records the `time.entry.created` audit event and emits the `time.entry.created` event.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTimeEntryDto) {
        return this.entries.create(ctx, dto);
    }

    @Patch(':id')
    @RequireAnyPermission('time.entries.update_own', 'time.entries.update_team')
    @ApiOperation({
        summary: 'Update a time entry',
        description: [
            'Changes a `DRAFT` or `REJECTED` entry. Only the fields you send change; the entry is validated again with the same rules as on create, its rates are snapshotted again, and it goes back to `DRAFT` (a rejection reason is cleared). Sending only `duration_minutes` clears `start_at` and `end_at`.',
            '',
            'Editing someone else\'s entry needs `time.entries.update_team` for that member. An entry cannot move to another member (`400` `membership_immutable`). Submitted or approved entries answer `409` `entry_not_editable`, locked ones `409` `entry_locked` and invoiced ones `409` `entry_invoiced`. Moving an entry to another week requires that week\'s timesheet to be open; totals of both timesheets are recomputed.',
            '',
            'Records the `time.entry.updated` audit event and emits the `time.entry.updated` event.',
        ].join('\n'),
    })
    @ApiParam(ENTRY_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTimeEntryDto) {
        return this.entries.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequireAnyPermission('time.entries.delete_own', 'time.entries.update_team')
    @ApiOperation({
        summary: 'Delete a time entry',
        description: [
            'Moves a `DRAFT` or `REJECTED` entry to the Time trash, from where it can be restored until the trash is emptied. Its timesheet totals are recomputed.',
            '',
            'Deleting your own entry needs `time.entries.delete_own`; deleting a team member\'s entry needs `time.entries.update_team` for that member, otherwise `403` `permission_denied`. Submitted, approved, locked or invoiced entries answer `409` (`entry_not_editable`, `entry_locked`, `entry_invoiced`).',
        ].join('\n'),
    })
    @ApiParam(ENTRY_ID)
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.entries.remove(ctx, id);
    }

    @Post(':id/approve')
    @RequirePermission('time.entries.approve')
    @ApiOperation({
        summary: 'Approve a time entry',
        description: [
            'Approves a single `DRAFT` or `SUBMITTED` entry outside the weekly timesheet flow, for example a late correction. When the organization locks on approval, the entry is also locked.',
            '',
            'You cannot approve your own time unless self-approval is allowed (`403` `self_approval_blocked`). Entries already approved, rejected, locked or invoiced answer `409` `entry_already_decided`. The optional `reason` is stored in the audit trail. Emits `time.entry.approved`.',
        ].join('\n'),
    })
    @ApiParam(ENTRY_ID)
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: OptionalReasonDto) {
        return this.entries.decide(ctx, id, true, dto.reason);
    }

    @Post(':id/reject')
    @RequirePermission('time.entries.approve')
    @ApiOperation({
        summary: 'Reject a time entry',
        description: [
            'Rejects a single `DRAFT` or `SUBMITTED` entry with a `reason` (3 to 1,000 characters), which is stored on the entry as `rejection_reason`. The owner can then edit and resubmit it.',
            '',
            'Self-rejection follows the same self-approval rule (`403` `self_approval_blocked`); already decided entries answer `409` `entry_already_decided`. Emits `time.entry.rejected`.',
        ].join('\n'),
    })
    @ApiParam(ENTRY_ID)
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
        return this.entries.decide(ctx, id, false, dto.reason);
    }

    @Post(':id/unlock')
    @RequirePermission('time.entries.unlock')
    @ApiOperation({
        summary: 'Unlock a time entry',
        description: [
            'Unlocks an approved or locked entry so it can be corrected: the entry returns to `DRAFT`, its approval is cleared, and the `reason` is stored with who unlocked it and when. If its timesheet is not open, the timesheet is reopened too and an `UNLOCKED` action is added to its history.',
            '',
            'Invoiced entries cannot be unlocked (`409` `entry_invoiced`; correct them with an adjustment in Billing). Entries that are not locked or approved answer `409` `entry_not_locked`. Emits `time.entry.unlocked`.',
        ].join('\n'),
    })
    @ApiParam(ENTRY_ID)
    unlock(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
        return this.entries.unlock(ctx, id, dto.reason);
    }
}
