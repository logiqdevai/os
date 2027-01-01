import { z } from 'zod';
import { RecordEntityType } from 'generated/prisma';

export const SavedViewQuerySchema = z.object({ entity_type: z.nativeEnum(RecordEntityType).describe('Type of records, for example `CRM_DEAL` or `CRM_COMPANY`.') });

export type SavedViewQuery = z.infer<typeof SavedViewQuerySchema>;
