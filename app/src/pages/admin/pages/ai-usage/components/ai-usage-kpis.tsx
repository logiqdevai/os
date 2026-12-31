import type { ReactNode } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, CircleCheck, Coins, Gauge, Minus, Users, type LucideIcon } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import type { AiUsageOverview } from "@/features/admin/ai-usage/interfaces/ai-usage.interfaces";
import { cn } from "@/lib/utils";
import { deltaPercent, formatCompact, formatLatency, formatUsd } from "./ai-usage-format";

/**
 * Trend chip vs the previous period. `goodWhenDown`: for cost, failures and latency a fall is good news (green),
 * for calls a rise is neutral, so it stays gray.
 */
function Delta({ now, before, goodWhenDown, neutral }: { now: number; before: number; goodWhenDown?: boolean; neutral?: boolean }) {
    const d = deltaPercent(now, before);
    if (d === null) return <span className="text-xs text-muted-foreground">new this period</span>;
    const flat = Math.abs(d) < 0.5;
    const up = d > 0;
    const good = goodWhenDown ? !up : up;
    const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
    return (
        <span
            className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium tabular",
                flat || neutral ? "bg-secondary text-muted-foreground" : good ? "bg-success-soft text-success" : "bg-danger-soft text-danger")}
            title="Compared with the previous period of the same length"
        >
            <Icon className="size-3" aria-hidden />
            {flat ? "0%" : `${Math.abs(d) >= 1000 ? ">999" : Math.abs(d).toFixed(Math.abs(d) < 10 ? 1 : 0)}%`}
        </span>
    );
}

function Tile({ label, icon: Icon, value, hint, delta, className }: { label: string; icon: LucideIcon; value: ReactNode; hint?: ReactNode; delta?: ReactNode; className?: string }) {
    return (
        <div className={cn("flex flex-col rounded-2xl border border-border-soft bg-card p-4", className)}>
            <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-foreground">{label}</span>
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-secondary text-muted-foreground"><Icon className="size-4" aria-hidden /></span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight text-foreground tabular">{value}</span>
                {delta}
            </div>
            {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
        </div>
    );
}

/**
 * Headline numbers: the spend hero (with a cost sparkline and the token split) and four KPI tiles, each compared with
 * the previous period of the same length.
 * @data overview.totals · overview.previous · overview.series
 */
export function AiUsageKpis({ data }: { data: AiUsageOverview }) {
    const t = data.totals;
    const p = data.previous;
    const tokens = t.input_tokens + t.output_tokens + t.cache_read_tokens + t.cache_write_tokens;
    const prevTokens = p.input_tokens + p.output_tokens + p.cache_read_tokens + p.cache_write_tokens;
    const successRate = t.calls ? (t.succeeded / t.calls) * 100 : null;
    const prevSuccess = p.calls ? (p.succeeded / p.calls) * 100 : null;
    const split = [
        { key: "input", label: "Input", value: t.input_tokens, color: "var(--chart-1)" },
        { key: "output", label: "Output", value: t.output_tokens, color: "var(--chart-3)" },
        { key: "cache", label: "Cache", value: t.cache_read_tokens + t.cache_write_tokens, color: "var(--chart-2)" },
    ].filter((s) => s.value > 0);
    const perCall = t.priced_calls ? t.cost_usd / t.priced_calls : null;

    return (
        <div className="grid gap-3 lg:grid-cols-12">
            {/* Spend hero */}
            <div className="relative overflow-hidden rounded-2xl border border-border-soft bg-card p-5 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[13px] font-medium text-foreground">
                        <span className="grid size-8 place-items-center rounded-xl bg-primary/10 text-primary"><Coins className="size-4" aria-hidden /></span>
                        Estimated spend
                    </span>
                    <Delta now={t.cost_usd} before={p.cost_usd} goodWhenDown />
                </div>
                <div className="mt-3 text-4xl font-semibold tracking-tight text-foreground tabular">{formatUsd(t.cost_usd)}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                    {formatUsd(p.cost_usd)} the period before · {perCall === null ? "no priced calls" : `${formatUsd(perCall)} per call`}
                    {t.priced_calls < t.calls && t.calls > 0 && ` · ${formatCompact(t.calls - t.priced_calls)} ${t.calls - t.priced_calls === 1 ? "call" : "calls"} without a known price`}
                </div>
                <div className="mt-3 h-16 w-full" aria-hidden>
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data.series} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="ai-spend-fill" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.28} />
                                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <Area type="monotone" dataKey="cost_usd" stroke="var(--chart-1)" strokeWidth={2} fill="url(#ai-spend-fill)" isAnimationActive={false} />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
                {tokens > 0 && (
                    <div className="mt-3">
                        <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label={split.map((s) => `${s.label} ${formatCompact(s.value)} tokens`).join(", ")}>
                            {split.map((s) => <div key={s.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(s.value / tokens) * 100}%`, background: s.color }} />)}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            {split.map((s) => (
                                <span key={s.key} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: s.color }} />{s.label} <span className="tabular text-foreground">{formatCompact(s.value)}</span></span>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-2 gap-3 lg:col-span-7">
                <Tile label="AI calls" icon={Activity} value={formatCompact(t.calls)} delta={<Delta now={t.calls} before={p.calls} neutral />} hint={`${formatCompact(tokens)} tokens · ${formatCompact(prevTokens)} before`} />
                <Tile
                    label="Success rate"
                    icon={CircleCheck}
                    value={successRate === null ? "—" : `${successRate.toFixed(successRate >= 99.95 || successRate < 10 ? 0 : 1)}%`}
                    delta={successRate !== null && prevSuccess !== null ? <Delta now={100 - successRate} before={100 - prevSuccess} goodWhenDown /> : undefined}
                    hint={t.failed || t.blocked ? <span>{t.failed > 0 && <span className="text-danger">{formatCompact(t.failed)} failed</span>}{t.failed > 0 && t.blocked > 0 && " · "}{t.blocked > 0 && <span className="text-warning">{formatCompact(t.blocked)} blocked by a spend limit</span>}</span> : "No failed calls"}
                />
                <Tile label="Latency" icon={Gauge} value={formatLatency(t.p95_latency_ms)} delta={t.p95_latency_ms !== null && p.p95_latency_ms !== null ? <Delta now={t.p95_latency_ms} before={p.p95_latency_ms} goodWhenDown /> : undefined} hint={`95th percentile · average ${formatLatency(t.avg_latency_ms)}`} />
                <Tile label="People using AI" icon={Users} value={formatCompact(t.members)} delta={<Delta now={t.members} before={p.members} neutral />} hint={t.members ? "Members who made AI calls" : "Only background work so far"} />
            </div>
        </div>
    );
}
