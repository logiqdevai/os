import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { TimeReportSchedulesService } from './time-report-schedules.service';
import { ScheduleInput, ScheduleSchema, UpdateScheduleSchema } from './dto/time-report-schedules.dto';

const SCHEDULE_ID = { name: 'id', description: 'ID of the report schedule (UUID).' };

@ApiTags('Time · Scheduled reports')
@ApiBearerAuth()
@Controller('time')
@UseGuards(JwtGuard, PermissionsGuard)
export class TimeReportSchedulesController {
    constructor(private readonly schedules: TimeReportSchedulesService) { }

    @Get('report-schedules')
    @RequirePermission('time.reports.read', 'time.entries.export')
    @ApiOperation({
        summary: 'List report schedules',
        description: 'Returns the scheduled e-mail reports you created, or every schedule in the organization when you hold `time.entries.read_all`. Active schedules come first, then by name. Each schedule includes its creator, `next_run_at`, `last_run_at`, `last_error` and its 5 most recent exports (status, row count, error).',
    })
    list(@CurrentOrg() ctx: OrgContext) {
        return this.schedules.list(ctx);
    }

    @ApiOperation({
        summary: 'List schedulable reports',
        description: 'Returns the reports a schedule can send, each with a `key` (use it as `report_key`), a `label` and the summary grouping it uses: `hours_by_project`, `hours_by_customer`, `hours_by_employee` and `hours_by_activity`. Every run also attaches the entries CSV to the export history.',
    })
    @Get('report-schedules/reports')
    @RequirePermission('time.reports.read', 'time.entries.export')
    reports() {
        return this.schedules.reportKeys();
    }

    @Post('report-schedules')
    @RequirePermission('time.reports.read', 'time.entries.export')
    @ApiOperation({
        summary: 'Create a report schedule',
        description: [
            'Schedules a time report to be e-mailed `DAILY`, `WEEKLY` (on `day_of_week`, 1 = Monday … 7 = Sunday) or `MONTHLY` (on `day_of_month`, 1–28) at `time_of_day` in `timezone` (IANA name, default `UTC`).',
            '',
            '**What each run reports.** A daily run covers yesterday, a weekly run the previous Monday–Sunday, a monthly run the previous calendar month, all in the schedule\'s time zone.',
            '',
            '**Runs as you.** Each run uses your permissions and scope at send time, never more than you could export by hand. If you lose `time.entries.export` or `time.reports.read`, runs fail and `last_error` says why. Organization-wide reports (`filters.scope: "all"`) need `time.entries.read_all`.',
            '',
            '**Recipients.** Members in `recipient_membership_ids` get an in-app notification and an e-mail; addresses in `recipient_emails` get the e-mail only. At least one recipient is required. E-mails go out through the organization\'s e-mail provider and need you to be allowed to send messages.',
            '',
            'Errors: `400` `day_of_week_required`, `day_of_month_required`, `invalid_timezone`, `recipients_required`; `404` `membership_not_found`; `403` `permission_denied`. Records the `time.report_schedule.created` audit event.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(ScheduleSchema)) dto: ScheduleInput) {
        return this.schedules.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a report schedule',
        description: 'Changes any field of a schedule; fields you leave out keep their value, and the result is validated like a new schedule. The next send time is recalculated. Setting `is_active: false` pauses the schedule and clears `last_error`. You can change your own schedules, or any with `time.entries.read_all`; others answer `404` `schedule_not_found`. Records the `time.report_schedule.updated` audit event.',
    })
    @ApiParam(SCHEDULE_ID)
    @Patch('report-schedules/:id')
    @RequirePermission('time.reports.read', 'time.entries.export')
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(UpdateScheduleSchema)) dto: z.infer<typeof UpdateScheduleSchema>) {
        return this.schedules.update(ctx, id, dto as Partial<ScheduleInput>);
    }

    @ApiOperation({
        summary: 'Delete a report schedule',
        description: 'Deletes a schedule permanently; no further reports are sent. Exports it already produced stay in the export history. Only your own schedules, or any with `time.entries.read_all`. Records the `time.report_schedule.deleted` audit event.',
    })
    @ApiParam(SCHEDULE_ID)
    @Delete('report-schedules/:id')
    @RequirePermission('time.reports.read', 'time.entries.export')
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.schedules.remove(ctx, id);
    }

    @Post('report-schedules/:id/run')
    @RequirePermission('time.reports.read', 'time.entries.export')
    @ApiOperation({
        summary: 'Send a scheduled report now',
        description: [
            'Runs a schedule immediately, for the same period a regular run would cover, without moving its next send time. The report runs with your permissions and is e-mailed to all of the schedule\'s recipients, so it sends time data outside the app.',
            '',
            'The CSV is stored and logged in the export history. The response has `export_id`, `row_count`, `emailed` (e-mails accepted) and `error` (a summary of failed recipients, or `null`). Records the `time.report_schedule.run` audit event.',
        ].join('\n'),
    })
    @ApiParam(SCHEDULE_ID)
    run(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.schedules.runNow(ctx, id);
    }

    @Get('exports/:id/download')
    @RequirePermission('time.entries.export')
    @ApiProduces('text/csv')
    @ApiOperation({
        summary: 'Download a stored time export',
        description: 'Streams the CSV file stored for an export made by a report schedule, as `time-report_<date>.csv`. Manual exports are downloaded when they are made and have no stored file (`404` `export_file_missing`). You can download your own exports, or any with `time.entries.read_all`. Records the `time.export.downloaded` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the export (UUID), from the export history or a schedule run.' })
    async download(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
        const { stream, filename } = await this.schedules.download(ctx, id);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        stream.pipe(res);
    }
}
