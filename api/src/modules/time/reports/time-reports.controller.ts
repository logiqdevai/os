import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { TimeReportsService } from './time-reports.service';
import { TimeReportQuery, TimeReportQuerySchema, UnbilledQuery, UnbilledQuerySchema } from './dto/time-report.dto';

@ApiTags('Time · Reports')
@ApiBearerAuth()
@Controller('time')
@UseGuards(JwtGuard, PermissionsGuard)
export class TimeReportsController {
    constructor(private readonly reports: TimeReportsService) { }

    @Get('reports/summary')
    @RequirePermission('time.reports.read')
    @ApiOperation({
        summary: 'Get an hours summary report',
        description: [
            'Totals logged time over a date range, grouped by `group_by`: `project` (default), `member`, `customer`, `activity`, `task`, `ticket` or `day`. The range defaults to the last 30 days ending today; dates are inclusive `YYYY-MM-DD`.',
            '',
            'The response has `totals` (minutes, billable and non-billable minutes, entry count, `billable_ratio` in percent), `groups` (each with `key`, `label`, an optional `sublabel` such as the customer of a project, and the same totals; sorted by total time, or by date for `day`), `by_day` (billable and non-billable minutes for every day in the range) and `non_billable_by_category`.',
            '',
            '**Scope.** Only entries in your read scope count (`mine`, `team` or `all`, capped at your highest `time.entries.read_*` permission). For `customer`, ticket time without a project counts for the ticket\'s customer and time with neither is `Internal`.',
            '',
            '**Money.** `billable_amount`, `cost_amount` and `currency` are only filled in when you hold `time.rates.read`. Amounts are summed from the rates snapshotted on the entries; mixed currencies are not converted.',
        ].join('\n'),
    })
    summary(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TimeReportQuerySchema)) q: TimeReportQuery) {
        return this.reports.summary(ctx, q);
    }

    @Get('reports/utilization')
    @RequirePermission('time.reports.read')
    @ApiOperation({
        summary: 'Get a utilization report',
        description: [
            'Shows, per active internal member in your read scope, how much of their expected time they logged over a date range (default: the last 30 days ending today).',
            '',
            '**Expected time** is the member\'s weekly capacity from their employee record, or the organization\'s `default_expected_hours_per_week`, spread over the Monday–Friday working days in the range, minus time logged as `LEAVE`.',
            '',
            '**Utilization** is logged time (excluding leave) divided by expected time, in percent; when the organization measures billable utilization (`utilization_billable_only`), only billable time counts. Each row also has `logged_minutes`, `billable_minutes`, `leave_minutes` and `billable_ratio`. Rows are sorted by utilization, highest first; the response also gives `working_days`, the organization\'s `target_percent` and `totals`.',
            '',
            '`group_by`, `project_id`, `activity_type_id`, `company_id` and `billable` are ignored here.',
        ].join('\n'),
    })
    utilization(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TimeReportQuerySchema)) q: TimeReportQuery) {
        return this.reports.utilization(ctx, q);
    }

    @Get('reports/export')
    @RequirePermission('time.entries.export')
    @ApiProduces('text/csv')
    @ApiOperation({
        summary: 'Export time entries as CSV',
        description: [
            'Downloads the time entries in your read scope as a CSV file (UTF-8 with BOM, one row per entry), using the same filters as the summary report; `group_by` has no effect. The range defaults to the last 30 days; at most 50,000 entries are exported.',
            '',
            'Columns: date, member, email, customer, project, task, activity, description, start, end, hours, billable, billable hours, non-billable category and status. With `time.rates.read` the rate, amount, currency and cost are added.',
            '',
            'The file name is `time-entries_<from>_<to>.csv` and the `X-Row-Count` header holds the number of rows. Every export is logged in the export history, records the `time.export.created` audit event and emits `time.export.created`.',
        ].join('\n'),
    })
    async export(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TimeReportQuerySchema)) q: TimeReportQuery, @Res({ passthrough: true }) res: Response) {
        const out = await this.reports.exportCsv(ctx, q);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
        res.setHeader('X-Row-Count', String(out.row_count));
        return `﻿${out.csv}`;
    }

    @Get('exports')
    @RequirePermission('time.entries.export')
    @ApiOperation({
        summary: 'List time exports',
        description: 'Returns the 50 most recent CSV exports, manual and scheduled, with their filters, row count, status and who made them. You see your own exports; with `time.entries.read_all` you see everyone\'s. Exports made by a report schedule have a stored file you can download.',
    })
    exports(@CurrentOrg() ctx: OrgContext) {
        return this.reports.exports(ctx);
    }

    @Get('unbilled')
    @RequirePermission('time.entries.read_all')
    @ApiOperation({
        summary: 'Get unbilled time by customer',
        description: [
            'Lists time that is ready to invoice: billable entries that are `APPROVED` or `LOCKED` and not on an invoice yet, grouped by customer and then project. Each project group has the entry count, billable minutes, amount, currency, oldest and newest date, `missing_rate` (entries without a billing rate) and the `entry_ids` to bill.',
            '',
            'Pass the entry IDs to `POST /finance/invoices/from-time` to create an invoice; Time Tracking never creates invoices itself. `totals` sums everything, and `awaiting_approval` shows billable time still in `DRAFT` or `SUBMITTED` (ignoring the filters).',
            '',
            '**Scope.** Everything is limited to the scope of your `time.entries.read_all` grant: an organization-wide grant sees all unbilled time; a grant limited to branches, teams, projects or customers sees the time of members of those branches and teams, time booked on those projects and on those customers\' projects, and your own.',
            '',
            'Filter by `company_id` (the project\'s customer), `project_id`, or `to` (entries up to that date). Amounts are shown when you hold `time.rates.read`, `finance.invoices.create` or `finance.invoices.update`.',
        ].join('\n'),
    })
    unbilled(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(UnbilledQuerySchema)) q: UnbilledQuery) {
        return this.reports.unbilled(ctx, q);
    }

    @Get('unbilled/entries')
    @RequirePermission('time.entries.read_all')
    @ApiOperation({
        summary: 'List unbilled time entries',
        description: [
            'Returns the same ready-to-invoice time as the grouped endpoint, one row per entry, oldest first and at most 2,000 rows, so you can pick individual entries for an invoice.',
            '',
            'Each row has `id`, `date`, `description`, `billable_minutes`, project, customer, member, activity type, task (with its key), ticket, `missing_rate` and `currency`. When you hold `time.rates.read`, `finance.invoices.create` or `finance.invoices.update`, `billing_rate_amount` and `amount` are added. Filter by `company_id`, `project_id` or `to`. Limited to the scope of your `time.entries.read_all` grant, like the grouped endpoint.',
        ].join('\n'),
    })
    unbilledEntries(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(UnbilledQuerySchema)) q: UnbilledQuery) {
        return this.reports.unbilledEntries(ctx, q);
    }
}
