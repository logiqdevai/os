import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Ban, Bot, CheckCircle2, Cog, KeyRound, Sparkles } from "lucide-react";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { PersonAvatarImage } from "@/components/ui/member-avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CHANNEL_ICONS } from "@/components/ui/channel-badge";
import { KeyValueList } from "@/components/ui/page";
import { AccessChannelFormOptions } from "@/config/constants/dropdowns/shared/access-channel.options";
import { ModuleKeyOptions } from "@/config/constants/dropdowns/admin/module-key.options";
import { AiOperationOptions, AiProviderOptions, AiUsageRecordTypeOptions, AiUsageStatusFilterOptions, AiUsageStatusFormOptions } from "@/config/constants/dropdowns/admin/ai-usage.options";
import { useAiUsageEvents } from "@/features/admin/ai-usage/hooks/use-ai-usage";
import type { AiUsageEvent } from "@/features/admin/ai-usage/interfaces/ai-usage.interfaces";
import { usePermission } from "@/hooks/use-permission";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { formatDateTime, formatRelative, personName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatCompact, formatLatency, formatUsd } from "./ai-usage-format";
import { RecordLink } from "./ai-usage-breakdowns";
import { Routes } from "@/routes/routes";

function StatusIcon({ status }: { status: AiUsageEvent["status"] }) {
    const label = getDropdownOptionLabel(AiUsageStatusFormOptions, status);
    if (status === "FAILED") return <AlertTriangle className="size-4 shrink-0 text-danger" aria-label={label} />;
    if (status === "BLOCKED") return <Ban className="size-4 shrink-0 text-warning" aria-label={label} />;
    return <CheckCircle2 className="size-4 shrink-0 text-success" aria-label={label} />;
}

const who = (e: AiUsageEvent) =>
    e.actor_member ? personName(e.actor_member) : e.service_account?.name ?? e.api_key?.name ?? (e.channel === "AUTOMATION" ? "Automation" : "Background work");

function Who({ e }: { e: AiUsageEvent }) {
    const Icon = e.service_account ? Bot : e.api_key ? KeyRound : Cog;
    return (
        <div className="flex min-w-0 items-center gap-2">
            {e.actor_member ? <PersonAvatarImage person={e.actor_member} size="sm" /> : <span className="grid size-6 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground"><Icon className="size-3.5" aria-hidden /></span>}
            <span className="truncate">{who(e)}</span>
        </div>
    );
}

const tokensOf = (e: AiUsageEvent) => e.input_tokens + e.output_tokens + e.cache_read_tokens + e.cache_write_tokens;

/**
 * Every AI call, newest first, with the page's period and filters; a row opens the call's details.
 * Filters here: outcome and free-text search (model, feature, MCP tool, error). URL-synced with the rest of the page.
 * @api GET /ai-usage/events · @mcp organizations_ai_usage_events_list
 * @states loading skeleton · error · empty (no calls for the filters)
 */
