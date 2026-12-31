import { z } from 'zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

/** GET /tasks/reports — 06 §11 flow metrics, computed from TaskStatusHistory and Task dates (never stored by hand). */
export const TaskReportQuerySchema = z.object({
    team_id: z.string().uuid().optional().describe('Only tasks of this team. Also picks its active cycle for the burn-up when `cycle_id` is omitted.'),
    project_id: z.string().uuid().optional().describe('Only tasks of this project.'),
    /** Range of the report (default: the last 8 weeks). */
    from: date.optional().describe('First day of the range (`YYYY-MM-DD`). Defaults to the Monday seven weeks before the week of `to`, giving eight weekly buckets.'),
    to: date.optional().describe('Last day of the range (`YYYY-MM-DD`). Defaults to today. The range may span at most one year.'),
    /** Cycle for the burn-up chart (default: the team's active cycle when team_id is given). */
    cycle_id: z.string().uuid().optional().describe("Cycle for the burn-up. Defaults to the team's active cycle when `team_id` is given."),
});
export type TaskReportQuery = z.infer<typeof TaskReportQuerySchema>;
