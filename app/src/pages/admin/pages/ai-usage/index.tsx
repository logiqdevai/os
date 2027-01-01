import { useMemo } from "react";
import { Link } from "react-router-dom";
import { addDays, format, parse, startOfDay, startOfMonth, subDays } from "date-fns";
import { Plug, Sparkles, X } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/states";
import { useListParams } from "@/hooks/use-list-params";
import { usePermission } from "@/hooks/use-permission";
import { getReportedTimezone } from "@/lib/timezone";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { personName } from "@/lib/format";
import { AccessChannelFilterOptions } from "@/config/constants/dropdowns/shared/access-channel.options";
import { ModuleKeyOptions } from "@/config/constants/dropdowns/admin/module-key.options";
import { AiProviderFilterOptions, AiUsagePeriodOptions, type AiUsagePeriod } from "@/config/constants/dropdowns/admin/ai-usage.options";
import { useAiUsageOverview } from "@/features/admin/ai-usage/hooks/use-ai-usage";
import { AiUsageKpis } from "./components/ai-usage-kpis";
import { AiUsageReliability, AiUsageTrend } from "./components/ai-usage-trend";
import { ActorBoard, AppDonut, ChannelList, ErrorList, FeatureTable, ModelTable, TopRecords } from "./components/ai-usage-breakdowns";
import { Insights, LatencyHistogram, SpendLimits, UsageHeatmap } from "./components/ai-usage-patterns";
import { AiUsageCalls } from "./components/ai-usage-calls";
import { formatCompact } from "./components/ai-usage-format";
import { Routes } from "@/routes/routes";

/** Filters that narrow both the statistics and the call list (URL keys = API query keys). */
const FILTER_KEYS = ["feature", "module", "channel", "membership_id", "provider", "model"] as const;
const DAY = "yyyy-MM-dd";

/** Period → API range. Rolling periods leave `to` open (the API uses now), so the query key stays stable between refreshes. */
function periodRange(period: AiUsagePeriod, from?: string, to?: string): { from: string; to?: string } {
    const now = new Date();
    if (period === "custom" && from) {
        const start = parse(from, DAY, now);
        const end = addDays(parse(to || from, DAY, now), 1);
        return { from: start.toISOString(), to: end.toISOString() };
    }
    if (period === "24h") return { from: new Date(Math.floor(now.getTime() / 60_000) * 60_000 - 86_400_000).toISOString() };
    if (period === "mtd") return { from: startOfMonth(now).toISOString() };
    const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;
    return { from: startOfDay(subDays(now, days - 1)).toISOString() };
}

/**
 * Admin → AI usage — /admin/ai-usage?tab=overview|calls&period=24h|7d|30d|90d|mtd|custom&from&to&feature&module&channel&membership_id&provider&model&status&q
 * Every AI call made on the organization's own AI keys (OpenAI, Anthropic, TypeSafe): spend, calls, tokens, latency and
 * failures over time; by feature, app, model, channel and person; when AI is used; the records that used the most;
 * errors; each connection's month-to-date spend against its limit with the month-end projection; and the list of calls.
 * Costs are estimates from public model prices. Prompts and answers are never stored.
 * @perm VIEW organizations.ai_usage.read · links: integrations (organizations.integrations.read), Agent & API activity (organizations.api_activity.read)
 * @api GET /ai-usage/overview · GET /ai-usage/events
 * @mcp organizations_ai_usage_read · organizations_ai_usage_events_list
 * @states loading skeleton · error · empty (no AI calls yet → connect a provider) · filtered empty
 */
