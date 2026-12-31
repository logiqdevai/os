import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export const McpConnectionQuerySchema = BaseListQuerySchema.extend({
    /** Only the caller's own connections (always the case without organizations.mcp_connections.read). */
    mine: z.preprocess((v) => v === true || v === 'true', z.boolean()).default(false).describe('true to list only your own connections. Without organizations.mcp_connections.read you always get only your own.'),
    status: z.enum(['active', 'revoked']).default('active').describe('active (default) for connections still in use, revoked for revoked ones.'),
    membership_id: z.string().uuid().optional().describe('Only connections of this member (membership UUID). Ignored unless you hold organizations.mcp_connections.read.'),
});
export type McpConnectionQuery = z.infer<typeof McpConnectionQuerySchema>;
