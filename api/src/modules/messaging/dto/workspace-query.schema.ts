import { z } from 'zod';

export const UrlQuerySchema = z.object({ disposition: z.enum(['inline', 'attachment']).default('attachment').describe('`inline` for a URL a browser can display (previews), `attachment` (default) for a download. Downloads are audited.') });

export const FilesQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50).describe('Maximum number of files to return (1–200, default 50).') });
