import { Controller, Get, Param, ParseEnumPipe, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { sendCsv } from '../common/send-csv';
import { CrmReportsService } from './reports.service';
import { REPORT_KEYS, ReportKey, ReportQuery, ReportQuerySchema } from './dto/reports-query.schema';

const ReportParam = new ParseEnumPipe(Object.fromEntries(REPORT_KEYS.map((k) => [k, k])));

/** 02 §32–33 — CRM reports (pipeline, win-loss, conversion, activity) and their CSV export. */
@ApiTags('CRM · Reports')
@ApiBearerAuth()
@Controller('crm/reports')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmReportsController {
    constructor(private readonly reports: CrmReportsService) { }

    @Get(':report/export')
    @RequirePermission('crm.dashboards.read', 'crm.records.export')
    @ApiOperation({
        summary: 'Export a report as CSV',
        description: [
            'Runs the report with the same filters and returns its tables as a CSV download (UTF-8 with BOM). Each row starts with a `section` column (`stage`, `owner`, `lost_reason`, `month`, `source`, `type` or `week`, depending on the report) followed by the name and figures.',
            '',
            'The file name is in `Content-Disposition` and the row count in the `X-Record-Count` header. Money columns are empty without `crm.financials.read`. The export records a `crm.records.exported` audit event and publishes the event of the same name.',
        ].join('\n'),
    })
    @ApiParam({ name: 'report', enum: REPORT_KEYS, description: 'Report to run: `pipeline`, `win-loss`, `conversion` or `activity`.' })
    @ApiProduces('text/csv')
    async export(@CurrentOrg() ctx: OrgContext, @Param('report', ReportParam) report: ReportKey, @Query(new ZodValidationPipe(ReportQuerySchema)) q: ReportQuery, @Res() res: Response) {
        sendCsv(res, await this.reports.export(ctx, report, q));
    }

    @Get(':report')
    @RequirePermission('crm.dashboards.read')
    @ApiOperation({
        summary: 'Run a report',
        description: [
            'Computes one CRM report for the records in your `crm.dashboards.read` scope. Archived and merged deals are excluded, and abandoned deals do not count as lost.',
            '',
            '- `pipeline`: open deals right now in one pipeline, by stage (count, value, weighted value) and by owner (with overdue counts).',
            '- `win-loss`: deals won or lost in the period, with win rate, won and lost value, average won value, average sales cycle in days, and breakdowns by owner, loss reason and month.',
            '- `conversion`: leads created in the period, split into converted, lost and open, with conversion rate, average days to convert, a funnel to won deals, and breakdowns by source and month.',
            '- `activity`: activities completed in the period by type, owner and week, plus current overdue and upcoming counts.',
            '',
            'Rates are percentages with one decimal. Money figures are `null` and `financials_hidden` is `true` unless you hold `crm.financials.read`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'report', enum: REPORT_KEYS, description: 'Report to run: `pipeline`, `win-loss`, `conversion` or `activity`.' })
    run(@CurrentOrg() ctx: OrgContext, @Param('report', ReportParam) report: ReportKey, @Query(new ZodValidationPipe(ReportQuerySchema)) q: ReportQuery) {
        return this.reports.run(ctx, report, q);
    }
}
