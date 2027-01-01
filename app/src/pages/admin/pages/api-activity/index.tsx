import { useState } from "react";
import { Link } from "react-router-dom";
import { Activity, Bot, Check, KeyRound, Sparkles, User, X } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useListParams } from "@/hooks/use-list-params";
import { usePermission } from "@/hooks/use-permission";
import { useApiCalls, useConfirmApiCall, useRejectApiCall } from "@/features/admin/api-activity/hooks/use-api-activity";
import type { ApiCall } from "@/features/admin/api-activity/interfaces/api-activity.interfaces";
import { ApiCallActorFilterOptions, ApiCallChannelFilterOptions, ApiCallChannelFormOptions, ApiCallStatusFilterOptions } from "@/config/constants/dropdowns/admin/developer-form.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { formatDateTime, formatRelative, personName } from "@/lib/format";
import { toast } from "@/hooks/use-toast";
import { ApiCallStatusBadge } from "@/pages/admin/components/status-badges";
import { Routes } from "@/routes/routes";

const caller = (c: ApiCall) => c.service_account?.name ?? (c.actor_member ? personName(c.actor_member) : c.scim_token ? `SCIM · ${c.scim_token.name}` : "Unknown");

/** Icon of the credential behind a call: service account, API key or a member (OAuth MCP client / user token). */
function CallerIcon({ call }: { call: ApiCall }) {
    const Icon = call.service_account ? Bot : call.api_key ? KeyRound : User;
    return <Icon className="size-4 flex-none text-muted-foreground" aria-hidden />;
}

/**
 * Agent & API activity — /admin/api-activity?channel=MCP|API&status=&actor=&q=
 * Every call made outside the web app: MCP tool calls (OAuth-connected MCP clients, automation service accounts) and
 * REST requests (API keys, service account keys, user tokens used from scripts). Sensitive agent calls wait here for a
 * person to confirm them. MCP connections themselves are on /admin/mcp.
 * @perm VIEW organizations.api_activity.read · confirm / reject also needs the tool's own permission (checked by the API)
 * @api GET /api-activity · POST /api-activity/:id/confirm (runs as the original caller) · POST /api-activity/:id/reject
 * @mcp organizations_api_activity_list
 */
