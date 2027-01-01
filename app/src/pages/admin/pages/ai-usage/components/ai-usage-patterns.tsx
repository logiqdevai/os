import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link } from "react-router-dom";
import { AlertTriangle, Lightbulb, TrendingDown, TrendingUp, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip as UiTooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AiProviderOptions, WeekdayShortOptions } from "@/config/constants/dropdowns/admin/ai-usage.options";
import type { AiUsageOverview } from "@/features/admin/ai-usage/interfaces/ai-usage.interfaces";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { cn } from "@/lib/utils";
import { AXIS_TICK, deltaPercent, formatCompact, formatLatency, formatUsd } from "./ai-usage-format";
import { Panel } from "./ai-usage-breakdowns";
import { Routes } from "@/routes/routes";

/** Monday-first week, Postgres dow numbers. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const HOURS = Array.from({ length: 24 }, (_, h) => h);

/**
 * When AI is used: calls by weekday × hour in the page's time zone. Sequential, one hue (chart-1) light → dark by
 * opacity, so the same scale reads in light and dark themes; empty cells keep the neutral surface.
 * @data overview.heatmap · overview.range.tz
 */
export function UsageHeatmap({ data }: { data: AiUsageOverview }) {
    const grid = new Map(data.heatmap.map((c) => [`${c.dow}:${c.hour}`, c.calls]));
    const max = Math.max(...data.heatmap.map((c) => c.calls), 0);
    const busiest = data.heatmap.reduce<{ dow: number; hour: number; calls: number } | null>((b, c) => (!b || c.calls > b.calls ? c : b), null);
    const day = (dow: number) => getDropdownOptionLabel(WeekdayShortOptions, String(dow));
    return (
        <Panel
            title="When AI is used"
            description={busiest ? `Busiest: ${day(busiest.dow)} ${String(busiest.hour).padStart(2, "0")}:00 (${data.range.tz})` : `Calls by weekday and hour (${data.range.tz})`}
            className="lg:col-span-2"
        >
            <div className="overflow-x-auto px-4 pb-4">
                <div className="grid min-w-[560px] gap-[3px]" style={{ gridTemplateColumns: "32px repeat(24, minmax(0, 1fr))" }} role="img" aria-label="Heatmap of AI calls by weekday and hour">
                    <span />
                    {HOURS.map((h) => <span key={h} className="text-center text-[10px] tabular text-muted-foreground">{h % 3 === 0 ? String(h).padStart(2, "0") : ""}</span>)}
                    {WEEK.map((dow) => (
                        <div key={dow} className="contents">
                            <span className="self-center text-[11px] text-muted-foreground">{day(dow)}</span>
                            {HOURS.map((h) => {
                                const calls = grid.get(`${dow}:${h}`) ?? 0;
                                const level = max ? calls / max : 0;
                                return (
                                    <UiTooltip key={h} delayDuration={0}>
                                        <TooltipTrigger asChild>
                                            <span
                                                className="aspect-square min-h-3 rounded-[3px] border border-border-soft"
                                                style={calls ? { background: "var(--chart-1)", opacity: 0.18 + level * 0.82, borderColor: "transparent" } : { background: "var(--secondary)" }}
                                            />
                                        </TooltipTrigger>
                                        <TooltipContent>{day(dow)} {String(h).padStart(2, "0")}:00 · {formatCompact(calls)} call{calls === 1 ? "" : "s"}</TooltipContent>
                                    </UiTooltip>
                                );
                            })}
                        </div>
                    ))}
                </div>
                <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground" aria-hidden>
                    Fewer
                    {[0.18, 0.4, 0.6, 0.8, 1].map((o) => <span key={o} className="size-3 rounded-[3px]" style={{ background: "var(--chart-1)", opacity: o }} />)}
                    More
                </div>
            </div>
        </Panel>
    );
}

/**
 * How long succeeded calls take, in latency bands.
 * @data overview.latency · overview.totals.avg_latency_ms · p95_latency_ms
 */
