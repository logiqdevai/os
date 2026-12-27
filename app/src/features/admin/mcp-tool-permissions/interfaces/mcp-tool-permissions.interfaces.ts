/** McpToolMode (api/prisma/schema.prisma): Always allow · Ask · Never, for MCP tools that change data. */
export type McpToolMode = "ALLOW" | "ASK" | "BLOCK";

interface McpToolInfo {
    name: string;
    /** First sentence of the description. */
    title: string;
    description: string;
    module: string;
    permission: string;
    sensitive: boolean;
}

/** GET /mcp-tool-permissions — one write tool of the member with its effective mode for all their AI agents. */
export interface McpToolPermission extends McpToolInfo {
    mode: McpToolMode;
    /** Loosest mode the member may choose. */
    max: McpToolMode;
    locked_by: "organization_block" | "organization_ask" | "sensitive" | null;
    org_mode: McpToolMode | null;
    member_mode: McpToolMode | null;
}

/** GET /mcp-tool-policy — one write tool with the organization policy (null = members choose). */
export interface McpToolPolicy extends McpToolInfo {
    org_mode: "ASK" | "BLOCK" | null;
    updated_at: string | null;
    members_allowing: number;
}
