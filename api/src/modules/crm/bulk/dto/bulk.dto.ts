import { z } from 'zod';
import { CrmCompanyType } from 'generated/prisma';

export const BulkActionSchema = z.object({
    entity_type: z.enum(['CRM_COMPANY', 'CRM_CONTACT', 'CRM_LEAD', 'CRM_DEAL']).describe('Type of the records in `ids`.'),
    ids: z.array(z.string().uuid()).min(1).max(200).describe('IDs of the records to change (1–200). Duplicates are ignored.'),
    action: z.enum(['assign', 'add_tag', 'remove_tag', 'set_status', 'set_stage', 'set_lifecycle', 'set_type', 'archive', 'restore']).describe('Action to run. `assign` sets the owner; `add_tag` / `remove_tag` change one tag; `set_status` (leads) sets the lead status; `set_stage` (deals) moves to a stage; `set_lifecycle` (companies, contacts) sets the lifecycle stage; `set_type` (companies) sets the company type; `archive` / `restore` archive or unarchive.'),
    owner_membership_id: z.string().uuid().optional().describe('New owner (membership ID). Required for `assign`.'),
    tag_id: z.string().uuid().optional().describe('Tag to add or remove. Required for `add_tag` and `remove_tag`.'),
    /** Leads: lead status. */
    status_id: z.string().uuid().optional().describe('Lead status to set. Required for `set_status`.'),
    /** Deals: pipeline stage (same pipeline as each deal). */
    stage_id: z.string().uuid().optional().describe('Pipeline stage to move deals to. Required for `set_stage`. Deals in another pipeline are moved to the pipeline of the stage.'),
    /** Lost status / lost stage need a reason. */
    lost_reason_id: z.string().uuid().optional().describe('Loss reason, needed when the target lead status or deal stage counts as lost.'),
    lifecycle_stage_id: z.string().uuid().optional().describe('Lifecycle stage to set. Required for `set_lifecycle`.'),
    type: z.nativeEnum(CrmCompanyType).optional().describe('Company type to set. Required for `set_type`.'),
});

export type BulkActionInput = z.infer<typeof BulkActionSchema>;