export function LatencyHistogram({ data }: { data: AiUsageOverview }) {
    const rows = data.latency.map((l, i) => {
        const prev = i === 0 ? 0 : data.latency[i - 1].le_ms ?? 0;
        return { label: l.le_ms === null ? `> ${prev / 1000} s` : l.le_ms < 1000 ? `≤ ${l.le_ms} ms` : `≤ ${l.le_ms / 1000} s`, calls: l.calls };
    });
    return (
        <Panel title="Response time" description={`Average ${formatLatency(data.totals.avg_latency_ms)} · 95% under ${formatLatency(data.totals.p95_latency_ms)}`}>
            {!rows.some((r) => r.calls > 0) ? <p className="px-4 pb-4 text-[13px] text-muted-foreground">No response times in this period. Calls filled in from before tracking started have none.</p> : (
            <div className="h-52 w-full px-2 pb-3" role="img" aria-label="Distribution of AI response times">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap={6}>
                        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="label" tick={{ ...AXIS_TICK, fontSize: 10 }} tickLine={false} axisLine={false} interval={0} />
                        <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={40} allowDecimals={false} tickFormatter={(v: number) => formatCompact(v)} />
                        <Tooltip cursor={{ fill: "var(--accent)" }} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--popover-foreground)" }} formatter={(v: number) => [formatCompact(v), "Calls"]} />
                        <Bar dataKey="calls" fill="var(--chart-3)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                </ResponsiveContainer>
            </div>
            )}
        </Panel>
    );
}

/**
 * Each AI connection's month-to-date spend against its monthly limit, with the month-end projection marked on the
 * bar. Over-limit projections are called out (warning) so an admin can raise the limit before calls get blocked.
 * @data overview.spend_limits · @route /admin/integrations/:id (set the limit there)
 */
