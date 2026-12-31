import { Injectable } from '@nestjs/common';
import { AccessChannel, AiOperation, AiUsageStatus, AuditActorType, IntegrationProvider, ModuleKey, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { orderBy, paginate, Paginated, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { USER_SUMMARY_SELECT } from '@/shared/constants/person-select';
import { AI_FEATURES, AiFeatureKey } from '@/integrations/ai/ai-features';
import { monthStartUtc, monthToDateUsage } from '@/integrations/integration-usage.utils';
import { AiUsageEventQuery, AiUsageOverviewQuery } from './dto/ai-usage-query.schema';

const DAY_MS = 86_400_000;
/** Features drawn as their own band in the per-feature chart (one per categorical chart token; red is kept for failures); the rest is summed as `other`. */
const TOP_SERIES_FEATURES = 4;

type Person = Prisma.UserGetPayload<{ select: typeof USER_SUMMARY_SELECT }>;

export interface AiUsageTotals {
    calls: number;
    succeeded: number;
    failed: number;
    blocked: number;
    input_tokens: number;
    output_tokens: number;
    cache_read_tokens: number;
    cache_write_tokens: number;
    /** Estimated cost in USD of the calls with a known model price. */
    cost_usd: number;
    /** Calls whose model price is known (the rest add no cost). */
    priced_calls: number;
    avg_latency_ms: number | null;
    p95_latency_ms: number | null;
    /** Distinct members who made calls. */
    members: number;
}

export interface AiUsageSeriesPoint {
    /** Start of the bucket in the requested time zone: `YYYY-MM-DDTHH:mm` (hours) or `YYYY-MM-DDT00:00` (days). */
    bucket: string;
    calls: number;
    failed: number;
    blocked: number;
    cost_usd: number;
    tokens: number;
    /** Per feature (top features by cost, then `other`): calls, cost and tokens in this bucket. */
    features: Record<string, { calls: number; cost_usd: number; tokens: number }>;
}

export interface AiUsageFeatureRow {
    feature: string;
    label: string;
    description: string;
    module: ModuleKey | null;
    calls: number;
    failed: number;
    blocked: number;
    tokens: number;
    cost_usd: number;
    avg_latency_ms: number | null;
    p95_latency_ms: number | null;
    members: number;
}

export interface AiUsageModelRow {
    provider: IntegrationProvider;
    model: string;
    calls: number;
    failed: number;
    input_tokens: number;
    output_tokens: number;
    cache_read_tokens: number;
    cost_usd: number;
    avg_latency_ms: number | null;
}

export interface AiUsageChannelRow {
    channel: AccessChannel;
    calls: number;
    cost_usd: number;
}

export interface AiUsageActorRow {
    /** `member` (a person), `service_account`, `api_key` or `system` (background work without a person). */
    kind: 'member' | 'service_account' | 'api_key' | 'system';
    membership_id: string | null;
    person: Person | null;
    service_account: { id: string; name: string } | null;
    api_key: { id: string; name: string; key_prefix: string } | null;
    calls: number;
    tokens: number;
    cost_usd: number;
    /** Feature this actor used most (by calls). */
    top_feature: string | null;
    last_at: string;
}

export interface AiUsageRecordRef {
    type: string;
    id: string;
    /** Title of the record when it still exists (null when deleted or not readable here). */
    label: string | null;
}

export interface AiUsageTopRecord extends AiUsageRecordRef {
    feature: string;
    calls: number;
    tokens: number;
    cost_usd: number;
}

export interface AiUsageErrorRow {
    message: string;
    status: AiUsageStatus;
    feature: string;
    count: number;
    last_at: string;
}

export interface AiUsageSpendLimit {
    connection_id: string;
    name: string;
    provider: IntegrationProvider;
    is_default: boolean;
    /** Monthly spend limit in USD (null = no limit). */
    monthly_limit_usd: number | null;
    /** This calendar month (UTC) so far, from the connection's daily usage (what the limit reads). */
    month_to_date_usd: number;
    month_to_date_requests: number;
    /** Month-to-date spend extrapolated to the end of the month at the current daily rate. */
    projected_month_usd: number;
}

export interface AiUsageOverview {
    range: { from: string; to: string; tz: string; bucket: 'hour' | 'day' };
    totals: AiUsageTotals;
    /** The same totals for the period of equal length just before `from` (for trend arrows). */
    previous: AiUsageTotals;
    series: AiUsageSeriesPoint[];
    /** Keys in `series[].features`, biggest first; `other` last when present. */
    series_features: string[];
    features: AiUsageFeatureRow[];
    modules: { module: ModuleKey | null; calls: number; cost_usd: number; tokens: number }[];
    models: AiUsageModelRow[];
    channels: AiUsageChannelRow[];
    actors: AiUsageActorRow[];
    operations: { operation: AiOperation; calls: number; cost_usd: number }[];
    /** Calls by weekday (0 = Sunday) and hour, in `tz`. */
    heatmap: { dow: number; hour: number; calls: number }[];
    /** Latency distribution of succeeded calls: bucket upper bounds in ms (last one open-ended). */
    latency: { le_ms: number | null; calls: number }[];
    top_records: AiUsageTopRecord[];
    errors: AiUsageErrorRow[];
    spend_limits: AiUsageSpendLimit[];
    /** The AI feature catalog (key → label, app, description), for labels and filters. */
    catalog: { feature: string; label: string; description: string; module: ModuleKey | null }[];
    /** Date of the oldest recorded call of the organization (null = none yet). */
    first_call_at: string | null;
}

export type AiUsageEventRow = {
    id: string;
    created_at: string;
    feature: string;
    feature_label: string;
    module: ModuleKey | null;
    operation: AiOperation;
    status: AiUsageStatus;
    error_message: string | null;
    provider: IntegrationProvider;
    model: string;
    channel: AccessChannel;
    actor_type: AuditActorType;
    actor_member: Person | null;
    actor_membership_id: string | null;
    service_account: { id: string; name: string } | null;
    api_key: { id: string; name: string; key_prefix: string } | null;
    mcp_tool: string | null;
    api_call_id: string | null;
    automation_run_id: string | null;
    record: AiUsageRecordRef | null;
    connection: { id: string; name: string } | null;
    input_tokens: number;
    output_tokens: number;
    cache_read_tokens: number;
    cache_write_tokens: number;
    cost_usd: number | null;
    latency_ms: number | null;
};

export type AiUsageEventList = Paginated<AiUsageEventRow>;

const usd = (micros: number | bigint | null | undefined) => (micros === null || micros === undefined ? 0 : Number(micros) / 1_000_000);
const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Math.round(Number(v)));

/** A valid IANA zone, else UTC (the name is interpolated into SQL as a bound parameter, never as text). */
function safeZone(tz: string | undefined) {
    if (!tz) return 'UTC';
    try {
        new Intl.DateTimeFormat('en', { timeZone: tz });
        return tz;
    } catch {
        return 'UTC';
    }
}

/** Record type → how to read its title. Only organization-owned tables; the query is always scoped by organization. */
const RECORD_LABELS: Record<string, (prisma: PrismaService, org: string, ids: string[]) => Promise<{ id: string; label: string | null }[]>> = {
    proposal: async (p, org, ids) => (await p.proposal.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, number: true, title: true } })).map((r) => ({ id: r.id, label: [r.number, r.title].filter(Boolean).join(' · ') || null })),
    contract: async (p, org, ids) => (await p.contract.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, number: true, title: true } })).map((r) => ({ id: r.id, label: [r.number, r.title].filter(Boolean).join(' · ') || null })),
    project: async (p, org, ids) => (await p.project.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, name: true } })).map((r) => ({ id: r.id, label: r.name })),
    board: async (p, org, ids) => (await p.board.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, title: true } })).map((r) => ({ id: r.id, label: r.title })),
    support_conversation: async (p, org, ids) => (await p.supportConversation.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, subject: true } })).map((r) => ({ id: r.id, label: r.subject })),
    assistant_conversation: async (p, org, ids) => (await p.assistantConversation.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, title: true } })).map((r) => ({ id: r.id, label: r.title })),
    release: async (p, org, ids) => (await p.release.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, name: true } })).map((r) => ({ id: r.id, label: r.name })),
    campaign: async (p, org, ids) => (await p.campaign.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, name: true } })).map((r) => ({ id: r.id, label: r.name })),
    comm_template: async (p, org, ids) => (await p.commTemplate.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, name: true } })).map((r) => ({ id: r.id, label: r.name })),
    automation_rule: async (p, org, ids) => (await p.automationRule.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, name: true } })).map((r) => ({ id: r.id, label: r.name })),
    wiki_page: async (p, org, ids) => (await p.wikiPage.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, title: true } })).map((r) => ({ id: r.id, label: r.title })),
    invoice_import: async (p, org, ids) => (await p.ledgerInvoiceImport.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, file_name: true } })).map((r) => ({ id: r.id, label: r.file_name })),
    channel: async (p, org, ids) => (await p.channel.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, name: true, display_name: true, kind: true } })).map((r) => ({ id: r.id, label: r.display_name ?? (r.name ? `#${r.name}` : r.kind === 'DIRECT' || r.kind === 'GROUP_DIRECT' ? 'Direct message' : null) })),
};

