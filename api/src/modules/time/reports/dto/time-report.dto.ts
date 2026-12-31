import { z } from 'zod';
import { boolish } from '@/shared/utils/pagination/pagination.utils';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const TimeReportQuerySchema = z.object({
    from: z.string().regex(DATE).optional().meta({ description: 'First day of the range (`YYYY-MM-DD`, inclusive). Defaults to 29 days before `to`.', example: '2026-11-01' }),
    to: z.string().regex(DATE).optional().meta({ description: 'Last day of the range (`YYYY-MM-DD`, inclusive). Defaults to today (UTC).', example: '2026-11-30' }),
    group_by: z.enum(['project', 'member', 'customer', 'activity', 'day', 'task', 'ticket']).optional().default('project').describe('How the summary groups time. Default `project`. Only used by the summary report.'),
    scope: z.enum(['mine', 'team', 'all']).optional().describe('Whose time to include: `mine`, `team` or `all`. Capped at your highest `time.entries.read_*` permission; defaults to it.'),
    project_id: z.string().uuid().optional().describe('Only time on this project.'),
    membership_id: z.string().uuid().optional().describe('Only time of this member (membership ID), within your scope.'),
    activity_type_id: z.string().uuid().optional().describe('Only time with this activity type.'),
    company_id: z.string().uuid().optional().describe('Only time for this customer: entries on its projects, and ticket time without a project for its tickets.'),
    billable: boolish.describe('`true` for billable time only, `false` for non-billable only.'),
});
export type TimeReportQuery = z.infer<typeof TimeReportQuerySchema>;

export const UnbilledQuerySchema = z.object({
    company_id: z.string().uuid().optional().describe('Only time on projects of this customer (company ID).'),
    project_id: z.string().uuid().optional().describe('Only time on this project.'),
    to: z.string().regex(DATE).optional().meta({ description: 'Only time logged on or before this date (`YYYY-MM-DD`), for example the end of the billing period.', example: '2026-11-30' }),
});
export type UnbilledQuery = z.infer<typeof UnbilledQuerySchema>;
