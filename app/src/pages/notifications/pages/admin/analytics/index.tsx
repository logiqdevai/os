import { useMemo, useState } from "react";
import { BellRing, CheckCheck, Clock, MousePointerClick } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/states";
import { formatDate, formatMinutes, formatNumber, formatPercent } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import {
    ModuleFilterOptions, ModuleLabelOptions, NotificationChannelOptions, SkipReasonOptions,
} from "@/config/constants/dropdowns/notifications/notification.options";
import { useNotificationAnalytics } from "@/features/notifications/hooks/use-notification-keywords";
import { LastDaysOptions } from "@/config/constants/dropdowns/shared/period.options";
import { isoDate } from "@/lib/datetime-input";

/** Two series, fixed order: chart-1 = created, chart-2 = read (theme tokens, selected per light / dark theme). */
const SERIES = [
    { key: "created", label: "Sent", color: "var(--chart-1)" },
    { key: "read", label: "Read", color: "var(--chart-2)" },
] as const;

/**
 * /notifications/admin/analytics — how notifications perform (14 §16): volume, in-app read rate and time to read,
 * delivery / open / click rates per channel, why deliveries were skipped, and the noisiest event types and modules.
 * Counts and rates only — no content, no recipients (that is the Delivery log, notifications.audit.read).
 * @perm notifications.analytics.read · @api GET /notification-analytics?from&to&module · @mcp notifications_analytics_read
 * @states loading · error · empty (nothing sent in the period) · truncated daily series
 */