/**
 * Admin → AI usage (01 §157): every AI call made on the organization's own provider keys (AiUsageEvent) — spend,
 * tokens, latency and failures over time, by feature, app, model, channel and person, plus spend limits and the list of
 * calls. Reads only; the events are written by the shared AI layer (OrgAiService.recordUsage).
 */
@Injectable()
export class AiUsageService {
    constructor(private readonly prisma: PrismaService) { }

    private range(query: { from?: Date; to?: Date }) {
        const to = query.to ?? new Date();
        const from = query.from ?? new Date(to.getTime() - 30 * DAY_MS);
        return { from, to };
    }

    /** SQL filter of the events in [from, to) matching the query filters. */
    private where(org: string, from: Date, to: Date, q: AiUsageOverviewQuery | AiUsageEventQuery) {
        const parts: Prisma.Sql[] = [
            Prisma.sql`organization_id = ${org}`,
            Prisma.sql`created_at >= (${from.toISOString()}::timestamptz AT TIME ZONE 'UTC')`,
            Prisma.sql`created_at < (${to.toISOString()}::timestamptz AT TIME ZONE 'UTC')`,
        ];
        if (q.feature) parts.push(Prisma.sql`feature = ${q.feature}`);
        if (q.module === 'PLATFORM') parts.push(Prisma.sql`module IS NULL`);
        else if (q.module) parts.push(Prisma.sql`module::text = ${q.module}`);
        if (q.channel) parts.push(Prisma.sql`channel::text = ${q.channel}`);
        if (q.membership_id) parts.push(Prisma.sql`actor_membership_id = ${q.membership_id}`);
        if (q.provider) parts.push(Prisma.sql`provider::text = ${q.provider}`);
        if (q.model) parts.push(Prisma.sql`model = ${q.model}`);
        return Prisma.join(parts, ' AND ');
    }

