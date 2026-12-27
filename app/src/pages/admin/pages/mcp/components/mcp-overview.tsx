import { useMemo, useState } from "react";
import { ChevronsDownUp, ChevronsUpDown, Lock, Plug, Sparkles, Unplug } from "lucide-react";
import { Section, KeyValueList } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { CollapsibleGroup } from "@/components/ui/collapsible-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useListParams } from "@/hooks/use-list-params";
import { usePermission } from "@/hooks/use-permission";
import { useMcpConnections, useMcpServer, useRevokeMcpConnection } from "@/features/admin/mcp-connections/hooks/use-mcp-connections";
import { McpToolPermissionsView } from "@/components/mcp/mcp-tool-permissions-view";
import type { McpConnection, McpTool } from "@/features/admin/mcp-connections/interfaces/mcp-connections.interfaces";
import { McpConnectionScopeOptions, McpConnectionStatusOptions, McpToolKindFilterOptions } from "@/config/constants/dropdowns/admin/developer-form.options";
import { ModuleKeyOptions } from "@/config/constants/dropdowns/admin/module-key.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { formatDateTime, formatRelative } from "@/lib/format";

/**
 * MCP overview, shared by Admin → MCP (/admin/mcp) and Settings → MCP clients (/settings/mcp, `personal`).
 * URL state: ?tab=connections|tools|permissions&scope=all|mine&status=active|revoked&q= · tools tab: &kind=all|read|write|sensitive (grouped by module)
 * How to connect an MCP client (OAuth 2.1 only — API keys are not accepted by /mcp), the MCP connections (OAuth grants:
 * client, member, sessions, last use), the tools the signed-in member's clients can call (tools set to Never left out,
 * "Always allow" badge on writes that run without asking) and the member's own Tool permissions (Always allow / Ask /
 * Never, for all their AI agents: every connected client and the in-app assistant). Every member sees and disconnects
 * their own connections; everyone's needs organizations.mcp_connections.read, disconnecting anyone's .manage.
 * @api GET /mcp-connections/server · GET /mcp-connections · DELETE /mcp-connections/:id · GET/PUT /mcp-tool-permissions[/:tool]
 * @mcp organizations_mcp_connections_list
 * @audit mcp_connection.revoked
 */
