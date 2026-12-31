import type { AiUsageMetric } from "@/config/constants/dropdowns/admin/ai-usage.options";

/** Estimated USD: cents for normal amounts, more digits for the fractions of a cent single AI calls cost. */
export function formatUsd(n: number | null | undefined, opts: { compact?: boolean } = {}) {
    if (n === null || n === undefined) return "—";
    if (n === 0) return "$0.00";
    if (Math.abs(n) < 0.01) return `$${n.toFixed(n < 0.0001 ? 6 : 4)}`;
    // Under $1, show 3 decimal places when the cents alone would merge different values (axis ticks $0.015 vs $0.02).
    const digits = Math.abs(n) < 1 && Math.round(n * 1000) % 10 !== 0 ? 3 : 2;
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: opts.compact && n >= 10_000 ? "compact" : "standard", minimumFractionDigits: 2, maximumFractionDigits: digits }).format(n);
}

/** 1234567 → "1.2M". */
export const formatCompact = (n: number | null | undefined) =>
    n === null || n === undefined ? "—" : new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: n >= 1000 ? 1 : 0 }).format(n);

/** 830 → "830 ms", 4200 → "4.2 s". */
export const formatLatency = (ms: number | null | undefined) =>
    ms === null || ms === undefined ? "—" : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;

/** Change vs the previous period in percent; null when there is nothing to compare with. */
export const deltaPercent = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : now > 0 ? null : 0);

export const formatMetric = (metric: AiUsageMetric, n: number, compact = false) =>
    metric === "cost" ? formatUsd(n, { compact }) : compact ? formatCompact(n) : new Intl.NumberFormat("en-US").format(Math.round(n));

/**
 * Feature series colors: the four categorical chart tokens in fixed order, gray for "other". `--chart-5` (red) stays
 * out because red means "failed" on this page. Colors follow the series' rank in `series_features` for this response.
 */
export const SERIES_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"] as const;
export const OTHER_COLOR = "var(--muted-foreground)";
export const seriesColor = (key: string, index: number) => (key === "other" ? OTHER_COLOR : SERIES_COLORS[index % SERIES_COLORS.length]);

/** Shared recharts styling (theme tokens, light and dark). */
export const AXIS_TICK = { fontSize: 11, fill: "var(--muted-foreground)" } as const;
