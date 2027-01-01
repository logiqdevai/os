import { z } from 'zod';
import { dateString } from '@/shared/utils/zod/zod-fields.utils';

/** Body of POST /proposals/:id/project and the proposals_proposals_create_project MCP tool. */
export const CreateProjectFromProposalSchema = z.object({
    name: z.string().trim().min(1).max(200).optional().describe('Project name. Defaults to the proposal title.'),
    template_id: z.string().uuid().optional().describe('Project template to start from (its milestones, deliverables and tasks are copied).'),
    planned_start: dateString.optional().describe('Planned start date (YYYY-MM-DD). Template dates are calculated from it.'),
});
export type CreateProjectFromProposalDto = z.infer<typeof CreateProjectFromProposalSchema>;