export function McpOverview({ personal }: { personal?: boolean }) {
    const { params, setPage, search, setSearch, filters, setFilter } = useListParams({ filters: { tab: "connections", status: "active" } });
    const tab = filters.tab ?? "connections";
    const server = useMcpServer();
    const canReadAll = usePermission("organizations.mcp_connections.read") && !personal;
    const canManagePolicy = usePermission("organizations.mcp_tools.manage");

    return (
        <div className="space-y-6">
                <Section title="Connect a client" description="Add this URL as a remote MCP server (streamable HTTP). The client opens a browser window where you sign in, pick the organization and allow access.">
                    {server.isPending ? <ListSkeleton rows={2} /> : server.error ? <ErrorState error={server.error} onRetry={() => server.refetch()} /> : (
                        <div className="space-y-4 rounded-lg border border-border bg-card p-4">
                            <div className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2">
                                <code className="min-w-0 flex-1 truncate text-[13px] text-foreground">{server.data.mcp_url}</code>
                                <CopyButton text={server.data.mcp_url} iconOnly variant="ghost" size="icon-sm" aria-label="Copy MCP URL" />
                            </div>
                            <div className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2">
                                <code className="min-w-0 flex-1 truncate text-xs text-muted-foreground">claude mcp add --transport http logiqdev {server.data.mcp_url}</code>
                                <CopyButton text={`claude mcp add --transport http logiqdev ${server.data.mcp_url}`} iconOnly variant="ghost" size="icon-sm" aria-label="Copy Claude Code command" />
                            </div>
                            <KeyValueList
                                columns={3}
                                items={[
                                    { label: "Authentication", value: "OAuth 2.1 with PKCE · dynamic client registration" },
                                    { label: "Access token", value: `${Math.round(server.data.access_token_ttl_seconds / 60)} minutes · refresh ${server.data.refresh_token_ttl_days} days` },
                                    { label: "Scope", value: <code>{server.data.scopes.join(" ")}</code> },
                                    { label: "Protected resource metadata", value: <a className="underline-offset-2 hover:underline" href={server.data.protected_resource_metadata_url} target="_blank" rel="noreferrer">{server.data.protected_resource_metadata_url}</a> },
                                    { label: "Authorization server", value: <a className="underline-offset-2 hover:underline" href={server.data.authorization_server_metadata_url} target="_blank" rel="noreferrer">{server.data.issuer}</a> },
                                    { label: "Tools you can call", value: `${server.data.tools.length}` },
                                ]}
                            />
                            <p className="text-xs text-muted-foreground">API keys work for the REST API only; the MCP endpoint accepts OAuth tokens only.</p>
                        </div>
                    )}
                </Section>

                <Tabs value={tab} onValueChange={(v) => setFilter("tab", v)}>
                    <TabsList>
                        <TabsTrigger value="connections">Connections</TabsTrigger>
                        <TabsTrigger value="tools">Your tools{server.data ? <span className="ml-1.5 text-xs tabular text-muted-foreground">{server.data.tools.length}</span> : null}</TabsTrigger>
                        <TabsTrigger value="permissions">Tool permissions</TabsTrigger>
                    </TabsList>
                </Tabs>
                {tab === "permissions" ? (
                    <McpToolPermissionsView canManagePolicy={canManagePolicy} />
                ) : tab === "tools" ? (
                    <ToolsList tools={server.data?.tools} loading={server.isPending} error={server.error} onRetry={() => server.refetch()} search={search} setSearch={setSearch} kind={filters.kind ?? "all"} setKind={(v) => setFilter("kind", v)} />
                ) : (
                    <Connections params={params} setPage={setPage} search={search} setSearch={setSearch} filters={filters} setFilter={setFilter} canReadAll={canReadAll} />
                )}
            </div>
    );
}

