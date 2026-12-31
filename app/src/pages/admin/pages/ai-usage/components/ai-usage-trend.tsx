import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipProps } from "recharts";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AiUsageMetricOptions, type AiUsageMetric } from "@/config/constants/dropdowns/admin/ai-usage.options";
import type { AiUsageOverview } from "@/features/admin/ai-usage/interfaces/ai-usage.interfaces";
import { formatDate } from "@/lib/format";
import { AXIS_TICK, formatCompact, formatMetric, seriesColor } from "./ai-usage-format";

const metricKey = { cost: "cost_usd", calls: "calls", tokens: "tokens" } as const;

/** Bucket "2026-12-31T14:00" (already in the chosen time zone) → axis / tooltip label. */
const bucketDate = (b: string) => new Date(b);
const bucketLabel = (b: string, hourly: boolean) => formatDate(bucketDate(b), hourly ? "HH:mm" : "d MMM");
const bucketTitle = (b: string, hourly: boolean) => formatDate(bucketDate(b), hourly ? "EEE d MMM, HH:mm" : "EEEE d MMM yyyy");

interface Row { bucket: string; label: string; total: number; [feature: string]: number | string }

function TrendTooltip({ active, payload, metric, hourly, names }: TooltipProps<number, string> & { metric: AiUsageMetric; hourly: boolean; names: Record<string, string> }) {
    if (!active || !payload?.length) return null;
    const row = payload[0].payload as Row;
    const items = payload.filter((p) => Number(p.value) > 0).sort((a, b) => Number(b.value) - Number(a.value));
    return (
        <div className="min-w-48 rounded-lg border border-border bg-popover p-2.5 text-xs text-popover-foreground shadow-md">
            <div className="mb-1.5 text-muted-foreground">{bucketTitle(row.bucket, hourly)}</div>
            <div className="mb-1.5 flex items-baseline justify-between gap-4 font-medium"><span>Total</span><span className="tabular">{formatMetric(metric, row.total)}</span></div>
            {items.length === 0 ? <div className="text-muted-foreground">No AI calls</div> : items.map((p) => (
                <div key={String(p.dataKey)} className="flex items-center justify-between gap-4 py-0.5">
                    <span className="flex min-w-0 items-center gap-1.5"><span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} /><span className="truncate">{names[String(p.dataKey)] ?? String(p.dataKey)}</span></span>
                    <span className="tabular">{formatMetric(metric, Number(p.value))}</span>
                </div>
            ))}
        </div>
    );
}

/**
 * Usage over time, stacked by feature (the biggest features, then "Other"), as spend, calls or tokens.
 * One measure per chart (no second axis): switching the measure redraws the same bands.
 * @data overview.series · overview.series_features · overview.catalog
 * @ui hover crosshair + tooltip (total and per feature) · legend with direct names · light/dark chart tokens
 */
