import { useMemo, useState } from "react";
import { Lock, Plug, Sparkles, Unplug } from "lucide-react";
import { Section, KeyValueList } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { ErrorState, ListSkeleton } from "@/components/ui/states";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useListParams } from "@/hooks/use-list-params";
import { usePermission } from "@/hooks/use-permission";
import { useMcpConnections, useMcpServer, useRevokeMcpConnection } from "@/features/admin/mcp-connections/hooks/use-mcp-connections";
import type { McpConnection, McpTool } from "@/features/admin/mcp-connections/interfaces/mcp-connections.interfaces";
import { McpConnectionScopeOptions, McpConnectionStatusOptions } from "@/config/constants/dropdowns/admin/developer-form.options";
import { ModuleKeyOptions } from "@/config/constants/dropdowns/admin/module-key.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { formatDateTime, formatRelative } from "@/lib/format";

/**
 * MCP overview, shared by Admin → MCP (/admin/mcp) and Settings → MCP clients (/settings/mcp, `personal`).
 * URL state: ?tab=connections|tools&scope=all|mine&status=active|revoked&q=
 * How to connect an MCP client (OAuth 2.1 only — API keys are not accepted by /mcp), the MCP connections (OAuth grants:
 * client, member, sessions, last use) and the tools the signed-in member can call. Every member sees and disconnects
 * their own connections; everyone's needs organizations.mcp_connections.read, disconnecting anyone's .manage.
 * @api GET /mcp-connections/server · GET /mcp-connections · DELETE /mcp-connections/:id
 * @mcp organizations_mcp_connections_list
 * @audit mcp_connection.revoked
 */
export function McpOverview({ personal }: { personal?: boolean }) {
    const { params, setPage, search, setSearch, filters, setFilter } = useListParams({ filters: { tab: "connections", status: "active" } });
    const tab = filters.tab ?? "connections";
    const server = useMcpServer();
    const canReadAll = usePermission("organizations.mcp_connections.read") && !personal;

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
                    </TabsList>
                </Tabs>
                {tab === "tools" ? (
                    <ToolsList tools={server.data?.tools} loading={server.isPending} />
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
    const { tab: _tab, scope: scopeParam, ...rest } = params as Record<string, string>;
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

function ToolsList({ tools, loading }: { tools: McpTool[] | undefined; loading: boolean }) {
    const [q, setQ] = useState("");
    const rows = useMemo(() => {
        const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
        return (tools ?? []).filter((t) => words.every((w) => `${t.name} ${t.description} ${t.permission}`.toLowerCase().includes(w)));
    }, [tools, q]);
    const columns: DataTableColumn<McpTool>[] = [
        {
            key: "name",
            header: "Tool",
            cell: (t) => (
                <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-1.5">
                        <code className="truncate text-[12.5px] text-foreground">{t.name}</code>
                        {t.sensitive && <Lock className="size-3 flex-none text-warning" aria-label="Sensitive" />}
                    </div>
                    <div className="line-clamp-2 text-xs text-muted-foreground">{t.description}</div>
                </div>
            ),
        },
        { key: "module", header: "Module", hideBelow: "md", cell: (t) => <Badge variant="neutral">{getDropdownOptionLabel(ModuleKeyOptions, t.module)}</Badge> },
        { key: "permission", header: "Permission", hideBelow: "lg", cell: (t) => <code className="text-xs text-muted-foreground">{t.permission}</code> },
    ];
    return (
        <div className="space-y-3">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tools…" className="h-8 sm:max-w-xs" aria-label="Search tools" />
            <DataTable columns={columns} data={loading ? undefined : rows} rowKey={(t) => t.name} loading={loading} empty={{ icon: Sparkles, title: "No tools match" }} />
            <p className="text-xs text-muted-foreground">Tools follow your permissions and the modules enabled for the organization. Sensitive tools (lock icon) ask the MCP client to confirm before they run.</p>
        </div>
    );
}
