import { z } from 'zod';

/** MCP tool names (`<module>_<resource>_<action>`). */
export const McpToolNameSchema = z.string().regex(/^[a-z0-9_]{1,120}$/, 'Unknown tool name');

/** Member level, for all the member's AI agents: Always allow · Ask (default) · Never. */
export const SetMyMcpToolPermissionSchema = z.object({ mode: z.enum(['ALLOW', 'ASK', 'BLOCK']).describe('ALLOW runs the tool without asking (not allowed for sensitive tools or when the organization requires confirmation), ASK needs your confirmation every time (default), BLOCK never runs it.') });
export type SetMyMcpToolPermissionDto = z.infer<typeof SetMyMcpToolPermissionSchema>;

/** Organization level: Ask (always confirmed, members may not choose Always allow) · Never (blocked for every caller). DELETE = members choose. */
export const SetMcpToolPolicySchema = z.object({ mode: z.enum(['ASK', 'BLOCK']).describe('ASK requires confirmation for every call by every caller; BLOCK stops the tool from running for every caller.') });
export type SetMcpToolPolicyDto = z.infer<typeof SetMcpToolPolicySchema>;

const ToolNamesSchema = z.array(McpToolNameSchema).min(1).max(2000);

/** Bulk, member level: one mode for many tools (all tools, or one module). Locked tools get the loosest mode they may have. */
export const SetMyMcpToolPermissionsBulkSchema = z.object({
    tools: ToolNamesSchema.describe('Names of the MCP tools to change, 1 to 2000.'),
    mode: z.enum(['ALLOW', 'ASK', 'BLOCK']).describe('Mode for every listed tool. A tool that cannot take it gets the most permissive mode it may have instead.'),
});
export type SetMyMcpToolPermissionsBulkDto = z.infer<typeof SetMyMcpToolPermissionsBulkSchema>;

/** Bulk, organization level: one policy for many tools; `null` = members choose. */
export const SetMcpToolPolicyBulkSchema = z.object({
    tools: ToolNamesSchema.describe('Names of the MCP tools to change, 1 to 2000.'),
    mode: z.enum(['ASK', 'BLOCK']).nullable().describe('ASK requires confirmation for every call, BLOCK stops the tools for every caller, null removes the policy so members choose.'),
});
export type SetMcpToolPolicyBulkDto = z.infer<typeof SetMcpToolPolicyBulkSchema>;
