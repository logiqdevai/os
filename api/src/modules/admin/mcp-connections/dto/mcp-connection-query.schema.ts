import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export const McpConnectionQuerySchema = BaseListQuerySchema.extend({
    /** Only the caller's own connections (always the case without organizations.mcp_connections.read). */
    mine: z.preprocess((v) => v === true || v === 'true', z.boolean()).default(false),
    status: z.enum(['active', 'revoked']).default('active'),
    membership_id: z.string().uuid().optional(),
});
export type McpConnectionQuery = z.infer<typeof McpConnectionQuerySchema>;
