import { z } from 'zod';

export const ReportQuerySchema = z.object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'Start of the period (YYYY-MM-DD, UTC). Defaults to the first day of the month five months before `to`. Ignored by the `pipeline` report.', example: '2026-01-01' }),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'End of the period, inclusive (YYYY-MM-DD, UTC). Defaults to today. Ignored by the `pipeline` report.', example: '2026-06-30' }),
    pipeline_id: z.string().uuid().optional().describe('Only deals in this pipeline (`pipeline` and `win-loss`). The `pipeline` report uses the default pipeline when omitted.'),
    owner: z.string().optional().describe('`me` for your own records, `unassigned` for records without an owner, or a membership ID.'),
    team_id: z.string().uuid().optional().describe('Only deals of this team (`pipeline` and `win-loss`).'),
});

export type ReportQuery = z.infer<typeof ReportQuerySchema>;

export const REPORT_KEYS = ['pipeline', 'win-loss', 'conversion', 'activity'] as const;
export type ReportKey = (typeof REPORT_KEYS)[number];
