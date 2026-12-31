import { z } from 'zod';
import { TeamKind } from 'generated/prisma';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export const TeamQuerySchema = BaseListQuerySchema.extend({
    kind: z.nativeEnum(TeamKind).optional().describe('Only teams of this kind.'),
    branch_id: z.string().uuid().optional().describe('Only teams that belong to this branch.'),
    archived: boolish.describe('`true` lists archived teams only. By default only active teams are returned.'),
});

export type TeamQuery = z.infer<typeof TeamQuerySchema>;
