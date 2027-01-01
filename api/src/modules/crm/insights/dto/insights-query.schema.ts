import { z } from 'zod';

export const DashboardQuerySchema = z.object({
    pipeline_id: z.string().uuid().optional().describe('Only deals in this pipeline. The stage breakdown uses this pipeline, or the default pipeline when omitted.'),
    owner: z.string().optional().describe('`me` for your own records, `unassigned` for records without an owner, or a membership ID.'),
    team_id: z.string().uuid().optional().describe('Only deals of this team.'),
});

export type DashboardQuery = z.infer<typeof DashboardQuerySchema>;

export const ForecastQuerySchema = z.object({
    pipeline_id: z.string().uuid().optional().describe('Only deals in this pipeline.'),
    owner: z.string().optional().describe('`me` for your own records, `unassigned` for records without an owner, or a membership ID.'),
    team_id: z.string().uuid().optional().describe('Only deals of this team.'),
    /** Number of future months (including the current one). */
    months: z.coerce.number().int().min(1).max(24).optional().default(6).describe('Number of monthly buckets, starting with the current month (1–24, default 6).'),
});

export type ForecastQuery = z.infer<typeof ForecastQuerySchema>;
