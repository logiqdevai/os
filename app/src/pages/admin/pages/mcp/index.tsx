import { Link } from "react-router-dom";
import { Activity, ShieldCheck } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { usePermission } from "@/hooks/use-permission";
import { McpOverview } from "@/components/mcp/mcp-overview";
import { Routes } from "@/routes/routes";

/**
 * MCP — /admin/mcp (Admin → Developers). Every member's MCP connections in the organization, plus how to connect and
 * the tools of the signed-in member. Members manage only their own in Settings → MCP clients (/settings/mcp).
 * @perm VIEW organizations.mcp_connections.read · disconnect others organizations.mcp_connections.manage · activity link organizations.api_activity.read
 *       policy link organizations.mcp_tools.manage (/admin/mcp/tool-permissions)
 */
export default function McpPage() {
    const canSeeActivity = usePermission("organizations.api_activity.read");
    const canManagePolicy = usePermission("organizations.mcp_tools.manage");
    return (
        <Page width="wide">
            <PageHeader
                title="MCP"
                description="Connect AI assistants such as Claude, ChatGPT or Cursor through the Model Context Protocol. They sign in with OAuth and act as the member who connects them, with that member's permissions."
                actions={(canSeeActivity || canManagePolicy) && (
                    <>
                        {canManagePolicy && <Button variant="outline" asChild><Link to={Routes.admin.mcpToolPermissions}><ShieldCheck /> Tool permissions</Link></Button>}
                        {canSeeActivity && <Button variant="outline" asChild><Link to={`${Routes.admin.apiActivity}?channel=MCP`}><Activity /> MCP activity</Link></Button>}
                    </>
                )}
            />
            <McpOverview />
        </Page>
    );
}
