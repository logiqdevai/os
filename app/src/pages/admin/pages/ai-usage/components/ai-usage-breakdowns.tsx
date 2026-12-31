import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Ban, Bot, ChevronRight, Cog, KeyRound } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Badge } from "@/components/ui/badge";
import { PersonAvatarImage } from "@/components/ui/member-avatar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CHANNEL_ICONS } from "@/components/ui/channel-badge";
import { AccessChannelFormOptions } from "@/config/constants/dropdowns/shared/access-channel.options";
import { ModuleKeyOptions } from "@/config/constants/dropdowns/admin/module-key.options";
import { AiOperationOptions, AiProviderOptions, AiUsageRecordTypeOptions } from "@/config/constants/dropdowns/admin/ai-usage.options";
import type { AiUsageOverview } from "@/features/admin/ai-usage/interfaces/ai-usage.interfaces";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { formatRelative, personName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatCompact, formatLatency, formatUsd, OTHER_COLOR, SERIES_COLORS } from "./ai-usage-format";

/** Card with a title row (shared by every breakdown panel). */
export function Panel({ title, description, actions, children, className }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section className={cn("flex min-w-0 flex-col rounded-2xl border border-border-soft bg-card", className)}>
            <div className="flex items-start justify-between gap-3 px-4 pb-2 pt-4">
                <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-foreground">{title}</h2>
                    {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
                </div>
                {actions}
            </div>
            <div className="min-w-0 flex-1">{children}</div>
        </section>
    );
}

/** Thin proportional bar (share of the biggest row); text never sits on the color. */
function ShareBar({ value, max, color = "var(--chart-1)" }: { value: number; max: number; color?: string }) {
    return (
        <div className="h-1.5 w-full rounded-full bg-secondary">
            <div className="h-1.5 rounded-full" style={{ width: `${max > 0 ? Math.max((value / max) * 100, value > 0 ? 2 : 0) : 0}%`, background: color }} />
        </div>
    );
}

const moduleLabel = (m: string | null) => (m ? getDropdownOptionLabel(ModuleKeyOptions, m) : "AI assistant");

/**
 * Feature leaderboard: spend, calls, tokens, latency and failure rate per AI feature, with a share bar. A row filters
 * the whole page to that feature.
 * @data overview.features
 */
