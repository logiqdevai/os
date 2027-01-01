import { z } from 'zod';
import { boolish } from '@/shared/utils/pagination/pagination.utils';

export const ArchivedSchema = z.object({ include_archived: boolish.describe('`true` to include archived items.') });

export type Archived = z.infer<typeof ArchivedSchema>;
