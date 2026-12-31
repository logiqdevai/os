import { z } from 'zod';
import { AccessChannel, ModuleKey, RecordEntityType } from 'generated/prisma';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

/** GET /activity — organization feed (scope-limited), or one project / customer. */
export const ActivityQuerySchema = BaseListQuerySchema.extend({
    scope: z.enum(['organization', 'project', 'customer']).optional().default('organization').describe('`organization` (default) for the whole feed you may see, `project` for one project (requires `project_id`), `customer` for one customer company (requires `company_id`).'),
    project_id: z.string().uuid().optional().describe('Only activity of this project.'),
    company_id: z.string().uuid().optional().describe('Only activity of this customer company.'),
    module: z.nativeEnum(ModuleKey).optional().describe('Only activity from this module.'),
    actor_membership_id: z.string().uuid().optional().describe('Only actions by this member (see the activity actors endpoint).'),
    entity_type: z.nativeEnum(RecordEntityType).optional().describe('Only activity on records of this type.'),
    entity_id: z.string().uuid().optional().describe('Only activity on this record.'),
    /** Changes made through the app, the REST API, MCP or automations. */
    channel: z.nativeEnum(AccessChannel).optional().describe('Only changes made through this channel: `UI` (the app), `API`, `MCP`, `ASSISTANT`, `AUTOMATION` or `SYSTEM`.'),
    from: z.string().datetime({ offset: true }).optional().meta({ description: 'Only activity at or after this time (ISO 8601 with offset).', example: '2026-12-01T00:00:00Z' }),
    to: z.string().datetime({ offset: true }).optional().meta({ description: 'Only activity at or before this time (ISO 8601 with offset).', example: '2026-12-31T23:59:59Z' }),
});
export type ActivityQuery = z.infer<typeof ActivityQuerySchema>;

/** GET /activity/mine — the caller's own recent actions (Home → Recent). */
export const MyActivityQuerySchema = BaseListQuerySchema.extend({
    module: z.nativeEnum(ModuleKey).optional().describe('Only your actions in this module.'),
});
export type MyActivityQuery = z.infer<typeof MyActivityQuerySchema>;

/** GET /activity/actors — members to filter the feed by. */
export const ActivityActorsQuerySchema = z.object({ search: z.string().trim().max(100).optional().describe('Text matched against member names and email.') });
export type ActivityActorsQuery = z.infer<typeof ActivityActorsQuerySchema>;

/** POST /activity/:id/undo (and the MCP tool). */
export const UndoActivitySchema = z.object({ id: z.string().uuid() });