export function FeatureTable({ data, onPick }: { data: AiUsageOverview; onPick: (feature: string) => void }) {
    const byCost = data.totals.cost_usd > 0;
    const max = Math.max(...data.features.map((f) => (byCost ? f.cost_usd : f.calls)), 0);
    return (
        <Panel title="Features" description="Where AI is used. Select a feature to focus the page on it." className="lg:col-span-2">
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="pl-4">Feature</TableHead>
                            <TableHead className="text-right">Calls</TableHead>
                            <TableHead className="hidden text-right md:table-cell">Tokens</TableHead>
                            <TableHead className="hidden text-right lg:table-cell">p95 latency</TableHead>
                            <TableHead className="hidden text-right sm:table-cell">Failed</TableHead>
                            <TableHead className="pr-4 text-right">Spend</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {data.features.map((f) => {
                            const failRate = f.calls ? ((f.failed + f.blocked) / f.calls) * 100 : 0;
                            return (
                                <TableRow key={f.feature} className="cursor-pointer" onClick={() => onPick(f.feature)} title={f.description}>
                                    <TableCell className="pl-4">
                                        <div className="min-w-44">
                                            <div className="flex items-baseline justify-between gap-2">
                                                <span className="truncate text-[13px] font-medium text-foreground">{f.label}</span>
                                                <span className="shrink-0 text-xs text-muted-foreground">{moduleLabel(f.module)}</span>
                                            </div>
                                            <div className="mt-1.5"><ShareBar value={byCost ? f.cost_usd : f.calls} max={max} /></div>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right tabular">{formatCompact(f.calls)}</TableCell>
                                    <TableCell className="hidden text-right tabular md:table-cell">{formatCompact(f.tokens)}</TableCell>
                                    <TableCell className="hidden text-right tabular lg:table-cell">{formatLatency(f.p95_latency_ms)}</TableCell>
                                    <TableCell className={cn("hidden text-right tabular sm:table-cell", failRate >= 5 ? "text-danger" : "text-muted-foreground")}>{f.failed + f.blocked ? `${failRate.toFixed(failRate < 10 ? 1 : 0)}%` : "—"}</TableCell>
                                    <TableCell className="pr-4 text-right font-medium tabular">{formatUsd(f.cost_usd)}</TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </div>
        </Panel>
    );
}

/**
 * Spend (or calls when nothing is priced) by app as a donut, biggest four apps colored, the rest gray.
 * @data overview.modules
 */
export function AppDonut({ data, onPick }: { data: AiUsageOverview; onPick: (module: string) => void }) {
    const byCost = data.totals.cost_usd > 0;
    const rows = data.modules.map((m) => ({ key: m.module ?? "PLATFORM", label: moduleLabel(m.module), value: byCost ? m.cost_usd : m.calls }));
    const top = rows.slice(0, SERIES_COLORS.length);
    const rest = rows.slice(SERIES_COLORS.length).reduce((s, r) => s + r.value, 0);
    const slices = [...top.map((r, i) => ({ ...r, color: SERIES_COLORS[i] })), ...(rest > 0 ? [{ key: "other", label: "Other apps", value: rest, color: OTHER_COLOR }] : [])];
    const total = slices.reduce((s, r) => s + r.value, 0);
    return (
        <Panel title="By app" description={byCost ? "Share of spend" : "Share of calls"}>
            <div className="flex flex-col items-center gap-4 px-4 pb-4 sm:flex-row lg:flex-col xl:flex-row">
                <div className="relative size-40 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie data={slices} dataKey="value" nameKey="label" innerRadius="68%" outerRadius="100%" paddingAngle={slices.length > 1 ? 2 : 0} stroke="var(--card)" strokeWidth={2} isAnimationActive={false}>
                                {slices.map((s) => <Cell key={s.key} fill={s.color} />)}
                            </Pie>
                            <Tooltip
                                contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--popover-foreground)" }}
                                formatter={(v: number) => (byCost ? formatUsd(v) : formatCompact(v))}
                            />
                        </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                        <div>
                            <div className="text-lg font-semibold tabular text-foreground">{byCost ? formatUsd(total, { compact: true }) : formatCompact(total)}</div>
                            <div className="text-[11px] text-muted-foreground">{rows.length} app{rows.length === 1 ? "" : "s"}</div>
                        </div>
                    </div>
                </div>
                <ul className="w-full min-w-0 space-y-1.5">
                    {slices.map((s) => (
                        <li key={s.key}>
                            <button type="button" disabled={s.key === "other"} onClick={() => onPick(s.key)} className="flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left text-[13px] enabled:hover:bg-accent disabled:cursor-default">
                                <span className="flex min-w-0 items-center gap-2"><span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} /><span className="truncate text-foreground">{s.label}</span></span>
                                <span className="shrink-0 tabular text-muted-foreground">{total ? `${((s.value / total) * 100).toFixed(0)}%` : "—"}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        </Panel>
    );
}

/**
 * Models: calls, input / output tokens, cache share, average latency and spend per provider model.
 * @data overview.models
 */
export function ModelTable({ data, onPick }: { data: AiUsageOverview; onPick: (model: string) => void }) {
    return (
        <Panel title="Models" description="Cache = share of input tokens served from the provider's prompt cache." className="lg:col-span-2">
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="pl-4">Model</TableHead>
                            <TableHead className="text-right">Calls</TableHead>
                            <TableHead className="hidden text-right sm:table-cell">Input</TableHead>
                            <TableHead className="hidden text-right sm:table-cell">Output</TableHead>
                            <TableHead className="hidden text-right md:table-cell">Cache</TableHead>
                            <TableHead className="hidden text-right lg:table-cell">Avg latency</TableHead>
                            <TableHead className="pr-4 text-right">Spend</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {data.models.map((m) => {
                            const cache = m.input_tokens + m.cache_read_tokens > 0 ? (m.cache_read_tokens / (m.input_tokens + m.cache_read_tokens)) * 100 : null;
                            return (
                                <TableRow key={`${m.provider}:${m.model}`} className="cursor-pointer" onClick={() => onPick(m.model)}>
                                    <TableCell className="pl-4">
                                        <div className="flex min-w-0 items-center gap-2">
                                            <Badge variant={m.provider === "ANTHROPIC" ? "warning" : m.provider === "TYPESAFE" ? "violet" : "info"} className="shrink-0">{getDropdownOptionLabel(AiProviderOptions, m.provider)}</Badge>
                                            <code className="truncate text-[12.5px] text-foreground">{m.model}</code>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right tabular">{formatCompact(m.calls)}{m.failed > 0 && <span className="ml-1 text-xs text-danger">({m.failed})</span>}</TableCell>
                                    <TableCell className="hidden text-right tabular sm:table-cell">{formatCompact(m.input_tokens)}</TableCell>
                                    <TableCell className="hidden text-right tabular sm:table-cell">{formatCompact(m.output_tokens)}</TableCell>
                                    <TableCell className="hidden text-right tabular text-muted-foreground md:table-cell">{cache === null ? "—" : `${cache.toFixed(0)}%`}</TableCell>
                                    <TableCell className="hidden text-right tabular text-muted-foreground lg:table-cell">{formatLatency(m.avg_latency_ms)}</TableCell>
                                    <TableCell className="pr-4 text-right font-medium tabular">{formatUsd(m.cost_usd)}</TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </div>
        </Panel>
    );
}

/**
 * Channels (app, API, MCP, assistant tools, automation, background) and operation kinds.
 * @data overview.channels · overview.operations
 */
export function ChannelList({ data, onPick }: { data: AiUsageOverview; onPick: (channel: string) => void }) {
    const max = Math.max(...data.channels.map((c) => c.calls), 0);
    const opMax = Math.max(...data.operations.map((o) => o.calls), 0);
    return (
        <Panel title="How AI is reached" description="Channel of the request behind each call, and the kind of call.">
            <ul className="space-y-2.5 px-4">
                {data.channels.map((c) => {
                    const Icon = CHANNEL_ICONS[c.channel] ?? Cog;
                    return (
                        <li key={c.channel}>
                            <button type="button" onClick={() => onPick(c.channel)} className="w-full rounded text-left hover:opacity-80">
                                <div className="flex items-center justify-between gap-2 text-[13px]">
                                    <span className="flex items-center gap-2 text-foreground"><Icon className="size-3.5 text-muted-foreground" aria-hidden />{getDropdownOptionLabel(AccessChannelFormOptions, c.channel)}</span>
                                    <span className="tabular text-muted-foreground">{formatCompact(c.calls)} · {formatUsd(c.cost_usd)}</span>
                                </div>
                                <div className="mt-1"><ShareBar value={c.calls} max={max} color="var(--chart-3)" /></div>
                            </button>
                        </li>
                    );
                })}
            </ul>
            <div className="mx-4 my-3 border-t border-border-soft" />
            <ul className="space-y-2.5 px-4 pb-4">
                {data.operations.map((o) => (
                    <li key={o.operation}>
                        <div className="flex items-center justify-between gap-2 text-[13px]">
                            <span className="text-foreground">{getDropdownOptionLabel(AiOperationOptions, o.operation)}</span>
                            <span className="tabular text-muted-foreground">{formatCompact(o.calls)}</span>
                        </div>
                        <div className="mt-1"><ShareBar value={o.calls} max={opMax} color="var(--chart-2)" /></div>
                    </li>
                ))}
            </ul>
        </Panel>
    );
}

/**
 * People and agents: who spends the most AI (members, service accounts, API keys, background work), with their most
 * used feature. A member row filters the page to that member.
 * @data overview.actors
 */
export function ActorBoard({ data, onPickMember }: { data: AiUsageOverview; onPickMember: (membershipId: string) => void }) {
    const names = Object.fromEntries(data.catalog.map((c) => [c.feature, c.label]));
    const byCost = data.totals.cost_usd > 0;
    const max = Math.max(...data.actors.map((a) => (byCost ? a.cost_usd : a.calls)), 0);
    return (
        <Panel title="People & agents" description="Who the calls were made for.">
            <ul className="divide-y divide-border-soft">
                {data.actors.map((a, i) => {
                    const name = a.kind === "member" ? personName(a.person) : a.kind === "service_account" ? a.service_account?.name ?? "Service account" : a.kind === "api_key" ? a.api_key?.name ?? "API key" : "Background work";
                    const sub = [a.top_feature && `mostly ${names[a.top_feature] ?? a.top_feature}`, `active ${formatRelative(a.last_at)}`].filter(Boolean).join(" · ");
                    const Icon = a.kind === "service_account" ? Bot : a.kind === "api_key" ? KeyRound : Cog;
                    const body = (
                        <div className="flex items-center gap-3 px-4 py-2.5">
                            <span className="w-4 shrink-0 text-right text-xs tabular text-muted-foreground">{i + 1}</span>
                            {a.kind === "member" ? <PersonAvatarImage person={a.person} size="md" /> : <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground"><Icon className="size-4" aria-hidden /></span>}
                            <div className="min-w-0 flex-1">
                                <div className="flex items-baseline justify-between gap-2">
                                    <span className="truncate text-[13px] font-medium text-foreground">{name}</span>
                                    <span className="shrink-0 text-[13px] font-medium tabular text-foreground">{byCost ? formatUsd(a.cost_usd) : formatCompact(a.calls)}</span>
                                </div>
                                <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                                    <span className="truncate">{sub}</span>
                                    <span className="shrink-0 tabular">{formatCompact(a.calls)} {a.calls === 1 ? "call" : "calls"}</span>
                                </div>
                                <div className="mt-1"><ShareBar value={byCost ? a.cost_usd : a.calls} max={max} color="var(--chart-2)" /></div>
                            </div>
                        </div>
                    );
                    return (
                        <li key={`${a.kind}:${a.membership_id ?? a.service_account?.id ?? a.api_key?.id ?? "system"}`}>
                            {a.kind === "member" && a.membership_id ? <button type="button" className="w-full text-left hover:bg-accent" onClick={() => onPickMember(a.membership_id!)}>{body}</button> : body}
                        </li>
                    );
                })}
            </ul>
        </Panel>
    );
}

/** Link to the record an AI call was about (plain text when the type has no page). */
export function RecordLink({ type, id, label, className }: { type: string; id: string; label: string | null; className?: string }) {
    const def = AiUsageRecordTypeOptions.find((o) => o.id === type);
    const text = label || `${def?.label ?? type} ${id.slice(0, 8)}`;
    if (!def?.path) return <span className={cn("truncate", className)}>{text}</span>;
    return <Link to={def.path(id)} className={cn("truncate text-foreground underline-offset-2 hover:underline", className)} onClick={(e) => e.stopPropagation()}>{text}</Link>;
}

/**
 * Records that used the most AI in the period (a long proposal, a busy support conversation, a workflow).
 * @data overview.top_records
 */
export function TopRecords({ data }: { data: AiUsageOverview }) {
    const names = Object.fromEntries(data.catalog.map((c) => [c.feature, c.label]));
    return (
        <Panel title="Top records" description="The records that used the most AI.">
            {data.top_records.length === 0 ? <p className="px-4 pb-4 text-[13px] text-muted-foreground">No calls were linked to a record in this period.</p> : (
                <ul className="divide-y divide-border-soft">
                    {data.top_records.map((r) => (
                        <li key={`${r.type}:${r.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5">
                            <div className="min-w-0">
                                <RecordLink type={r.type} id={r.id} label={r.label} className="block text-[13px] font-medium" />
                                <div className="truncate text-xs text-muted-foreground">{getDropdownOptionLabel(AiUsageRecordTypeOptions, r.type)} · {names[r.feature] ?? r.feature} · {formatCompact(r.calls)} {r.calls === 1 ? "call" : "calls"}</div>
                            </div>
                            <div className="shrink-0 text-right">
                                <div className="text-[13px] font-medium tabular text-foreground">{formatUsd(r.cost_usd)}</div>
                                <div className="text-xs tabular text-muted-foreground">{formatCompact(r.tokens)} tokens</div>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </Panel>
    );
}

/**
 * Most frequent failures and spend-limit blocks, with the feature that hit them most.
 * @data overview.errors
 */
export function ErrorList({ data, onOpen }: { data: AiUsageOverview; onOpen: () => void }) {
    const names = Object.fromEntries(data.catalog.map((c) => [c.feature, c.label]));
    return (
        <Panel
            title="Errors"
            description="Provider errors and calls the spend limit refused."
            actions={data.errors.length > 0 && <button type="button" onClick={onOpen} className="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground">See calls <ChevronRight className="size-3.5" /></button>}
        >
            {data.errors.length === 0 ? <p className="px-4 pb-4 text-[13px] text-muted-foreground">No failed calls in this period.</p> : (
                <ul className="divide-y divide-border-soft">
                    {data.errors.map((e, i) => {
                        const Icon = e.status === "BLOCKED" ? Ban : AlertTriangle;
                        return (
                            <li key={i} className="flex items-start gap-3 px-4 py-2.5">
                                <Icon className={cn("mt-0.5 size-4 shrink-0", e.status === "BLOCKED" ? "text-warning" : "text-danger")} aria-label={e.status === "BLOCKED" ? "Blocked" : "Failed"} />
                                <div className="min-w-0 flex-1">
                                    <div className="line-clamp-2 text-[13px] text-foreground">{e.message}</div>
                                    <div className="text-xs text-muted-foreground">{names[e.feature] ?? e.feature} · last {formatRelative(e.last_at)}</div>
                                </div>
                                <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs tabular text-muted-foreground">×{formatCompact(e.count)}</span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </Panel>
    );
}