export function AiUsageCalls({ params, search, setSearch, status, setStatus, setPage }: {
    params: Record<string, unknown>;
    search: string;
    setSearch: (v: string) => void;
    status: string;
    setStatus: (v: string) => void;
    setPage: (p: number) => void;
}) {
    const events = useAiUsageEvents(params);
    const [open, setOpen] = useState<AiUsageEvent | null>(null);

    const columns: DataTableColumn<AiUsageEvent>[] = [
        {
            key: "feature",
            header: "Call",
            cell: (e) => (
                <div className="flex min-w-0 items-start gap-2.5">
                    <StatusIcon status={e.status} />
                    <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-foreground">{e.feature_label}</div>
                        <div className="truncate text-xs text-muted-foreground">
                            {e.record ? <RecordLink {...e.record} className="text-muted-foreground" /> : e.module ? getDropdownOptionLabel(ModuleKeyOptions, e.module) : "AI assistant"}
                            {e.error_message && <span className="text-danger"> · {e.error_message}</span>}
                        </div>
                    </div>
                </div>
            ),
        },
        { key: "who", header: "For", hideBelow: "md", cell: (e) => <Who e={e} /> },
        {
            key: "model",
            header: "Model",
            hideBelow: "lg",
            cell: (e) => (
                <div className="min-w-0">
                    <code className="block truncate text-[12px] text-foreground">{e.model}</code>
                    <span className="text-xs text-muted-foreground">{getDropdownOptionLabel(AiProviderOptions, e.provider)}</span>
                </div>
            ),
        },
        {
            key: "channel",
            header: "Channel",
            hideBelow: "xl",
            cell: (e) => {
                const Icon = CHANNEL_ICONS[e.channel] ?? Cog;
                return <span className="flex items-center gap-1.5 text-muted-foreground"><Icon className="size-3.5" aria-hidden />{getDropdownOptionLabel(AccessChannelFormOptions, e.channel)}</span>;
            },
        },
        { key: "tokens", header: "Tokens", hideBelow: "sm", className: "text-right tabular", headerClassName: "text-right", cell: (e) => <span className="text-muted-foreground">{tokensOf(e) ? formatCompact(tokensOf(e)) : "—"}</span> },
        { key: "latency", header: "Time", hideBelow: "lg", className: "text-right tabular", headerClassName: "text-right", cell: (e) => <span className="text-muted-foreground">{formatLatency(e.latency_ms)}</span> },
        { key: "cost", header: "Cost", className: "text-right tabular", headerClassName: "text-right", cell: (e) => <span className="font-medium text-foreground">{e.cost_usd === null ? "—" : formatUsd(e.cost_usd)}</span> },
        { key: "when", header: "When", hideBelow: "sm", className: "whitespace-nowrap", cell: (e) => <span className="text-muted-foreground" title={formatDateTime(e.created_at)}>{formatRelative(e.created_at)}</span> },
    ];

    return (
        <>
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search feature, model, tool or error…">
                <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger className="h-8 w-full sm:w-52" aria-label="Filter by outcome"><SelectValue /></SelectTrigger>
                    <SelectContent>{AiUsageStatusFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </TableToolbar>
            <DataTable
                columns={columns}
                data={events.data?.data}
                rowKey={(e) => e.id}
                loading={events.isLoading}
                error={events.error}
                onRetry={() => events.refetch()}
                pagination={events.data?.pagination}
                onPageChange={setPage}
                onRowClick={setOpen}
                empty={{ icon: Sparkles, title: "No AI calls", description: "No calls match the period and filters." }}
            />
            <CallSheet call={open} onClose={() => setOpen(null)} />
        </>
    );
}

/**
 * One call in full: outcome and error, feature, record, who / channel / MCP tool / automation run, provider, model,
 * connection, token breakdown, cost and latency. Never the prompt or answer (not stored).
 * @perm links: Agent & API activity (organizations.api_activity.read), integration (organizations.integrations.read)
 */
function CallSheet({ call, onClose }: { call: AiUsageEvent | null; onClose: () => void }) {
    const canSeeActivity = usePermission("organizations.api_activity.read");
    const canSeeIntegrations = usePermission("organizations.integrations.read");
    const e = call;
    const tokens = e ? [
        { label: "Input", value: e.input_tokens, color: "var(--chart-1)" },
        { label: "Output", value: e.output_tokens, color: "var(--chart-3)" },
        { label: "Cache read", value: e.cache_read_tokens, color: "var(--chart-2)" },
        { label: "Cache write", value: e.cache_write_tokens, color: "var(--chart-4)" },
    ] : [];
    const total = tokens.reduce((s, t) => s + t.value, 0);
    return (
        <Sheet open={!!e} onOpenChange={(o) => !o && onClose()}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
                {e && (
                    <>
                        <SheetHeader>
                            <SheetTitle className="flex items-center gap-2"><StatusIcon status={e.status} />{e.feature_label}</SheetTitle>
                            <SheetDescription>{formatDateTime(e.created_at)} · {getDropdownOptionLabel(AiUsageStatusFormOptions, e.status)}</SheetDescription>
                        </SheetHeader>
                        <div className="space-y-5 px-4 pb-6">
                            {e.error_message && (
                                <div className={cn("rounded-lg p-3 text-[13px]", e.status === "BLOCKED" ? "bg-warning-soft text-warning" : "bg-danger-soft text-danger")}>{e.error_message}</div>
                            )}
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { label: "Cost", value: e.cost_usd === null ? "—" : formatUsd(e.cost_usd), hint: e.cost_usd === null ? "Price unknown" : "Estimated" },
                                    { label: "Tokens", value: formatCompact(total), hint: `${formatCompact(e.output_tokens)} out` },
                                    { label: "Time", value: formatLatency(e.latency_ms), hint: getDropdownOptionLabel(AiOperationOptions, e.operation) },
                                ].map((s) => (
                                    <div key={s.label} className="rounded-xl border border-border-soft bg-card p-3">
                                        <div className="text-xs text-muted-foreground">{s.label}</div>
                                        <div className="mt-0.5 text-lg font-semibold tabular text-foreground">{s.value}</div>
                                        <div className="text-[11px] text-muted-foreground">{s.hint}</div>
                                    </div>
                                ))}
                            </div>
                            {total > 0 && (
                                <div>
                                    <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
                                        {tokens.filter((t) => t.value > 0).map((t) => <div key={t.label} style={{ width: `${(t.value / total) * 100}%`, background: t.color }} />)}
                                    </div>
                                    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                                        {tokens.map((t) => (
                                            <div key={t.label} className="flex items-center justify-between gap-2 text-muted-foreground">
                                                <span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: t.color }} />{t.label}</span>
                                                <span className="tabular text-foreground">{t.value.toLocaleString()}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <KeyValueList
                                columns={1}
                                items={[
                                    { label: "Feature", value: <span>{e.feature_label} <code className="ml-1 text-xs text-muted-foreground">{e.feature}</code></span> },
                                    { label: "App", value: e.module ? getDropdownOptionLabel(ModuleKeyOptions, e.module) : "AI assistant" },
                                    { label: "Record", value: e.record ? <span>{getDropdownOptionLabel(AiUsageRecordTypeOptions, e.record.type)} · <RecordLink {...e.record} /></span> : "—" },
                                    { label: "Made for", value: <Who e={e} /> },
                                    { label: "Channel", value: getDropdownOptionLabel(AccessChannelFormOptions, e.channel) },
                                    ...(e.mcp_tool ? [{ label: "Tool", value: <span className="flex flex-wrap items-center gap-2"><code className="text-xs">{e.mcp_tool}</code>{canSeeActivity && e.api_call_id && <Link to={Routes.admin.apiActivity} className="text-xs text-muted-foreground underline-offset-2 hover:underline">Agent & API activity</Link>}</span> }] : []),
                                    ...(e.automation_run_id ? [{ label: "Automation run", value: <Link to={Routes.automation.run(e.automation_run_id)} className="underline-offset-2 hover:underline">Open run</Link> }] : []),
                                    { label: "Model", value: <span className="flex flex-wrap items-center gap-2"><Badge variant="neutral">{getDropdownOptionLabel(AiProviderOptions, e.provider)}</Badge><code className="text-xs">{e.model}</code></span> },
                                    { label: "Connection", value: e.connection ? (canSeeIntegrations ? <Link to={Routes.admin.integration(e.connection.id)} className="underline-offset-2 hover:underline">{e.connection.name}</Link> : e.connection.name) : "—" },
                                ]}
                            />
                            <p className="text-xs text-muted-foreground">Prompts and answers are never stored here, only the numbers of the call.</p>
                        </div>
                    </>
                )}
            </SheetContent>
        </Sheet>
    );
}