    private async totals(where: Prisma.Sql): Promise<AiUsageTotals> {
        const [r] = await this.prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT count(*)::int AS calls,
                   count(*) FILTER (WHERE status = 'SUCCEEDED')::int AS succeeded,
                   count(*) FILTER (WHERE status = 'FAILED')::int AS failed,
                   count(*) FILTER (WHERE status = 'BLOCKED')::int AS blocked,
                   COALESCE(sum(input_tokens), 0)::float8 AS input_tokens,
                   COALESCE(sum(output_tokens), 0)::float8 AS output_tokens,
                   COALESCE(sum(cache_read_tokens), 0)::float8 AS cache_read_tokens,
                   COALESCE(sum(cache_write_tokens), 0)::float8 AS cache_write_tokens,
                   COALESCE(sum(cost_micros), 0)::float8 AS cost_micros,
                   count(cost_micros)::int AS priced_calls,
                   avg(latency_ms)::float8 AS avg_latency_ms,
                   percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)::float8 AS p95_latency_ms,
                   count(DISTINCT actor_membership_id)::int AS members
            FROM ai_usage_events WHERE ${where}`;
        return {
            calls: num(r.calls), succeeded: num(r.succeeded), failed: num(r.failed), blocked: num(r.blocked),
            input_tokens: num(r.input_tokens), output_tokens: num(r.output_tokens), cache_read_tokens: num(r.cache_read_tokens), cache_write_tokens: num(r.cache_write_tokens),
            cost_usd: usd(num(r.cost_micros)), priced_calls: num(r.priced_calls),
            avg_latency_ms: numOrNull(r.avg_latency_ms), p95_latency_ms: numOrNull(r.p95_latency_ms), members: num(r.members),
        };
    }

    async overview(ctx: OrgContext, query: AiUsageOverviewQuery): Promise<AiUsageOverview> {
        const org = ctx.organization_id;
        const { from, to } = this.range(query);
        const tz = safeZone(query.tz);
        const span = Math.max(to.getTime() - from.getTime(), 60_000);
        const bucket: 'hour' | 'day' = span <= 2 * DAY_MS ? 'hour' : 'day';
        const where = this.where(org, from, to, query);
        const prevWhere = this.where(org, new Date(from.getTime() - span), from, query);
        const local = Prisma.sql`((created_at AT TIME ZONE 'UTC') AT TIME ZONE ${tz})`;
        const unit = bucket === 'hour' ? Prisma.sql`'hour'` : Prisma.sql`'day'`;
        const tokens = Prisma.sql`(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens)`;

        const [totals, previous, buckets, featureBuckets, features, modules, models, channels, actorRows, operations, heatmap, latency, records, errors, first] = await Promise.all([
            this.totals(where),
            this.totals(prevWhere),
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                WITH b AS (
                    SELECT generate_series(
                        date_trunc(${unit}, (${from.toISOString()}::timestamptz AT TIME ZONE ${tz})),
                        date_trunc(${unit}, ((${to.toISOString()}::timestamptz - interval '1 millisecond') AT TIME ZONE ${tz})),
                        ${bucket === 'hour' ? Prisma.sql`interval '1 hour'` : Prisma.sql`interval '1 day'`}
                    ) AS bucket
                ), e AS (
                    SELECT date_trunc(${unit}, ${local}) AS bucket,
                           count(*)::int AS calls,
                           count(*) FILTER (WHERE status = 'FAILED')::int AS failed,
                           count(*) FILTER (WHERE status = 'BLOCKED')::int AS blocked,
                           COALESCE(sum(cost_micros), 0)::float8 AS cost_micros,
                           COALESCE(sum(${tokens}), 0)::float8 AS tokens
                    FROM ai_usage_events WHERE ${where} GROUP BY 1
                )
                SELECT to_char(b.bucket, 'YYYY-MM-DD"T"HH24:MI') AS bucket, COALESCE(e.calls, 0) AS calls, COALESCE(e.failed, 0) AS failed,
                       COALESCE(e.blocked, 0) AS blocked, COALESCE(e.cost_micros, 0) AS cost_micros, COALESCE(e.tokens, 0) AS tokens
                FROM b LEFT JOIN e ON e.bucket = b.bucket ORDER BY b.bucket`,
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                SELECT to_char(date_trunc(${unit}, ${local}), 'YYYY-MM-DD"T"HH24:MI') AS bucket, feature,
                       count(*)::int AS calls, COALESCE(sum(cost_micros), 0)::float8 AS cost_micros, COALESCE(sum(${tokens}), 0)::float8 AS tokens
                FROM ai_usage_events WHERE ${where} GROUP BY 1, 2`,
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                SELECT feature, count(*)::int AS calls,
                       count(*) FILTER (WHERE status = 'FAILED')::int AS failed,
                       count(*) FILTER (WHERE status = 'BLOCKED')::int AS blocked,
                       COALESCE(sum(${tokens}), 0)::float8 AS tokens, COALESCE(sum(cost_micros), 0)::float8 AS cost_micros,
                       avg(latency_ms)::float8 AS avg_latency_ms,
                       percentile_cont(0.95) WITHIN GROUP (ORDER BY latency_ms)::float8 AS p95_latency_ms,
                       count(DISTINCT actor_membership_id)::int AS members
                FROM ai_usage_events WHERE ${where} GROUP BY feature ORDER BY cost_micros DESC, calls DESC`,
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                SELECT module::text AS module, count(*)::int AS calls, COALESCE(sum(cost_micros), 0)::float8 AS cost_micros, COALESCE(sum(${tokens}), 0)::float8 AS tokens
                FROM ai_usage_events WHERE ${where} GROUP BY module ORDER BY cost_micros DESC, calls DESC`,
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                SELECT provider::text AS provider, model, count(*)::int AS calls, count(*) FILTER (WHERE status = 'FAILED')::int AS failed,
                       COALESCE(sum(input_tokens), 0)::float8 AS input_tokens, COALESCE(sum(output_tokens), 0)::float8 AS output_tokens,
                       COALESCE(sum(cache_read_tokens), 0)::float8 AS cache_read_tokens, COALESCE(sum(cost_micros), 0)::float8 AS cost_micros,
                       avg(latency_ms)::float8 AS avg_latency_ms
                FROM ai_usage_events WHERE ${where} GROUP BY provider, model ORDER BY cost_micros DESC, calls DESC LIMIT 20`,
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                SELECT channel::text AS channel, count(*)::int AS calls, COALESCE(sum(cost_micros), 0)::float8 AS cost_micros
                FROM ai_usage_events WHERE ${where} GROUP BY channel ORDER BY calls DESC`,
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                SELECT actor_membership_id, service_account_id, api_key_id, count(*)::int AS calls,
                       COALESCE(sum(${tokens}), 0)::float8 AS tokens, COALESCE(sum(cost_micros), 0)::float8 AS cost_micros,
                       mode() WITHIN GROUP (ORDER BY feature) AS top_feature, max(created_at) AS last_at
                FROM ai_usage_events WHERE ${where}
                GROUP BY actor_membership_id, service_account_id, api_key_id ORDER BY cost_micros DESC, calls DESC LIMIT 12`,
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                SELECT operation::text AS operation, count(*)::int AS calls, COALESCE(sum(cost_micros), 0)::float8 AS cost_micros
                FROM ai_usage_events WHERE ${where} GROUP BY operation ORDER BY calls DESC`,
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                SELECT extract(dow FROM ${local})::int AS dow, extract(hour FROM ${local})::int AS hour, count(*)::int AS calls
                FROM ai_usage_events WHERE ${where} GROUP BY 1, 2`,
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                SELECT CASE WHEN latency_ms <= 500 THEN 500 WHEN latency_ms <= 1000 THEN 1000 WHEN latency_ms <= 2000 THEN 2000
                            WHEN latency_ms <= 5000 THEN 5000 WHEN latency_ms <= 10000 THEN 10000 WHEN latency_ms <= 30000 THEN 30000 ELSE NULL END AS le_ms,
                       count(*)::int AS calls
                FROM ai_usage_events WHERE ${where} AND status = 'SUCCEEDED' AND latency_ms IS NOT NULL GROUP BY 1`,
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                SELECT record_type, record_id, mode() WITHIN GROUP (ORDER BY feature) AS feature, count(*)::int AS calls,
                       COALESCE(sum(${tokens}), 0)::float8 AS tokens, COALESCE(sum(cost_micros), 0)::float8 AS cost_micros
                FROM ai_usage_events WHERE ${where} AND record_type IS NOT NULL AND record_id IS NOT NULL
                GROUP BY record_type, record_id ORDER BY cost_micros DESC, calls DESC LIMIT 8`,
            this.prisma.$queryRaw<Record<string, unknown>[]>`
                SELECT COALESCE(error_message, 'Unknown error') AS message, status::text AS status, mode() WITHIN GROUP (ORDER BY feature) AS feature,
                       count(*)::int AS count, max(created_at) AS last_at
                FROM ai_usage_events WHERE ${where} AND status <> 'SUCCEEDED'
                GROUP BY 1, 2 ORDER BY count DESC, last_at DESC LIMIT 6`,
            this.prisma.aiUsageEvent.findFirst({ where: { organization_id: org }, orderBy: { created_at: 'asc' }, select: { created_at: true } }),
        ]);

        // Per-feature bands: the biggest features by cost (by calls when nothing is priced), the rest as `other`.
        const byCost = totals.cost_usd > 0;
        const ranked = features.map((f) => ({ feature: String(f.feature), weight: byCost ? num(f.cost_micros) : num(f.calls) })).sort((a, b) => b.weight - a.weight);
        const top = ranked.slice(0, TOP_SERIES_FEATURES).map((f) => f.feature);
        const seriesFeatures = ranked.length > TOP_SERIES_FEATURES ? [...top, 'other'] : top;
        const perBucket = new Map<string, AiUsageSeriesPoint['features']>();
        for (const row of featureBuckets) {
            const key = top.includes(String(row.feature)) ? String(row.feature) : 'other';
            const m = perBucket.get(String(row.bucket)) ?? {};
            const cur = m[key] ?? { calls: 0, cost_usd: 0, tokens: 0 };
            m[key] = { calls: cur.calls + num(row.calls), cost_usd: cur.cost_usd + usd(num(row.cost_micros)), tokens: cur.tokens + num(row.tokens) };
            perBucket.set(String(row.bucket), m);
        }
        const series: AiUsageSeriesPoint[] = buckets.map((b) => ({
            bucket: String(b.bucket), calls: num(b.calls), failed: num(b.failed), blocked: num(b.blocked), cost_usd: usd(num(b.cost_micros)), tokens: num(b.tokens),
            features: perBucket.get(String(b.bucket)) ?? {},
        }));

        const [actors, topRecords, spendLimits] = await Promise.all([this.actors(org, actorRows), this.withLabels(org, records), this.spendLimits(org)]);

        const label = (key: string) => AI_FEATURES[key as AiFeatureKey];
        return {
            range: { from: from.toISOString(), to: to.toISOString(), tz, bucket },
            totals,
            previous,
            series,
            series_features: seriesFeatures,
            features: features.map((f) => ({
                feature: String(f.feature),
                label: label(String(f.feature))?.label ?? String(f.feature),
                description: label(String(f.feature))?.description ?? '',
                module: (label(String(f.feature))?.module ?? null) as ModuleKey | null,
                calls: num(f.calls), failed: num(f.failed), blocked: num(f.blocked), tokens: num(f.tokens), cost_usd: usd(num(f.cost_micros)),
                avg_latency_ms: numOrNull(f.avg_latency_ms), p95_latency_ms: numOrNull(f.p95_latency_ms), members: num(f.members),
            })),
            modules: modules.map((m) => ({ module: (m.module ?? null) as ModuleKey | null, calls: num(m.calls), cost_usd: usd(num(m.cost_micros)), tokens: num(m.tokens) })),
            models: models.map((m) => ({
                provider: m.provider as IntegrationProvider, model: String(m.model), calls: num(m.calls), failed: num(m.failed),
                input_tokens: num(m.input_tokens), output_tokens: num(m.output_tokens), cache_read_tokens: num(m.cache_read_tokens), cost_usd: usd(num(m.cost_micros)), avg_latency_ms: numOrNull(m.avg_latency_ms),
            })),
            channels: channels.map((c) => ({ channel: c.channel as AccessChannel, calls: num(c.calls), cost_usd: usd(num(c.cost_micros)) })),
            actors,
            operations: operations.map((o) => ({ operation: o.operation as AiOperation, calls: num(o.calls), cost_usd: usd(num(o.cost_micros)) })),
            heatmap: heatmap.map((h) => ({ dow: num(h.dow), hour: num(h.hour), calls: num(h.calls) })),
            latency: [500, 1000, 2000, 5000, 10000, 30000, null].map((le) => ({ le_ms: le, calls: num(latency.find((l) => (l.le_ms === null ? null : num(l.le_ms)) === le)?.calls) })),
            top_records: topRecords,
            errors: errors.map((e) => ({ message: String(e.message), status: e.status as AiUsageStatus, feature: String(e.feature), count: num(e.count), last_at: new Date(e.last_at as Date).toISOString() })),
            spend_limits: spendLimits,
            catalog: Object.entries(AI_FEATURES).map(([feature, f]) => ({ feature, label: f.label, description: f.description, module: f.module })),
            first_call_at: first?.created_at.toISOString() ?? null,
        };
    }

    async events(ctx: OrgContext, query: AiUsageEventQuery): Promise<AiUsageEventList> {
        const org = ctx.organization_id;
        const where: Prisma.AiUsageEventWhereInput = {
            organization_id: org,
            ...((query.from || query.to) && { created_at: { ...(query.from && { gte: query.from }), ...(query.to && { lt: query.to }) } }),
            ...(query.feature && { feature: query.feature }),
            ...(query.module === 'PLATFORM' ? { module: null } : query.module ? { module: query.module } : {}),
            ...(query.channel && { channel: query.channel }),
            ...(query.membership_id && { actor_membership_id: query.membership_id }),
            ...(query.provider && { provider: query.provider }),
            ...(query.model && { model: query.model }),
            ...(query.status && { status: query.status }),
            ...(query.operation && { operation: query.operation }),
            ...(query.record_type && { record_type: query.record_type }),
            ...(query.record_id && { record_id: query.record_id }),
            ...(query.search && {
                OR: [
                    { model: { contains: query.search, mode: 'insensitive' } },
                    { feature: { contains: query.search, mode: 'insensitive' } },
                    { error_message: { contains: query.search, mode: 'insensitive' } },
                    { mcp_tool: { contains: query.search, mode: 'insensitive' } },
                    // Feature labels ("Proposal writing") match too.
                    { feature: { in: Object.entries(AI_FEATURES).filter(([, f]) => f.label.toLowerCase().includes(query.search!.toLowerCase())).map(([k]) => k) } },
                ],
            }),
        };
        const [items, total] = await Promise.all([
            this.prisma.aiUsageEvent.findMany({ where, ...skipTake(query), orderBy: orderBy(query, ['created_at', 'cost_micros', 'latency_ms', 'input_tokens', 'output_tokens'], 'created_at') }),
            this.prisma.aiUsageEvent.count({ where }),
        ]);

        const ids = <K extends keyof (typeof items)[number]>(k: K) => [...new Set(items.map((i) => i[k]).filter(Boolean) as string[])];
        const [members, serviceAccounts, apiKeys, connections, records] = await Promise.all([
            this.members(org, ids('actor_membership_id')),
            ids('service_account_id').length ? this.prisma.serviceAccount.findMany({ where: { organization_id: org, id: { in: ids('service_account_id') } }, select: { id: true, name: true } }) : [],
            ids('api_key_id').length ? this.prisma.apiKey.findMany({ where: { organization_id: org, id: { in: ids('api_key_id') } }, select: { id: true, name: true, key_prefix: true } }) : [],
            ids('integration_connection_id').length ? this.prisma.integrationConnection.findMany({ where: { organization_id: org, id: { in: ids('integration_connection_id') } }, select: { id: true, name: true } }) : [],
            this.labels(org, items.filter((i) => i.record_type && i.record_id).map((i) => ({ type: i.record_type!, id: i.record_id! }))),
        ]);

        return paginate(items.map((i) => ({
            id: i.id,
            created_at: i.created_at.toISOString(),
            feature: i.feature,
            feature_label: AI_FEATURES[i.feature as AiFeatureKey]?.label ?? i.feature,
            module: i.module,
            operation: i.operation,
            status: i.status,
            error_message: i.error_message,
            provider: i.provider,
            model: i.model,
            channel: i.channel,
            actor_type: i.actor_type,
            actor_member: i.actor_membership_id ? members.get(i.actor_membership_id) ?? null : null,
            actor_membership_id: i.actor_membership_id,
            service_account: serviceAccounts.find((s) => s.id === i.service_account_id) ?? null,
            api_key: apiKeys.find((k) => k.id === i.api_key_id) ?? null,
            mcp_tool: i.mcp_tool,
            api_call_id: i.api_call_id,
            automation_run_id: i.automation_run_id,
            record: i.record_type && i.record_id ? { type: i.record_type, id: i.record_id, label: records.get(`${i.record_type}:${i.record_id}`) ?? null } : null,
            connection: connections.find((c) => c.id === i.integration_connection_id) ?? null,
            input_tokens: i.input_tokens,
            output_tokens: i.output_tokens,
            cache_read_tokens: i.cache_read_tokens,
            cache_write_tokens: i.cache_write_tokens,
            cost_usd: i.cost_micros === null ? null : usd(i.cost_micros),
            latency_ms: i.latency_ms,
        })), total, query);
    }

    // --- Helpers ---------------------------------------------------------------------------------------------------

    private async members(org: string, ids: string[]) {
        if (!ids.length) return new Map<string, Person>();
        const rows = await this.prisma.membership.findMany({ where: { organization_id: org, id: { in: ids } }, select: { id: true, user: { select: USER_SUMMARY_SELECT } } });
        return new Map(rows.map((m) => [m.id, m.user]));
    }

    private async actors(org: string, rows: Record<string, unknown>[]): Promise<AiUsageActorRow[]> {
        const memberIds = rows.map((r) => r.actor_membership_id as string | null).filter(Boolean) as string[];
        const saIds = rows.map((r) => r.service_account_id as string | null).filter(Boolean) as string[];
        const keyIds = rows.map((r) => r.api_key_id as string | null).filter(Boolean) as string[];
        const [members, sas, keys] = await Promise.all([
            this.members(org, memberIds),
            saIds.length ? this.prisma.serviceAccount.findMany({ where: { organization_id: org, id: { in: saIds } }, select: { id: true, name: true } }) : [],
            keyIds.length ? this.prisma.apiKey.findMany({ where: { organization_id: org, id: { in: keyIds } }, select: { id: true, name: true, key_prefix: true } }) : [],
        ]);
        return rows.map((r) => {
            const membershipId = (r.actor_membership_id as string | null) ?? null;
            const sa = sas.find((s) => s.id === r.service_account_id) ?? null;
            const key = keys.find((k) => k.id === r.api_key_id) ?? null;
            return {
                kind: sa ? 'service_account' : membershipId ? 'member' : key ? 'api_key' : 'system',
                membership_id: membershipId,
                person: membershipId ? members.get(membershipId) ?? null : null,
                service_account: sa,
                api_key: key,
                calls: num(r.calls),
                tokens: num(r.tokens),
                cost_usd: usd(num(r.cost_micros)),
                top_feature: (r.top_feature as string | null) ?? null,
                last_at: new Date(r.last_at as Date).toISOString(),
            };
        });
    }

    /** Titles of records, keyed `type:id`. Unknown types and deleted records get no label. */
    private async labels(org: string, refs: { type: string; id: string }[]) {
        const out = new Map<string, string | null>();
        const byType = new Map<string, Set<string>>();
        for (const r of refs) byType.set(r.type, (byType.get(r.type) ?? new Set()).add(r.id));
        await Promise.all([...byType].map(async ([type, idSet]) => {
            const read = RECORD_LABELS[type];
            if (!read) return;
            const rows = await read(this.prisma, org, [...idSet]).catch(() => []);
            for (const row of rows) out.set(`${type}:${row.id}`, row.label);
        }));
        return out;
    }

    private async withLabels(org: string, rows: Record<string, unknown>[]): Promise<AiUsageTopRecord[]> {
        const labels = await this.labels(org, rows.map((r) => ({ type: String(r.record_type), id: String(r.record_id) })));
        return rows.map((r) => ({
            type: String(r.record_type), id: String(r.record_id), label: labels.get(`${r.record_type}:${r.record_id}`) ?? null,
            feature: String(r.feature), calls: num(r.calls), tokens: num(r.tokens), cost_usd: usd(num(r.cost_micros)),
        }));
    }

    /** AI connections (and TypeSafe) with their monthly limit, month-to-date spend and the month-end projection. */
    private async spendLimits(org: string): Promise<AiUsageSpendLimit[]> {
        const conns = await this.prisma.integrationConnection.findMany({
            where: { organization_id: org, disconnected_at: null, OR: [{ category: 'AI' }, { provider: IntegrationProvider.TYPESAFE }] },
            select: { id: true, name: true, provider: true, is_default: true, usage_limits: true },
            orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
        });
        const now = new Date();
        const start = monthStartUtc(now);
        const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
        const elapsedDays = Math.max((now.getTime() - start.getTime()) / DAY_MS, 1 / 24);
        return Promise.all(conns.map(async (c) => {
            const mtd = await monthToDateUsage(this.prisma, c.id);
            const limit = Number((c.usage_limits as { monthly_spend_limit_usd?: number | null } | null)?.monthly_spend_limit_usd ?? 0);
            const spent = usd(mtd.cost_micros);
            return {
                connection_id: c.id, name: c.name, provider: c.provider, is_default: c.is_default,
                monthly_limit_usd: limit > 0 ? limit : null,
                month_to_date_usd: spent,
                month_to_date_requests: mtd.requests,
                projected_month_usd: (spent / elapsedDays) * daysInMonth,
            };
        }));
    }
}
