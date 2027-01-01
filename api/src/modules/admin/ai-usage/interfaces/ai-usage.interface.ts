import { AccessChannel, AiOperation, AiUsageStatus, AuditActorType, IntegrationProvider, ModuleKey, Prisma } from 'generated/prisma';
import { USER_SUMMARY_SELECT } from '@/shared/constants/person-select';
import { Paginated } from '@/shared/utils/pagination/interfaces/pagination.interface';

export type Person = Prisma.UserGetPayload<{ select: typeof USER_SUMMARY_SELECT }>;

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