export function SpendLimits({ data, canManage }: { data: AiUsageOverview; canManage: boolean }) {
    if (!data.spend_limits.length) return null;
    return (
        <Panel title="This month" description="Spend per AI connection since the 1st (UTC), what the monthly limit counts.">
            <ul className="space-y-4 px-4 pb-4">
                {data.spend_limits.map((c) => {
                    const limit = c.monthly_limit_usd;
                    const scale = Math.max(limit ?? 0, c.projected_month_usd, c.month_to_date_usd) || 1;
                    const used = limit ? (c.month_to_date_usd / limit) * 100 : null;
                    const over = limit !== null && c.projected_month_usd > limit;
                    const tone = used !== null && used >= 100 ? "var(--danger)" : used !== null && used >= 80 ? "var(--warning)" : "var(--chart-1)";
                    return (
                        <li key={c.connection_id}>
                            <div className="flex items-center justify-between gap-2">
                                <span className="flex min-w-0 items-center gap-2">
                                    {canManage ? <Link to={Routes.admin.integration(c.connection_id)} className="truncate text-[13px] font-medium text-foreground hover:underline">{c.name}</Link> : <span className="truncate text-[13px] font-medium text-foreground">{c.name}</span>}
                                    <Badge variant="neutral" className="shrink-0">{getDropdownOptionLabel(AiProviderOptions, c.provider)}</Badge>
                                    {c.is_default && <Badge variant="secondary" className="shrink-0">Default</Badge>}
                                </span>
                                <span className="shrink-0 text-[13px] tabular text-foreground">{formatUsd(c.month_to_date_usd)}{limit !== null && <span className="text-muted-foreground"> / {formatUsd(limit)}</span>}</span>
                            </div>
                            <div className="relative mt-2 h-2 rounded-full bg-secondary">
                                <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min((c.month_to_date_usd / scale) * 100, 100)}%`, background: tone }} />
                                {/* Projection marker */}
                                <span className="absolute -top-1 h-4 w-0.5 rounded-full bg-foreground/60" style={{ left: `calc(${Math.min((c.projected_month_usd / scale) * 100, 100)}% - 1px)` }} title={`Projected ${formatUsd(c.projected_month_usd)} by the end of the month`} />
                                {limit !== null && <span className="absolute -top-1 h-4 w-0.5 rounded-full bg-danger" style={{ left: `calc(${Math.min((limit / scale) * 100, 100)}% - 1px)` }} title={`Limit ${formatUsd(limit)}`} />}
                            </div>
                            <div className={cn("mt-1.5 flex items-center gap-1 text-xs", over ? "text-warning" : "text-muted-foreground")}>
                                {over && <AlertTriangle className="size-3.5" aria-hidden />}
                                {formatCompact(c.month_to_date_requests)} calls · projected {formatUsd(c.projected_month_usd)} by month end
                                {limit === null ? " · no limit set" : over ? " · above the limit" : used !== null ? ` · ${used.toFixed(0)}% of the limit used` : ""}
                            </div>
                        </li>
                    );
                })}
            </ul>
        </Panel>
    );
}

/**
 * Plain-language observations computed from the numbers on the page (trend, concentration, cache savings, failures,
 * busiest model). Nothing is generated by an AI.
 * @data overview (totals, previous, features, models, errors)
 */
export function Insights({ data }: { data: AiUsageOverview }) {
    const t = data.totals;
    const items: { icon: typeof Lightbulb; tone: "info" | "success" | "warning" | "danger"; text: string }[] = [];
    const spendDelta = deltaPercent(t.cost_usd, data.previous.cost_usd);
    if (t.cost_usd > 0 && spendDelta !== null && Math.abs(spendDelta) >= 10) {
        items.push({ icon: spendDelta > 0 ? TrendingUp : TrendingDown, tone: spendDelta > 0 ? "warning" : "success", text: `Spend is ${spendDelta > 0 ? "up" : "down"} ${Math.abs(spendDelta).toFixed(0)}% on the previous period (${formatUsd(data.previous.cost_usd)} → ${formatUsd(t.cost_usd)}).` });
    }
    const topFeature = data.features[0];
    if (topFeature && t.cost_usd > 0 && topFeature.cost_usd / t.cost_usd >= 0.3) {
        items.push({ icon: Lightbulb, tone: "info", text: `${topFeature.label} accounts for ${((topFeature.cost_usd / t.cost_usd) * 100).toFixed(0)}% of spend.` });
    }
    const cacheBase = t.input_tokens + t.cache_read_tokens;
    if (t.cache_read_tokens > 0 && cacheBase > 0) {
        items.push({ icon: Zap, tone: "success", text: `${((t.cache_read_tokens / cacheBase) * 100).toFixed(0)}% of input tokens came from the prompt cache, which providers bill at a fraction of the price.` });
    }
    const failed = t.failed + t.blocked;
    if (failed > 0 && t.calls > 0) {
        const worst = [...data.features].sort((a, b) => b.failed + b.blocked - (a.failed + a.blocked))[0];
        items.push({ icon: AlertTriangle, tone: failed / t.calls >= 0.05 ? "danger" : "warning", text: `${((failed / t.calls) * 100).toFixed(1)}% of calls did not succeed${worst ? `, most in ${worst.label}` : ""}.${t.blocked ? ` ${formatCompact(t.blocked)} were blocked by a spend limit.` : ""}` });
    }
    const topModel = data.models[0];
    if (topModel && data.models.length > 1 && t.cost_usd > 0 && topModel.cost_usd / t.cost_usd >= 0.5) {
        items.push({ icon: Lightbulb, tone: "info", text: `${topModel.model} (${getDropdownOptionLabel(AiProviderOptions, topModel.provider)}) drives ${((topModel.cost_usd / t.cost_usd) * 100).toFixed(0)}% of spend.` });
    }
    if (!items.length) return null;
    const toneClass = { info: "bg-info-soft text-info", success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning", danger: "bg-danger-soft text-danger" } as const;
    return (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {items.slice(0, 4).map((i, n) => (
                <div key={n} className="flex items-start gap-3 rounded-2xl border border-border-soft bg-card p-3.5">
                    <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", toneClass[i.tone])}><i.icon className="size-4" aria-hidden /></span>
                    <p className="text-[13px] leading-snug text-foreground">{i.text}</p>
                </div>
            ))}
        </div>
    );
}