export default function AiUsagePage() {
    const { params: listParams, setPage, search, setSearch, filters, setFilter, setFilters } = useListParams({ filters: { tab: "overview", period: "30d" } });
    const canSeeIntegrations = usePermission("organizations.integrations.read");
    const tab = filters.tab ?? "overview";
    const period = (filters.period ?? "30d") as AiUsagePeriod;
    const tz = useMemo(() => getReportedTimezone() ?? "UTC", []);
    const range = useMemo(() => periodRange(period, filters.from, filters.to), [period, filters.from, filters.to]);
    const scope = useMemo(() => Object.fromEntries(FILTER_KEYS.filter((k) => filters[k] && filters[k] !== "all").map((k) => [k, filters[k]])), [filters]);
    const overview = useAiUsageOverview({ ...range, tz, ...scope });
    const callParams = useMemo(() => ({ page: listParams.page, limit: listParams.limit, ...(listParams.search && { search: listParams.search }), ...(filters.status && filters.status !== "all" && { status: filters.status }), ...range, ...scope }), [listParams, filters.status, range, scope]);

    const data = overview.data;
    const catalog = data?.catalog ?? [];
    const label = (k: string, v: string) => {
        if (k === "feature") return catalog.find((c) => c.feature === v)?.label ?? v;
        if (k === "module") return v === "PLATFORM" ? "AI assistant" : getDropdownOptionLabel(ModuleKeyOptions, v);
        if (k === "channel") return getDropdownOptionLabel(AccessChannelFilterOptions, v);
        if (k === "provider") return getDropdownOptionLabel(AiProviderFilterOptions, v);
        if (k === "membership_id") { const a = data?.actors.find((x) => x.membership_id === v); return a ? personName(a.person) : "One member"; }
        return v;
    };
    const active = FILTER_KEYS.filter((k) => filters[k] && filters[k] !== "all");
    const pick = (key: (typeof FILTER_KEYS)[number]) => (value: string) => setFilter(key, value);

    const header = (
        <PageHeader
            title="AI usage"
            description="Every AI call made on your organization's own AI keys: what it cost, who and which feature made it, and how it went. Costs are estimates from public model prices; prompts and answers are never stored."
            actions={canSeeIntegrations && <Button variant="outline" asChild><Link to={Routes.admin.integrations}><Plug /> AI connections</Link></Button>}
        />
    );

    const controls = (
        <div className="mb-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
                <Tabs value={period === "custom" ? "" : period} onValueChange={(v) => setFilters({ period: v, from: null, to: null })}>
                    <TabsList aria-label="Period">
                        {AiUsagePeriodOptions.map((o) => <TabsTrigger key={o.id} value={o.id}>{o.label}</TabsTrigger>)}
                    </TabsList>
                </Tabs>
                <DateRangePicker
                    value={{ from: period === "custom" ? filters.from : null, to: period === "custom" ? filters.to : null }}
                    onChange={(r) => (r.from ? setFilters({ period: "custom", from: r.from, to: r.to ?? r.from }) : setFilters({ period: null, from: null, to: null }))}
                    max={format(new Date(), DAY)}
                    placeholder="Custom range"
                    ariaLabel="Custom date range"
                />
                <div className="ml-auto flex flex-wrap items-center gap-2">
                    <Select value={filters.feature ?? "all"} onValueChange={pick("feature")}>
                        <SelectTrigger className="h-8 w-48" aria-label="Feature"><SelectValue placeholder="All features" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All features</SelectItem>
                            {catalog.map((c) => <SelectItem key={c.feature} value={c.feature}>{c.label}</SelectItem>)}
                        </SelectContent>
                    </Select>
                    <Select value={filters.module ?? "all"} onValueChange={pick("module")}>
                        <SelectTrigger className="h-8 w-40" aria-label="App"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All apps</SelectItem>
                            <SelectItem value="PLATFORM">AI assistant</SelectItem>
                            {ModuleKeyOptions.filter((o) => catalog.some((c) => c.module === o.id)).map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
                        </SelectContent>
                    </Select>
                    <Select value={filters.channel ?? "all"} onValueChange={pick("channel")}>
                        <SelectTrigger className="h-8 w-40" aria-label="Channel"><SelectValue /></SelectTrigger>
                        <SelectContent>{AccessChannelFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                    </Select>
                    <Select value={filters.provider ?? "all"} onValueChange={pick("provider")}>
                        <SelectTrigger className="h-8 w-36" aria-label="Provider"><SelectValue /></SelectTrigger>
                        <SelectContent>{AiProviderFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                    </Select>
                </div>
            </div>
            {active.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    {active.map((k) => (
                        <Badge key={k} variant="outline" className="gap-1 py-1 pl-2.5 pr-1">
                            {label(k, filters[k])}
                            <button type="button" onClick={() => setFilter(k, null)} className="rounded-full p-0.5 hover:bg-accent" aria-label={`Remove filter ${label(k, filters[k])}`}><X className="size-3" /></button>
                        </Badge>
                    ))}
                    <button type="button" onClick={() => setFilters(Object.fromEntries(active.map((k) => [k, null])))} className="text-xs text-muted-foreground hover:text-foreground">Clear all</button>
                </div>
            )}
        </div>
    );

    if (overview.isLoading) return <PageSkeleton />;
    if (overview.error || !data) return <Page>{header}<ErrorState error={overview.error} onRetry={() => overview.refetch()} /></Page>;

    if (!data.first_call_at) {
        return (
            <Page>
                {header}
                <EmptyState
                    icon={Sparkles}
                    title="No AI calls yet"
                    description="AI features (the assistant, proposal writing, support replies, board diagrams and more) run on your organization's own OpenAI or Anthropic key. Once one is connected and used, spend and activity show up here."
                    action={canSeeIntegrations && <Button asChild><Link to={Routes.admin.integrations}><Plug /> Connect an AI provider</Link></Button>}
                    card
                />
            </Page>
        );
    }

    return (
        <Page>
            {header}
            {controls}
            <Tabs value={tab} onValueChange={(v) => setFilter("tab", v)} className="mb-4">
                <TabsList aria-label="View">
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="calls">Calls<span className="ml-1.5 text-xs tabular text-muted-foreground">{formatCompact(data.totals.calls)}</span></TabsTrigger>
                </TabsList>
            </Tabs>

            {tab === "calls" ? (
                <AiUsageCalls params={callParams} search={search} setSearch={setSearch} status={filters.status ?? "all"} setStatus={(v) => setFilter("status", v)} setPage={setPage} />
            ) : data.totals.calls === 0 ? (
                <EmptyState icon={Sparkles} title="No AI calls in this period" description="Try a longer period or remove a filter." card />
            ) : (
                <div className={overview.isFetching && overview.isPlaceholderData ? "space-y-4 opacity-60 transition-opacity" : "space-y-4 transition-opacity"}>
                    <Insights data={data} />
                    <AiUsageKpis data={data} />
                    <div className="grid gap-4 lg:grid-cols-3">
                        <div className="space-y-4 lg:col-span-2">
                            <AiUsageTrend data={data} onPickFeature={pick("feature")} />
                            <AiUsageReliability data={data} />
                        </div>
                        <div className="space-y-4">
                            <SpendLimits data={data} canManage={canSeeIntegrations} />
                            <AppDonut data={data} onPick={pick("module")} />
                        </div>
                    </div>
                    <div className="grid gap-4 lg:grid-cols-3">
                        <FeatureTable data={data} onPick={pick("feature")} />
                        <ActorBoard data={data} onPickMember={pick("membership_id")} />
                    </div>
                    <div className="grid gap-4 lg:grid-cols-3">
                        <ModelTable data={data} onPick={pick("model")} />
                        <ChannelList data={data} onPick={pick("channel")} />
                    </div>
                    <div className="grid gap-4 lg:grid-cols-3">
                        <UsageHeatmap data={data} />
                        <LatencyHistogram data={data} />
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                        <TopRecords data={data} />
                        <ErrorList data={data} onOpen={() => setFilters({ tab: "calls", status: "FAILED" })} />
                    </div>
                </div>
            )}
        </Page>
    );
}

