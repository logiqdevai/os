import { z } from 'zod';
import { boolish } from '@/shared/utils/pagination/pagination.utils';

/** GET /projects/timeline — portfolio Gantt (05 §24–26, §76). */
export const PortfolioTimelineQuerySchema = z.object({
    search: z.string().trim().optional().describe('Case-insensitive match on project name or code.'),
    company_id: z.string().uuid().optional().describe('Only projects for this customer (CRM company UUID).'),
    owner_id: z.union([z.string().uuid(), z.literal('me')]).optional().meta({ description: 'Only projects owned by this membership (UUID), or `me`.', example: 'me' }),
    /** Include completed / cancelled projects (hidden by default). */
    include_closed: boolish.describe('Set to `true` to include projects whose status category is completed, cancelled or archived. Default `false`.'),
});
export type PortfolioTimelineQuery = z.infer<typeof PortfolioTimelineQuerySchema>;

/** GET /projects/:id/timeline — one project's workstreams, milestones and dated tasks. */
export const ProjectTimelineQuerySchema = z.object({
    /** Include done / cancelled tasks (hidden by default). */
    include_done: boolish.describe('Set to `true` to include done and cancelled tasks. Default `false`.'),
});
export type ProjectTimelineQuery = z.infer<typeof ProjectTimelineQuerySchema>;

export const ProjectTimelineToolSchema = ProjectTimelineQuerySchema.extend({ project_id: z.string().uuid() });
