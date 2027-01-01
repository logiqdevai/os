import { ForbiddenException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { CrmReportsService } from './reports.service';
import { REPORT_KEYS, ReportQuerySchema } from './dto/reports-query.schema';

/** MCP tools for CRM reports (same service as REST). */
@Injectable()
export class CrmReportsMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly reports: CrmReportsService) { }

    onModuleInit() {
        const input = ReportQuerySchema.extend({ report: z.enum(REPORT_KEYS) });
        this.registry.registerMany([
            {
                name: 'crm_reports_read', module: ModuleKey.CRM, resource_type: 'crm_report', permission: 'crm.dashboards.read',
                description: 'CRM report: pipeline (open deals by stage and owner), win-loss (win rate, lost reasons, by owner/month), conversion (leads by source, funnel, days to convert) or activity (completed by type/owner/week). Optional from/to (YYYY-MM-DD), pipeline_id, owner ("me" or membership id), team_id.',
                input,
                handler: (ctx, { report, ...q }) => this.reports.run(ctx, report, q),
            },
            {
                name: 'crm_reports_export', module: ModuleKey.CRM, resource_type: 'crm_report', permission: 'crm.dashboards.read', sensitive: true, read_only: true,
                description: 'Export a CRM report (same report and filters as crm_reports_read) as CSV text: returns { filename, content, count }; each row starts with a section column. Also needs crm.records.export; money columns are empty without crm.financials.read.',
                input,
                handler: (ctx, { report, ...q }) => {
                    if (!ctx.can('crm.records.export')) throw new ForbiddenException({ message: 'You need the permission crm.records.export.', code: 'permission_denied', permission: 'crm.records.export' });
                    return this.reports.export(ctx, report, q);
                },
            },
        ]);
    }
}
