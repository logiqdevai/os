import { McpOverview } from "@/pages/admin/pages/mcp/components/mcp-overview";

/**
 * Settings → MCP clients — /settings/mcp. The signed-in member's own MCP connections in the active organization
 * (connect, see sessions and last use, disconnect) and the tools they can call. No organization permission needed.
 * @perm self-service (own connections only)
 */
export default function SettingsMcpPage() {
    return (
        <div className="space-y-4">
            <div>
                <h2 className="text-[15px] font-semibold text-foreground">MCP clients</h2>
                <p className="text-[13px] text-muted-foreground">AI assistants you connected to this organization. They act as you, with your permissions.</p>
            </div>
            <McpOverview personal />
        </div>
    );
}