export function AiUsageTrend({ data, onPickFeature }: { data: AiUsageOverview; onPickFeature: (feature: string) => void }) {
    const hasCost = data.totals.cost_usd > 0;
    const [metric, setMetric] = useState<AiUsageMetric>(hasCost ? "cost" : "calls");
    const hourly = data.range.bucket === "hour";
    const names = useMemo<Record<string, string>>(() => ({ ...Object.fromEntries(data.catalog.map((c) => [c.feature, c.label])), other: "Other features" }), [data.catalog]);
    const keys = data.series_features;
    const rows = useMemo<Row[]>(() => data.series.map((s) => {
        const row: Row = { bucket: s.bucket, label: bucketLabel(s.bucket, hourly), total: Number(s[metricKey[metric]]) };
        for (const k of keys) row[k] = s.features[k]?.[metricKey[metric]] ?? 0;
        return row;
    }), [data.series, keys, metric, hourly]);

    return (
        <div className="rounded-2xl border border-border-soft bg-card p-4">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-sm font-semibold text-foreground">Usage over time</h2>
                    <p className="text-xs text-muted-foreground">{hourly ? "Per hour" : "Per day"}, by feature · time zone {data.range.tz}</p>
                </div>
                <Tabs value={metric} onValueChange={(v) => setMetric(v as AiUsageMetric)}>
                    <TabsList aria-label="Measure">
                        {AiUsageMetricOptions.map((o) => <TabsTrigger key={o.id} value={o.id}>{o.label}</TabsTrigger>)}
                    </TabsList>
                </Tabs>
            </div>
            <div className="h-72 w-full" role="img" aria-label={`AI ${metric} per ${hourly ? "hour" : "day"} by feature`}>
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                        <defs>
                            {keys.map((k, i) => (
                                <linearGradient key={k} id={`ai-trend-${i}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor={seriesColor(k, i)} stopOpacity={0.45} />
                                    <stop offset="100%" stopColor={seriesColor(k, i)} stopOpacity={0.08} />
                                </linearGradient>
                            ))}
                        </defs>
                        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} minTickGap={28} />
                        <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => formatMetric(metric, v, true)} allowDecimals={metric === "cost"} />
                        <Tooltip cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }} content={<TrendTooltip metric={metric} hourly={hourly} names={names} />} />
                        {keys.map((k, i) => (
                            <Area key={k} type="monotone" dataKey={k} name={names[k] ?? k} stackId="1" stroke={seriesColor(k, i)} strokeWidth={2} fill={`url(#ai-trend-${i})`} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} isAnimationActive={false} />
                        ))}
                    </AreaChart>
                </ResponsiveContainer>
            </div>
            {keys.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
                    {keys.map((k, i) => (
                        <button
                            key={k}
                            type="button"
                            disabled={k === "other"}
                            onClick={() => onPickFeature(k)}
                            className="flex items-center gap-1.5 rounded text-xs text-muted-foreground transition-colors enabled:hover:text-foreground disabled:cursor-default"
                            title={k === "other" ? undefined : "Show only this feature"}
                        >
                            <span className="h-0.5 w-4 rounded-full" style={{ background: seriesColor(k, i) }} />
                            {names[k] ?? k}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/**
 * Reliability per bucket: succeeded calls with failed (danger) and spend-limit blocked (warning) on top.
 * @data overview.series
 */
export function AiUsageReliability({ data }: { data: AiUsageOverview }) {
    const hourly = data.range.bucket === "hour";
    const rows = data.series.map((s) => ({ bucket: s.bucket, label: bucketLabel(s.bucket, hourly), ok: s.calls - s.failed - s.blocked, failed: s.failed, blocked: s.blocked }));
    const parts = [
        { key: "ok", label: "Succeeded", color: "var(--chart-1)" },
        { key: "failed", label: "Failed", color: "var(--danger)" },
        { key: "blocked", label: "Blocked", color: "var(--warning)" },
    ] as const;
    return (
        <div className="rounded-2xl border border-border-soft bg-card p-4">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h2 className="text-sm font-semibold text-foreground">Calls and failures</h2>
                    <p className="text-xs text-muted-foreground">Failed = provider error · Blocked = monthly spend limit reached</p>
                </div>
                <div className="flex gap-3 text-xs text-muted-foreground" aria-hidden>
                    {parts.map((p) => <span key={p.key} className="flex items-center gap-1.5"><span className="size-2 rounded-sm" style={{ background: p.color }} />{p.label}</span>)}
                </div>
            </div>
            <div className="h-40 w-full" role="img" aria-label="Calls per period with failures">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rows} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barCategoryGap={rows.length > 60 ? 1 : 3}>
                        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} minTickGap={28} />
                        <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={56} allowDecimals={false} tickFormatter={(v: number) => formatCompact(v)} />
                        <Tooltip
                            cursor={{ fill: "var(--accent)" }}
                            contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--popover-foreground)" }}
                            labelFormatter={(_l, p) => (p?.[0] ? bucketTitle(String((p[0].payload as { bucket: string }).bucket), hourly) : "")}
                        />
                        {parts.map((p, i) => <Bar key={p.key} dataKey={p.key} name={p.label} stackId="c" fill={p.color} radius={i === parts.length - 1 ? [3, 3, 0, 0] : 0} isAnimationActive={false} />)}
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
