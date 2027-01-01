import { useState } from "react";
import { Link } from "react-router-dom";
import { Lock, ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";
import { useMyMcpToolPermissions, useSetMyMcpToolPermission, useSetMyMcpToolPermissionsBulk } from "@/features/admin/mcp-tool-permissions/hooks/use-mcp-tool-permissions";
import type { McpToolMode, McpToolPermission } from "@/features/admin/mcp-tool-permissions/interfaces/mcp-tool-permissions.interfaces";
import { McpToolModeChoices, McpToolModeFilterOptions } from "@/config/constants/dropdowns/admin/mcp-tool-mode.options";
import { McpToolGroups, commonValue } from "./mcp-tool-groups";
import { ToolModeToggle } from "./tool-mode-toggle";
import { Routes } from "@/routes/routes";

const RANK: Record<McpToolMode, number> = { ALLOW: 0, ASK: 1, BLOCK: 2 };

const LOCK_REASON: Record<NonNullable<McpToolPermission["locked_by"]>, string> = {
    organization_block: "Blocked by your organization",
    organization_ask: "Your organization requires confirmation",
    sensitive: "Sensitive: always asks",
};

/**
 * Tool permissions — the member's own modes for every MCP tool they can use that changes data, for ALL their AI agents
 * in this organization: Claude, ChatGPT and other MCP clients connected with OAuth, and the in-app assistant (one mode
 * per tool, not per client). Always allow / Ask / Never, grouped by module. Modes the organization policy or a
 * sensitive tool rules out are disabled and the row shows why (lock). Read-only tools always run and are not listed.
 * Shown in the assistant panel (settings icon) and on Settings → MCP clients / Admin → MCP (tab "Tool permissions").
 * @perm any organization member (self-service) · policy link organizations.mcp_tools.manage
 * @api GET /mcp-tool-permissions · PUT /mcp-tool-permissions/:tool { mode } · PUT /mcp-tool-permissions { tools, mode } (bulk) (REST only — never an MCP tool)
 * @audit mcp_tool_permission.changed (level member)
 * @states loading · error · no tools · no match
 */
export function McpToolPermissionsView({ canManagePolicy, compact }: { canManagePolicy: boolean; compact?: boolean }) {
    const list = useMyMcpToolPermissions();
    const set = useSetMyMcpToolPermission();
    const bulk = useSetMyMcpToolPermissionsBulk();
    const setMany = (tools: McpToolPermission[], to: McpToolMode, label: string) =>
        bulk.mutate({ tools: tools.map((t) => t.name), mode: to }, {
            onSuccess: (r) => toast({
                title: `${label[0].toUpperCase()}${label.slice(1)}: ${McpToolModeChoices.find((c) => c.id === to)?.label}`,
                description: r.limited ? `${r.limited} ${r.limited === 1 ? "action is" : "actions are"} sensitive or locked by your organization and kept the strictest mode they need.` : undefined,
            }),
        });
    const [search, setSearch] = useState("");
    const [mode, setMode] = useState<"all" | McpToolMode>("all");
    const items = list.data?.items ?? [];
    const counts = { ALLOW: items.filter((t) => t.mode === "ALLOW").length, BLOCK: items.filter((t) => t.mode === "BLOCK").length };

    return (
        <div className="space-y-3">
            <div>
                {compact && <p className="font-medium text-foreground">Tool permissions</p>}
                <p className={cn("text-muted-foreground", compact ? "mt-0.5 text-[12.5px]" : "text-[13px]")}>
                    Choose what your AI agents may do without asking: this assistant and every MCP client you connect, such as Claude or ChatGPT. <b className="font-medium text-foreground">Always allow</b> runs the action at once, <b className="font-medium text-foreground">Ask</b> asks you first (default), <b className="font-medium text-foreground">Never</b> hides it from your agents and refuses it. Looking things up never needs approval.
                </p>
                {list.data && <p className="mt-1 text-[11.5px] tabular text-muted-foreground">{items.length} actions · {counts.ALLOW} always allowed · {counts.BLOCK} never</p>}
            </div>
            <div className="flex gap-2">
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search actions…" aria-label="Search actions" className="h-8 flex-1" />
                <Select value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
                    <SelectTrigger className="h-8 w-32" aria-label="Filter by mode"><SelectValue /></SelectTrigger>
                    <SelectContent>{McpToolModeFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </div>
            {list.isPending ? (
                <ListSkeleton rows={6} className="p-0" />
            ) : list.error ? (
                <ErrorState card error={list.error} onRetry={() => list.refetch()} />
            ) : (
                <McpToolGroups
                    tools={items}
                    search={search}
                    filter={mode === "all" ? undefined : (t) => t.mode === mode}
                    filtering={mode !== "all"}
                    empty={<EmptyState card icon={ShieldCheck} title={items.length ? "No action matches" : "No actions to set"} description={items.length ? "Try another word or mode." : "Your permissions do not include actions that change data."} />}
                    renderNote={(t) => t.locked_by && (
                        <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground"><Lock className="size-3" /> {LOCK_REASON[t.locked_by]}</span>
                    )}
                    renderControl={(t) => (
                        <div className="flex items-center gap-2">
                            {t.member_mode === null && !t.locked_by && <span className="hidden text-[11.5px] text-muted-foreground sm:inline">Uses default</span>}
                            <ToolModeToggle
                                label={`Permission for ${t.title}`}
                                value={t.mode}
                                disabled={bulk.isPending || (set.isPending && set.variables?.tool === t.name)}
                                onChange={(v) => set.mutate({ tool: t.name, mode: v })}
                                choices={McpToolModeChoices.map((c) => ({
                                    ...c,
                                    disabledReason: RANK[c.id] < RANK[t.max] ? (t.locked_by ? LOCK_REASON[t.locked_by] : "Not available") : undefined,
                                }))}
                            />
                        </div>
                    )}
                    renderBulk={(tools, scope) => (
                        <ToolModeToggle
                            label={`Permission for ${scope.label}`}
                            value={commonValue(tools, (t) => t.mode)}
                            disabled={bulk.isPending}
                            onChange={(v) => setMany(tools, v, scope.label)}
                            choices={McpToolModeChoices.map((c) => ({ ...c, label: `${c.label} — ${scope.all ? "every listed action" : `all ${scope.label} actions`}` }))}
                        />
                    )}
                />
            )}
            <p className="text-[11.5px] text-muted-foreground">
                Only you can change these, here in the app: AI agents cannot change them. MCP clients may still ask you by their own settings, even for actions you always allow.
                {canManagePolicy && <> Rules for everyone are in <Link to={Routes.admin.mcpToolPermissions} className="text-info hover:underline">Admin → MCP tool permissions</Link>.</>}
            </p>
        </div>
    );
}
