import { z } from 'zod';

/** MCP tool names (`<module>_<resource>_<action>`). */
export const McpToolNameSchema = z.string().regex(/^[a-z0-9_]{1,120}$/, 'Unknown tool name');

/** Member level, for all the member's AI agents: Always allow · Ask (default) · Never. */
export const SetMyMcpToolPermissionSchema = z.object({ mode: z.enum(['ALLOW', 'ASK', 'BLOCK']) });
export type SetMyMcpToolPermissionDto = z.infer<typeof SetMyMcpToolPermissionSchema>;

/** Organization level: Ask (always confirmed, members may not choose Always allow) · Never (blocked for every caller). DELETE = members choose. */
export const SetMcpToolPolicySchema = z.object({ mode: z.enum(['ASK', 'BLOCK']) });
export type SetMcpToolPolicyDto = z.infer<typeof SetMcpToolPolicySchema>;