export default function ApiActivityPage() {
    const { params, setPage, search, setSearch, filters, setFilter } = useListParams();
    const calls = useApiCalls(params);
    const confirm = useConfirmApiCall();
    const reject = useRejectApiCall();
    const canSeeMcp = usePermission("organizations.mcp_connections.read");
    const [deciding, setDeciding] = useState<{ kind: "confirm" | "reject"; call: ApiCall } | null>(null);
    const channel = filters.channel ?? "all";

    const decide = () => {
        if (!deciding) return;
        // Confirming runs the tool, so it waits for the result (the row shows it; a failed run is toasted as destructive).
        if (deciding.kind === "confirm")
            confirm.mutate(deciding.call.id, {
                onSuccess: (res) => { if (res.call.status !== "SUCCEEDED") toast({ variant: "destructive", title: "Confirmed, but the tool failed" }); setDeciding(null); },
            });
        // Rejecting is optimistic: the row shows Rejected at once.
        else { reject.mutate(deciding.call.id); setDeciding(null); }
    };

    const columns: DataTableColumn<ApiCall>[] = [
        {
            key: "operation",
            header: "Call",
            cell: (c) => (
                <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-2">
                        <Badge variant={c.channel === "API" ? "info" : "violet"} className="flex-none">{getDropdownOptionLabel(ApiCallChannelFormOptions, c.channel)}</Badge>
                        <code className="truncate text-[12.5px] text-foreground">{c.operation}</code>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">
                        {Object.entries(c.input_summary ?? {}).filter(([k]) => k.endsWith("id")).map(([k, v]) => `${k}: ${String(v).slice(0, 8)}`).join(" · ") || c.permission_key || "—"}
                    </div>
                </div>
            ),
        },
        {
            key: "caller",
            header: "Caller",
            hideBelow: "md",
            cell: (c) => (
                <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-1.5">
                        <CallerIcon call={c} />
                        <span className="truncate">{caller(c)}</span>
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                        {[c.api_key && `key ${c.api_key.key_prefix}…`, c.client_name && `via ${c.client_name}`].filter(Boolean).join(" · ") || "—"}
                    </div>
                </div>
            ),
        },
        { key: "when", header: "When", hideBelow: "sm", cell: (c) => <span className="text-muted-foreground" title={formatDateTime(c.created_at)}>{formatRelative(c.created_at)}</span> },
        { key: "duration", header: "Duration", hideBelow: "xl", className: "tabular", cell: (c) => <span className="text-muted-foreground">{c.duration_ms !== null ? `${c.duration_ms} ms` : "—"}</span> },
        {
            key: "status",
            header: "Status",
            cell: (c) => (
                <div className="space-y-0.5">
                    <ApiCallStatusBadge status={c.status} />
                    {c.confirmed_by && <div className="text-xs text-muted-foreground">by {personName(c.confirmed_by)}</div>}
                    {c.error_code && <div className="text-xs text-danger">{c.error_code}</div>}
                </div>
            ),
        },
        {
            key: "decide",
            header: <span className="sr-only">Decide</span>,
            className: "w-px whitespace-nowrap",
            cell: (c) =>
                c.status === "AWAITING_CONFIRMATION" && c.can_decide && (
                    <div className="flex gap-1">
                        <Button size="sm" onClick={() => setDeciding({ kind: "confirm", call: c })}><Check /> Confirm</Button>
                        <Button size="sm" variant="ghost" aria-label="Reject" onClick={() => setDeciding({ kind: "reject", call: c })}><X /></Button>
                    </div>
                ),
        },
    ];

    const last24h = calls.data?.last_24h;
    return (
        <Page width="wide">
            <PageHeader
                title="Agent & API activity"
                description="Every call made outside the app's own screens: MCP tool calls from AI agents and the in-app AI assistant, and REST requests from API keys, service accounts and scripts. Sensitive agent calls wait here for a person to confirm them."
                actions={canSeeMcp && <Button variant="outline" asChild><Link to={Routes.admin.mcp}><Sparkles /> MCP connections</Link></Button>}
            />
            {!!calls.data?.awaiting_confirmation && filters.status !== "AWAITING_CONFIRMATION" && (
                <Alert className="mb-4">
                    <Sparkles className="size-4" />
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                        {calls.data.awaiting_confirmation} call{calls.data.awaiting_confirmation > 1 ? "s are" : " is"} waiting for confirmation.
                        <Button size="sm" variant="outline" onClick={() => setFilter("status", "AWAITING_CONFIRMATION")}>Review</Button>
                    </AlertDescription>
                </Alert>
            )}
            <Tabs value={channel} onValueChange={(v) => setFilter("channel", v)} className="mb-3">
                <TabsList aria-label="Filter by channel">
                    {ApiCallChannelFilterOptions.map((o) => (
                        <TabsTrigger key={o.id} value={o.id}>
                            {o.id === "all" ? "All" : o.label}
                            {o.id !== "all" && last24h && <span className="ml-1.5 text-xs tabular text-muted-foreground" title="Calls in the last 24 hours">{last24h[o.id]}</span>}
                        </TabsTrigger>
                    ))}
                </TabsList>
            </Tabs>
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search tool, route or client…">
                <Select value={filters.actor ?? "all"} onValueChange={(v) => setFilter("actor", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-56" aria-label="Filter by caller"><SelectValue /></SelectTrigger>
                    <SelectContent>{ApiCallActorFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={filters.status ?? "all"} onValueChange={(v) => setFilter("status", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-52" aria-label="Filter by status"><SelectValue /></SelectTrigger>
                    <SelectContent>{ApiCallStatusFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </TableToolbar>
            <DataTable
                columns={columns}
                data={calls.data?.data}
                rowKey={(c) => c.id}
                loading={calls.isFetching}
                error={calls.error}
                onRetry={() => calls.refetch()}
                pagination={calls.data?.pagination}
                onPageChange={setPage}
                empty={{
                    icon: Activity,
                    title: Object.keys(filters).length || search ? "No calls match" : "No calls yet",
                    description: "Calls appear here when an MCP client (connected with OAuth) uses a tool, or when an API key, service account or script calls the REST API.",
                }}
            />
            <ConfirmationDialog
                isOpen={!!deciding}
                onClose={() => setDeciding(null)}
                title={deciding?.kind === "confirm" ? `Run ${deciding.call.operation}?` : `Reject ${deciding?.call.operation}?`}
                description={deciding?.kind === "confirm" ? `It runs now as ${caller(deciding.call)}, with that caller's permissions — not yours.` : "The agent is told the call was rejected. Nothing runs."}
                confirmText={deciding?.kind === "confirm" ? "Confirm and run" : "Reject"}
                variant={deciding?.kind === "confirm" ? "default" : "destructive"}
                isLoading={confirm.isPending}
                onConfirm={decide}
            />
        </Page>
    );
}
