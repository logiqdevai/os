import { z } from 'zod';
import { ImportEntitySchema } from './import.dto';

export const UploadBodySchema = z.object({ entity_type: ImportEntitySchema });