export default function NotificationAnalyticsPage() {
    const [days, setDays] = useState("30");
    const [module, setModule] = useState("all");
    const params = useMemo(() => {
        const to = new Date();
        const from = new Date(to.getTime() - (Number(days) - 1) * 86_400_000);
        return { from: isoDate(from), to: isoDate(to), ...(module !== "all" && { module }) };
    }, [days, module]);
    const q = useNotificationAnalytics(params);

    const filters = (
        <div className="flex flex-wrap items-center gap-2">
            <Select value={days} onValueChange={setDays}>
                <SelectTrigger className="w-40" aria-label="Period"><SelectValue /></SelectTrigger>
                <SelectContent>{LastDaysOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={module} onValueChange={setModule}>
                <SelectTrigger className="w-44" aria-label="Module"><SelectValue /></SelectTrigger>
                <SelectContent>{ModuleFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
        </div>
    );

    if (q.isLoading) return <PageSkeleton />;
    const header = <PageHeader title="Notification analytics" description="How notifications are delivered, read and acted on." actions={filters} />;
    if (q.error || !q.data) return <Page>{header}<ErrorState error={q.error} onRetry={() => q.refetch()} /></Page>;
    const a = q.data;
    const t = a.totals;

    return (
        <Page>
            {header}
            <div className="space-y-8">
                <StatGrid>
                    <StatCard label="Notifications" value={formatNumber(t.notifications)} hint={`${formatNumber(t.recipients)} people reached`} icon={BellRing} />
                    <StatCard label="Read rate" value={formatPercent(t.read_rate, 1)} hint={`${formatNumber(t.read)} read in the app`} icon={CheckCheck} tone="success" />
                    <StatCard label="Time to read" value={t.median_minutes_to_read === null ? "—" : formatMinutes(t.median_minutes_to_read)} hint="Median, in the app" icon={Clock} tone="info" />
                    <StatCard label="Acted on" value={formatNumber(t.actioned)} hint="Approve, reply and other actions" icon={MousePointerClick} />
                </StatGrid>

                {!t.notifications ? (
                    <EmptyState title="Nothing sent in this period" description="Analytics appear once notifications are sent." />
                ) : (
                    <>
                        <Section title="Per day" description={a.truncated ? "Very busy period: the daily series covers the most recent notifications only." : undefined}>
                            <div className="rounded-lg border border-border bg-card p-4">
                                <div className="mb-3 flex items-center gap-4 text-xs text-muted-foreground" aria-hidden>
                                    {SERIES.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded-full" style={{ background: s.color }} />{s.label}</span>)}
                                </div>
                                <div className="h-56 w-full" role="img" aria-label="Notifications sent and read per day">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={a.daily.map((d) => ({ ...d, label: formatDate(d.date, "d MMM") }))} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                                            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                                            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} minTickGap={24} />
                                            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} width={40} />
                                            <Tooltip
                                                cursor={{ stroke: "var(--border)" }}
                                                contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--popover-foreground)" }}
                                                labelStyle={{ color: "var(--muted-foreground)" }}
                                            />
                                            {SERIES.map((s) => <Line key={s.key} type="linear" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} />)}
                                        </LineChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </Section>

                        <Section title="Channels" description="Delivery rate = sent ÷ (sent + failed). Opens and clicks are counted where the channel reports them.">
                            <div className="overflow-x-auto rounded-lg border border-border bg-card">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Channel</TableHead>
                                            <TableHead className="text-right">Planned</TableHead>
                                            <TableHead className="text-right">Sent</TableHead>
                                            <TableHead className="text-right">Failed</TableHead>
                                            <TableHead className="text-right">Skipped</TableHead>
                                            <TableHead className="text-right">In digest</TableHead>
                                            <TableHead className="text-right">Delivery</TableHead>
                                            <TableHead className="text-right">Opened</TableHead>
                                            <TableHead className="text-right">Clicked</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {a.channels.map((c) => (
                                            <TableRow key={c.channel}>
                                                <TableCell className="font-medium">{getDropdownOptionLabel(NotificationChannelOptions, c.channel)}</TableCell>
                                                <TableCell className="text-right tabular">{formatNumber(c.planned)}</TableCell>
                                                <TableCell className="text-right tabular">{formatNumber(c.sent)}</TableCell>
                                                <TableCell className={c.failed ? "text-right tabular text-danger" : "text-right tabular"}>{formatNumber(c.failed)}</TableCell>
                                                <TableCell className="text-right tabular">{formatNumber(c.skipped)}</TableCell>
                                                <TableCell className="text-right tabular">{formatNumber(c.digested)}</TableCell>
                                                <TableCell className="text-right tabular">{formatPercent(c.delivery_rate, 1)}</TableCell>
                                                <TableCell className="text-right tabular">{formatPercent(c.open_rate, 1)}</TableCell>
                                                <TableCell className="text-right tabular">{formatPercent(c.click_rate, 1)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </Section>

                        <div className="grid gap-8 lg:grid-cols-2">
                            <Section title="Top events" description="The event types that send the most.">
                                <RankTable
                                    rows={a.event_types.map((e) => ({ id: e.event_key, label: e.name, sub: getDropdownOptionLabel(ModuleLabelOptions, e.module), count: e.count, rate: e.read_rate }))}
                                    empty="No events in this period."
                                />
                            </Section>
                            <Section title="By module">
                                <RankTable rows={a.modules.map((m) => ({ id: m.module, label: getDropdownOptionLabel(ModuleLabelOptions, m.module), count: m.count, rate: m.read_rate }))} empty="No modules in this period." />
                            </Section>
                        </div>

                        <Section title="Why deliveries were skipped" description="Skips are expected: preferences, quiet hours and missing addresses all stop a send on purpose.">
                            {a.skip_reasons.length ? (
                                <div className="overflow-hidden rounded-lg border border-border bg-card">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Reason</TableHead>
                                                <TableHead>Channels</TableHead>
                                                <TableHead className="text-right">Skipped</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {a.skip_reasons.map((r) => (
                                                <TableRow key={r.reason}>
                                                    <TableCell className="font-medium">{getDropdownOptionLabel(SkipReasonOptions, r.reason)}</TableCell>
                                                    <TableCell className="text-xs text-muted-foreground">
                                                        {Object.entries(r.by_channel).map(([ch, n]) => `${getDropdownOptionLabel(NotificationChannelOptions, ch)} ${formatNumber(n ?? 0)}`).join(" · ")}
                                                    </TableCell>
                                                    <TableCell className="text-right tabular">{formatNumber(r.count)}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            ) : (
                                <p className="text-[13px] text-muted-foreground">Nothing was skipped.</p>
                            )}
                        </Section>
                    </>
                )}
            </div>
        </Page>
    );
}

/** Ranked list with a count and the in-app read rate (bar = share of the top row, theme token). */
function RankTable({ rows, empty }: { rows: { id: string; label: string; sub?: string; count: number; rate: number | null }[]; empty: string }) {
    if (!rows.length) return <p className="text-[13px] text-muted-foreground">{empty}</p>;
    const max = Math.max(...rows.map((r) => r.count), 1);
    return (
        <ul className="overflow-hidden rounded-lg border border-border bg-card">
            {rows.map((r) => (
                <li key={r.id} className="border-b border-border-soft px-4 py-2.5 last:border-b-0">
                    <div className="flex items-baseline justify-between gap-3 text-[13px]">
                        <span className="min-w-0 truncate text-foreground">{r.label}{r.sub && <span className="ml-1.5 text-xs text-muted-foreground">{r.sub}</span>}</span>
                        <span className="shrink-0 tabular text-foreground">{formatNumber(r.count)}<span className="ml-2 text-xs text-muted-foreground">{formatPercent(r.rate)} read</span></span>
                    </div>
                    <div className="mt-1.5 h-1 rounded-full bg-secondary"><div className="h-1 rounded-full" style={{ width: `${(r.count / max) * 100}%`, background: "var(--chart-1)" }} /></div>
                </li>
            ))}
        </ul>
    );
}
