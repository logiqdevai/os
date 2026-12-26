import { z } from 'zod';
import { AccessChannel, ModuleKey, RecordEntityType } from 'generated/prisma';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

/** GET /activity — organization feed (scope-limited), or one project / customer. */
export const ActivityQuerySchema = BaseListQuerySchema.extend({
    scope: z.enum(['organization', 'project', 'customer']).optional().default('organization'),
    project_id: z.string().uuid().optional(),
    company_id: z.string().uuid().optional(),
    module: z.nativeEnum(ModuleKey).optional(),
    actor_membership_id: z.string().uuid().optional(),
    entity_type: z.nativeEnum(RecordEntityType).optional(),
    entity_id: z.string().uuid().optional(),
    /** Changes made through the app, the REST API, MCP or automations. */
    channel: z.nativeEnum(AccessChannel).optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
});
export type ActivityQuery = z.infer<typeof ActivityQuerySchema>;

/** GET /activity/mine — the caller's own recent actions (Home → Recent). */
export const MyActivityQuerySchema = BaseListQuerySchema.extend({
    module: z.nativeEnum(ModuleKey).optional(),
});
export type MyActivityQuery = z.infer<typeof MyActivityQuerySchema>;

/** GET /activity/actors — members to filter the feed by. */
export const ActivityActorsQuerySchema = z.object({ search: z.string().trim().max(100).optional() });
export type ActivityActorsQuery = z.infer<typeof ActivityActorsQuerySchema>;

/** POST /activity/:id/undo (and the MCP tool). */
export const UndoActivitySchema = z.object({ id: z.string().uuid() });
