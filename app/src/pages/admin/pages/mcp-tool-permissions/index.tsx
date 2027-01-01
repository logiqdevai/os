import { useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ShieldCheck } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { TableToolbar } from "@/components/ui/data-table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { McpToolGroups, commonValue } from "@/components/mcp/mcp-tool-groups";
import { ToolModeToggle } from "@/components/mcp/tool-mode-toggle";
import { toast } from "@/hooks/use-toast";
import { usePermission } from "@/hooks/use-permission";
import { useMcpToolPolicy, useSetMcpToolPolicy, useSetMcpToolPolicyBulk } from "@/features/admin/mcp-tool-permissions/hooks/use-mcp-tool-permissions";
import type { McpToolPolicy } from "@/features/admin/mcp-tool-permissions/interfaces/mcp-tool-permissions.interfaces";
import { McpToolPolicyChoices, McpToolPolicyFilterOptions } from "@/config/constants/dropdowns/admin/mcp-tool-mode.options";
import { Routes } from "@/routes/routes";

type PolicyValue = "MEMBERS" | "ASK" | "BLOCK";
const valueOf = (t: McpToolPolicy): PolicyValue => t.org_mode ?? "MEMBERS";

/**
 * MCP tool permissions — /admin/mcp/tool-permissions (Admin → Developers). Organization policy for every MCP tool that
 * changes data (read-only tools always run), for EVERY AI agent: Claude, ChatGPT and other OAuth MCP clients, the in-app
 * assistant, service accounts and API keys. Members choose (no policy: each member picks Always allow / Ask / Never for
 * their own agents; service accounts and API keys ask only for sensitive tools), Always ask (members cannot pick Always
 * allow; service account / API key calls wait in Agent & API activity) or Never (hidden from every agent and refused;
 * automation "Run any tool" steps fail too). The effective mode is the strictest of the policy and the member's choice;
 * sensitive actions always ask. One icon toggle per tool (like Claude's connector settings), with bulk toggles for all
 * listed tools and per module. Deliberately not available through MCP, so AI agents cannot widen their own permissions.
 * @route /admin/mcp/tool-permissions
 * @perm VIEW + CHANGE organizations.mcp_tools.manage · activity link organizations.api_activity.read
 * @api GET /mcp-tool-policy · PUT /mcp-tool-policy/:tool { mode: ASK | BLOCK } · DELETE /mcp-tool-policy/:tool · PUT /mcp-tool-policy { tools, mode | null } (bulk)
 * @mcp none (REST only, on purpose)
 * @data McpToolPolicy (org policy), McpToolPermission (members_allowing = members with Always allow)
 * @audit mcp_tool_permission.changed (level organization, tool, old_mode, new_mode)
 * @states loading · error · no tools · no match
 */
export default function McpToolPermissionsPage() {
    const canSeeActivity = usePermission("organizations.api_activity.read");
    const policy = useMcpToolPolicy();
    const set = useSetMcpToolPolicy();
    const bulk = useSetMcpToolPolicyBulk();
    const setMany = (tools: McpToolPolicy[], to: PolicyValue, label: string) =>
        bulk.mutate({ tools: tools.map((t) => t.name), mode: to === "MEMBERS" ? null : to }, {
            onSuccess: (r) => toast({ title: `${label[0].toUpperCase()}${label.slice(1)}: ${McpToolPolicyChoices.find((c) => c.id === to)?.label}`, description: `${r.changed} ${r.changed === 1 ? "action" : "actions"} changed.` }),
        });
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState<"all" | PolicyValue>("all");
    const items = policy.data?.items ?? [];
    const blocked = items.filter((t) => t.org_mode === "BLOCK").length;
    const asking = items.filter((t) => t.org_mode === "ASK").length;

    return (
        <Page width="wide">
            <PageHeader
                title="MCP tool permissions"
                description="Decide which actions AI agents may run in your organization: Claude, ChatGPT and other MCP clients, the in-app assistant, service accounts and API keys. Looking things up always works; these rules cover actions that change data."
                actions={canSeeActivity && <Button variant="outline" asChild><Link to={Routes.admin.apiActivity}><Activity /> Agent & API activity</Link></Button>}
            />
            <div className="mb-4 grid gap-2 rounded-lg border border-border bg-card p-4 text-[13px] text-muted-foreground sm:grid-cols-3">
                <p><b className="font-medium text-foreground">Members choose</b> — each member picks Always allow, Ask or Never for their own agents (default Ask). Service accounts and API keys ask only for sensitive actions.</p>
                <p><b className="font-medium text-foreground">Always ask</b> — every run is confirmed first; members cannot pick Always allow, and service account calls wait in Agent & API activity.</p>
                <p><b className="font-medium text-foreground">Never</b> — hidden from every AI agent and refused, also for service accounts, API keys and "Run any tool" workflow steps. Sensitive actions always ask.</p>
            </div>
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search actions…">
                <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
                    <SelectTrigger className="h-8 w-full sm:w-44" aria-label="Filter by policy"><SelectValue /></SelectTrigger>
                    <SelectContent>{McpToolPolicyFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </TableToolbar>
            {policy.data && <p className="mb-2 text-xs tabular text-muted-foreground">{items.length} actions · {asking} always ask · {blocked} never</p>}
            {policy.isPending ? (
                <ListSkeleton rows={8} />
            ) : policy.error ? (
                <ErrorState card error={policy.error} onRetry={() => policy.refetch()} />
            ) : (
                <McpToolGroups
                    tools={items}
                    search={search}
                    filter={filter === "all" ? undefined : (t) => valueOf(t) === filter}
                    filtering={filter !== "all"}
                    empty={<EmptyState card icon={ShieldCheck} title={items.length ? "No action matches" : "No actions"} description={items.length ? "Try another word or policy." : "The enabled modules have no actions that change data."} />}
                    renderNote={(t) => t.members_allowing > 0 && (
                        <span className="mt-0.5 block text-[11px] text-muted-foreground">
                            {t.members_allowing} {t.members_allowing === 1 ? "member allows" : "members allow"} it without asking{t.org_mode ? " (overridden by this policy)" : ""}
                        </span>
                    )}
                    renderControl={(t) => (
                        <ToolModeToggle
                            label={`Policy for ${t.title}`}
                            value={valueOf(t)}
                            disabled={bulk.isPending || (set.isPending && set.variables?.tool === t.name)}
                            onChange={(v) => set.mutate({ tool: t.name, mode: v === "MEMBERS" ? null : v })}
                            choices={McpToolPolicyChoices}
                        />
                    )}
                    renderBulk={(tools, scope) => (
                        <ToolModeToggle
                            label={`Policy for ${scope.label}`}
                            value={commonValue(tools, valueOf)}
                            disabled={bulk.isPending}
                            onChange={(v) => setMany(tools, v, scope.label)}
                            choices={McpToolPolicyChoices.map((c) => ({ ...c, label: `${c.label} — ${scope.all ? "every listed action" : `all ${scope.label} actions`}` }))}
                        />
                    )}
                />
            )}
            <p className="mt-3 text-xs text-muted-foreground">Changes apply at once, also to clients already connected and chats already open, and are recorded in the audit log. AI agents cannot change these rules. MCP clients treat confirmation hints as advice and may still ask by their own settings.</p>
        </Page>
    );
}
