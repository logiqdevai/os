import { z } from 'zod';
import { ModuleKey } from 'generated/prisma';
import { MAX_TRASH_RETENTION_DAYS, MIN_TRASH_RETENTION_DAYS, TRASH_APPS } from '../trash.constants';

const TRASH_MODULES = TRASH_APPS.map((a) => a.module) as [ModuleKey, ...ModuleKey[]];
export const TrashModuleSchema = z.enum(TRASH_MODULES).describe('App whose trash to use, such as `CRM` or `PROJECTS`.');

/** Days a trashed record stays restorable; null = keep until someone empties the trash. */
const RetentionDays = z.number().int().min(MIN_TRASH_RETENTION_DAYS).max(MAX_TRASH_RETENTION_DAYS).nullable().describe('Days a trashed record stays restorable before it is deleted for good; `null` keeps it until someone empties the trash.');

export const TrashListQuerySchema = z.object({
    module: TrashModuleSchema,
    /** One record type (`crm_contact`); all the caller may see when omitted. */
    type: z.string().trim().min(1).max(60).optional().describe('Only this record type, such as `crm_contact`; every type you may see when omitted.'),
    search: z.string().trim().max(200).optional().describe('Matches the main text fields of each record type (such as name, title or number), case-insensitive.'),
    page: z.coerce.number().int().min(1).optional().default(1).describe('Page number, starting at 1.'),
    limit: z.coerce.number().int().min(1).max(100).optional().default(25).describe('Number of items per page (1–100).'),
});
export type TrashListQuery = z.infer<typeof TrashListQuerySchema>;

export const TrashItemParamsSchema = z.object({
    type: z.string().trim().min(1).max(60).describe('Record type of the trashed item, as returned in the trash list (such as `crm_contact`).'),
    id: z.string().uuid().describe('ID of the trashed record (UUID).'),
});
export type TrashItemParams = z.infer<typeof TrashItemParamsSchema>;

export const EmptyTrashSchema = z.object({
    module: TrashModuleSchema,
    type: z.string().trim().min(1).max(60).optional().describe('Only empty records of this type; every type in the app when omitted.'),
}).strict();
export type EmptyTrashInput = z.infer<typeof EmptyTrashSchema>;

export const UpdateTrashDefaultSchema = z.object({ retention_days: RetentionDays }).strict();
export type UpdateTrashDefaultInput = z.infer<typeof UpdateTrashDefaultSchema>;

/** inherit = use the organization default; otherwise retention_days (null = keep until emptied). */
export const UpdateAppTrashSettingsSchema = z.object({
    inherit: z.boolean().describe('`true` uses the organization default; `false` uses `retention_days` for this app.'),
    retention_days: RetentionDays.optional(),
}).strict();
export type UpdateAppTrashSettingsInput = z.infer<typeof UpdateAppTrashSettingsSchema>;
