import { z } from 'zod';
import { ModuleKey } from 'generated/prisma';
import { MAX_TRASH_RETENTION_DAYS, MIN_TRASH_RETENTION_DAYS, TRASH_APPS } from '../trash.constants';

const TRASH_MODULES = TRASH_APPS.map((a) => a.module) as [ModuleKey, ...ModuleKey[]];
export const TrashModuleSchema = z.enum(TRASH_MODULES);

/** Days a trashed record stays restorable; null = keep until someone empties the trash. */
const RetentionDays = z.number().int().min(MIN_TRASH_RETENTION_DAYS).max(MAX_TRASH_RETENTION_DAYS).nullable();

export const TrashListQuerySchema = z.object({
    module: TrashModuleSchema,
    /** One record type (`crm_contact`); all the caller may see when omitted. */
    type: z.string().trim().min(1).max(60).optional(),
    search: z.string().trim().max(200).optional(),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(25),
});
export type TrashListQuery = z.infer<typeof TrashListQuerySchema>;

export const TrashItemParamsSchema = z.object({ type: z.string().trim().min(1).max(60), id: z.string().uuid() });
export type TrashItemParams = z.infer<typeof TrashItemParamsSchema>;

export const EmptyTrashSchema = z.object({ module: TrashModuleSchema, type: z.string().trim().min(1).max(60).optional() }).strict();
export type EmptyTrashInput = z.infer<typeof EmptyTrashSchema>;

export const UpdateTrashDefaultSchema = z.object({ retention_days: RetentionDays }).strict();
export type UpdateTrashDefaultInput = z.infer<typeof UpdateTrashDefaultSchema>;

/** inherit = use the organization default; otherwise retention_days (null = keep until emptied). */
export const UpdateAppTrashSettingsSchema = z.object({ inherit: z.boolean(), retention_days: RetentionDays.optional() }).strict();
export type UpdateAppTrashSettingsInput = z.infer<typeof UpdateAppTrashSettingsSchema>;
