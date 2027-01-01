import { z } from 'zod';
import { boolish } from '@/shared/utils/pagination/pagination.utils';

export const VersionQuery = z.object({ version_id: z.string().uuid().optional().describe('Version to use. Defaults to the current (working) version.') });

export const CompareQuery = z.object({ from: z.string().uuid().describe('ID of the older version (the base of the diff).'), to: z.string().uuid().describe('ID of the newer version.') });

export const CommentQuery = z.object({
    version_id: z.string().uuid().optional().describe('Only comments on this version.'),
    section_id: z.string().uuid().optional().describe('Only comments on this section.'),
    resolved: boolish.describe('`true` returns only resolved comments, `false` only open ones; omit for both.'),
});