function Connections({ params, setPage, search, setSearch, filters, setFilter, canReadAll }: {
    params: Record<string, unknown>; setPage: (p: number) => void; search: string; setSearch: (s: string) => void;
    filters: Record<string, string>; setFilter: (k: string, v: string) => void; canReadAll: boolean;
}) {
    const { tab: _tab, scope: scopeParam, kind: _kind, ...rest } = params as Record<string, string>;
    // Without organizations.mcp_connections.read (or on the personal page) only the caller's own connections exist.
    const scope = canReadAll ? scopeParam ?? "all" : "mine";
    const connections = useMcpConnections({ ...rest, mine: scope === "mine" });
    const revoke = useRevokeMcpConnection();
    const [revoking, setRevoking] = useState<McpConnection | null>(null);
    const revoked = filters.status === "revoked";

    const columns: DataTableColumn<McpConnection>[] = [
        {
            key: "client",
            header: "Client",
            cell: (c) => (
                <div className="flex min-w-0 items-center gap-2.5">
                    <div className="grid size-8 flex-none place-items-center rounded-md border border-border bg-secondary">
                        {c.client.logo_uri ? <img src={c.client.logo_uri} alt="" className="size-5 rounded" /> : <Sparkles className="size-4 text-muted-foreground" />}
                    </div>
                    <div className="min-w-0">
                        <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-medium text-foreground">{c.client.client_name ?? "Unnamed client"}</span>
                            {c.is_mine && <Badge variant="info">You</Badge>}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">{[c.client.software_id, c.client.software_version].filter(Boolean).join(" ") || new URL(c.client.redirect_uris[0] ?? "http://unknown").host}</div>
                    </div>
                </div>
            ),
        },
        { key: "member", header: "Acts as", hideBelow: "md", cell: (c) => <MemberAvatar person={c.member?.user} showName /> },
        { key: "connected", header: "Connected", hideBelow: "lg", cell: (c) => <span className="text-muted-foreground" title={formatDateTime(c.created_at)}>{formatRelative(c.created_at)}</span> },
        { key: "used", header: revoked ? "Disconnected" : "Last used", hideBelow: "sm", cell: (c) => {
            const at = revoked ? c.revoked_at : c.last_used_at;
            return <span className="text-muted-foreground" title={at ? formatDateTime(at) : undefined}>{at ? formatRelative(at) : "Never"}</span>;
        } },
        { key: "sessions", header: "Sessions", hideBelow: "lg", className: "tabular", cell: (c) => <span className="text-muted-foreground">{c.active_sessions}</span> },
        { key: "calls", header: "Calls (30 d)", hideBelow: "xl", className: "tabular", cell: (c) => <span className="text-muted-foreground">{c.calls_30d}</span> },
        {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            className: "w-px whitespace-nowrap",
            cell: (c) => c.can_revoke && <Button size="sm" variant="ghost" onClick={() => setRevoking(c)}><Unplug /> Disconnect</Button>,
        },
    ];

    return (
        <>
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search client…">
                {canReadAll && (
                    <Select value={scope} onValueChange={(v) => setFilter("scope", v)}>
                        <SelectTrigger className="h-8 w-full sm:w-44" aria-label="Whose connections"><SelectValue /></SelectTrigger>
                        <SelectContent>{McpConnectionScopeOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                    </Select>
                )}
                <Select value={filters.status ?? "active"} onValueChange={(v) => setFilter("status", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-40" aria-label="Status"><SelectValue /></SelectTrigger>
                    <SelectContent>{McpConnectionStatusOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </TableToolbar>
            <DataTable
                columns={columns}
                data={connections.data?.data}
                rowKey={(c) => c.id}
                loading={connections.isFetching}
                error={connections.error}
                onRetry={() => connections.refetch()}
                pagination={connections.data?.pagination}
                onPageChange={setPage}
                empty={{ icon: Plug, title: revoked ? "No disconnected clients" : "No MCP client connected", description: revoked ? undefined : "Add the MCP URL above to Claude, ChatGPT, Cursor or another MCP client and sign in when it asks." }}
            />
            <ConfirmationDialog
                isOpen={!!revoking}
                onClose={() => setRevoking(null)}
                title={`Disconnect ${revoking?.client.client_name ?? "this client"}?`}
                description={revoking?.is_mine ? "Its tokens stop working at once. Connect it again from the client to use it." : "Its tokens stop working at once. The member can connect it again from the client."}
                confirmText="Disconnect"
                variant="destructive"
                onConfirm={() => { if (revoking) revoke.mutate(revoking.id); setRevoking(null); }}
            />
        </>
    );
}

function ToolsList({ tools, loading, error, onRetry, search, setSearch, kind, setKind }: {
    tools: McpTool[] | undefined; loading: boolean; error: unknown; onRetry: () => void; search: string; setSearch: (s: string) => void; kind: string; setKind: (k: string) => void;
}) {
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const words = useMemo(() => search.trim().toLowerCase().split(/\s+/).filter(Boolean), [search]);
    const groups = useMemo(() => {
        const match = (t: McpTool) =>
            (kind === "read" ? t.read_only : kind === "write" ? !t.read_only : kind === "sensitive" ? t.sensitive : true) &&
            words.every((w) => `${t.name} ${t.description} ${t.permission}`.toLowerCase().includes(w));
        const map = new Map<string, McpTool[]>();
        for (const t of tools ?? []) {
            if (!match(t)) continue;
            const list = map.get(t.module) ?? [];
            list.push(t);
            map.set(t.module, list);
        }
        return [...map.entries()]
            .map(([module, list]) => ({ module, label: getDropdownOptionLabel(ModuleKeyOptions, module), tools: list.sort((a, b) => a.name.localeCompare(b.name)) }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [tools, words, kind]);
    const shown = groups.reduce((n, g) => n + g.tools.length, 0);
    // While searching or filtering every matching group is open; otherwise the groups the member opened.
    const filtering = words.length > 0 || kind !== "all";
    const allOpen = groups.length > 0 && groups.every((g) => expanded.has(g.module));
    const toggle = (module: string, open: boolean) => setExpanded((prev) => {
        const next = new Set(prev);
        if (open) next.add(module);
        else next.delete(module);
        return next;
    });

    return (
        <div className="space-y-3">
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search tools, descriptions or permissions…">
                <Select value={kind} onValueChange={setKind}>
                    <SelectTrigger className="h-8 w-full sm:w-40" aria-label="Filter tools"><SelectValue /></SelectTrigger>
                    <SelectContent>{McpToolKindFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                {!filtering && groups.length > 0 && (
                    <Button variant="ghost" size="sm" className="sm:ml-auto" onClick={() => setExpanded(allOpen ? new Set() : new Set(groups.map((g) => g.module)))}>
                        {allOpen ? <ChevronsDownUp /> : <ChevronsUpDown />} {allOpen ? "Collapse all" : "Expand all"}
                    </Button>
                )}
            </TableToolbar>
            {loading ? (
                <ListSkeleton rows={8} />
            ) : error ? (
                <ErrorState card error={error} onRetry={onRetry} />
            ) : groups.length === 0 ? (
                <EmptyState card icon={Sparkles} title="No tools match" description={filtering ? "Try another word or filter." : "Your permissions do not give you any MCP tools."} />
            ) : (
                <>
                    <p className="text-xs text-muted-foreground tabular">
                        {filtering ? `${shown} of ${tools?.length ?? 0} tools` : `${shown} tools`} in {groups.length} {groups.length === 1 ? "module" : "modules"}
                    </p>
                    {groups.map((g) => {
                        const reads = g.tools.filter((t) => t.read_only).length;
                        const sensitive = g.tools.filter((t) => t.sensitive).length;
                        return (
                            <CollapsibleGroup
                                key={g.module}
                                title={g.label}
                                count={g.tools.length}
                                open={filtering || expanded.has(g.module)}
                                onOpenChange={(open) => !filtering && toggle(g.module, open)}
                                meta={
                                    <span className="truncate text-xs text-muted-foreground">
                                        {[reads && `${reads} read`, g.tools.length - reads && `${g.tools.length - reads} change`, sensitive && `${sensitive} sensitive`].filter(Boolean).join(" · ")}
                                    </span>
                                }
                            >
                                {g.tools.map((t) => <ToolRow key={t.name} tool={t} />)}
                            </CollapsibleGroup>
                        );
                    })}
                </>
            )}
            <p className="text-xs text-muted-foreground">Tools follow your permissions, the modules enabled for the organization and your Tool permissions (tools set to Never are left out). Actions that change data ask the MCP client to confirm first unless you set them to Always allow; sensitive tools always ask.</p>
        </div>
    );
}

/** One tool: name, what it does (read / change / sensitive), full description and the permission it needs. */
function ToolRow({ tool: t }: { tool: McpTool }) {
    return (
        <div className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-start sm:gap-4">
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <code className="truncate text-[12.5px] text-foreground">{t.name}</code>
                    {t.read_only ? <Badge variant="neutral" className="h-4 px-1 text-[10.5px]">Read</Badge> : <Badge variant="info" className="h-4 px-1 text-[10.5px]">Change</Badge>}
                    {t.sensitive && <Badge variant="warning" className="h-4 gap-0.5 px-1 text-[10.5px]"><Lock className="size-2.5" /> Sensitive</Badge>}
                    {!t.read_only && t.mode === "ALLOW" && <Badge variant="success" className="h-4 px-1 text-[10.5px]" title="Runs without asking (Tool permissions)">Always allow</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{t.description}</p>
            </div>
            <code className="flex-none text-[11.5px] text-muted-foreground sm:max-w-[40%] sm:truncate sm:pt-0.5 sm:text-right" title="Required permission">{t.permission}</code>
        </div>
    );
}
