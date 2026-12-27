import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Section } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ProgressBar } from "@/components/ui/progress-bar";
import { useSetUsageLimits } from "@/features/admin/integrations/hooks/use-integrations";
import type { IntegrationDetail, IntegrationProviderSpec, IntegrationUsageLimitSpec } from "@/features/admin/integrations/interfaces/integrations.interfaces";
import { formatDate, formatMoney } from "@/lib/format";

const toStrings = (limits: Record<string, number> | null) => Object.fromEntries(Object.entries(limits ?? {}).map(([k, v]) => [k, String(v)]));

/** Empty = no limit; otherwise a number above 0 and at most the provider's max (the API checks the same). */
const invalid = (limit: IntegrationUsageLimitSpec, raw: string | undefined) => {
    const v = (raw ?? "").trim();
    if (!v) return false;
    const n = Number(v);
    return !Number.isFinite(n) || n <= 0 || n > limit.max;
};

/**
 * Usage limits — only for providers whose registry entry declares `usageLimits` (OpenAI, Anthropic).
 * @perm VIEW organizations.integrations.read · save organizations.integrations.manage
 * @api PUT /integrations/:id/usage-limits { usage_limits: { monthly_spend_limit_usd: number | null } } · spend from GET /integrations/:id → this_month
 * @audit integration.usage_limits_changed (limit values only)
 * @states no limit · under 80% · 80%+ (warning) · reached (danger: AI features paused until the 1st of next month, UTC) · disconnected (read-only)
 */
export function IntegrationUsageLimits({ row, spec, canManage }: { row: IntegrationDetail; spec: IntegrationProviderSpec; canManage: boolean }) {
    const save = useSetUsageLimits();
    const [values, setValues] = useState<Record<string, string>>(() => toStrings(row.usage_limits));
    const editable = canManage && row.status !== "DISCONNECTED";

    // Loaded once per integration; afterwards the inputs are the source of truth (refreshes never overwrite typing).
    useEffect(() => {
        setValues(toStrings(row.usage_limits));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [row.id]);

    const stored = toStrings(row.usage_limits);
    const dirty = spec.usageLimits.some((l) => (values[l.key] ?? "").trim() !== (stored[l.key] ?? ""));
    const hasError = spec.usageLimits.some((l) => invalid(l, values[l.key]));
    const since = new Date(row.this_month.since);
    const resetsOn = new Date(Date.UTC(since.getUTCFullYear(), since.getUTCMonth() + 1, 1));

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const usage_limits = Object.fromEntries(spec.usageLimits.map((l) => [l.key, (values[l.key] ?? "").trim() ? Number(values[l.key]) : null]));
        save.mutate({ id: row.id, usage_limits }, { onSuccess: (r) => setValues(toStrings(r.usage_limits)) });
    };

    return (
        <Section title="Usage limits" description={`Limits reset on the 1st of each month (UTC). Spend is estimated from token counts and list prices, so your ${spec.label} bill may differ slightly.`}>
            <form onSubmit={submit} className="space-y-4 rounded-lg border border-border bg-card p-4">
                {spec.usageLimits.map((l) => {
                    const limit = row.usage_limits?.[l.key] ?? null;
                    const spent = row.this_month.cost_usd;
                    const pct = limit ? (spent / limit) * 100 : 0;
                    const reached = limit !== null && pct >= 100;
                    const error = invalid(l, values[l.key]);
                    return (
                        <div key={l.key} className="grid gap-4 md:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor={`l-${l.key}`}>{l.label} (USD)</Label>
                                <Input
                                    id={`l-${l.key}`}
                                    type="number"
                                    inputMode="decimal"
                                    min={0.01}
                                    max={l.max}
                                    step={0.01}
                                    placeholder="No limit"
                                    disabled={!editable}
                                    aria-invalid={error || undefined}
                                    value={values[l.key] ?? ""}
                                    onChange={(e) => setValues((v) => ({ ...v, [l.key]: e.target.value }))}
                                />
                                {error ? <p className="text-xs text-danger">Enter an amount above 0 and at most {formatMoney(l.max, "USD")}, or leave it empty for no limit.</p> : l.help && <p className="text-xs text-muted-foreground">{l.help}</p>}
                            </div>
                            <div className="space-y-2">
                                <div className="text-xs text-muted-foreground">This month (since {formatDate(since)})</div>
                                <div className="text-sm text-foreground">
                                    <span className="font-medium tabular">{formatMoney(spent, "USD")}</span>
                                    {limit !== null ? <span className="text-muted-foreground"> of {formatMoney(limit, "USD")} ({Math.round(pct)}%)</span> : <span className="text-muted-foreground"> · no limit set</span>}
                                </div>
                                {limit !== null && <ProgressBar value={pct} tone={reached ? "danger" : pct >= 80 ? "warning" : "default"} />}
                                {reached && (
                                    <div className="flex items-start gap-2 rounded-md border border-danger/40 bg-danger-soft p-2.5 text-[13px] text-danger">
                                        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                                        <span>Limit reached. AI features using this connection are paused until {formatDate(resetsOn)}. Raise or remove the limit to resume now.</span>
                                    </div>
                                )}
                                <div className="text-xs text-muted-foreground">{row.this_month.requests.toLocaleString()} requests this month</div>
                            </div>
                        </div>
                    );
                })}
                {editable && (
                    <div className="flex justify-end">
                        <Button type="submit" loading={save.isPending} disabled={!dirty || hasError}>Save limits</Button>
                    </div>
                )}
            </form>
        </Section>
    );
}
