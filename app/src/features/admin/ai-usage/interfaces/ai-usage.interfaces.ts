import type { PaginationMeta } from "@/interfaces/pagination/pagination.interface";
import type { AvatarPerson } from "@/components/ui/member-avatar";
import type { ModuleKey } from "@/config/apps/app.types";
import type { AccessChannel } from "@/interfaces/access-channel/access-channel.interface";

export type AiUsageStatus = "SUCCEEDED" | "FAILED" | "BLOCKED";
export type AiOperation = "TEXT" | "OBJECT" | "EMBEDDING" | "AGENT_TURN" | "JUDGE";
export type AiProvider = "OPENAI" | "ANTHROPIC" | "TYPESAFE";
export type AiUsagePerson = AvatarPerson & { id: string };

export interface AiUsageTotals {
    calls: number;
    succeeded: number;
    failed: number;
    blocked: number;
    input_tokens: number;
    output_tokens: number;
    cache_read_tokens: number;
    cache_write_tokens: number;
    cost_usd: number;
    priced_calls: number;
    avg_latency_ms: number | null;
    p95_latency_ms: number | null;
    members: number;
}

export interface AiUsageSeriesPoint {
    /** `YYYY-MM-DDTHH:mm`, start of the hour or day in the requested time zone. */
    bucket: string;
    calls: number;
    failed: number;
    blocked: number;
    cost_usd: number;
    tokens: number;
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

export interface AiUsageActorRow {
    kind: "member" | "service_account" | "api_key" | "system";
    membership_id: string | null;
    person: AiUsagePerson | null;
    service_account: { id: string; name: string } | null;
    api_key: { id: string; name: string; key_prefix: string } | null;
    calls: number;
    tokens: number;
    cost_usd: number;
    top_feature: string | null;
    last_at: string;
}

export interface AiUsageRecordRef {
    type: string;
    id: string;
    label: string | null;
}

export interface AiUsageOverview {
    range: { from: string; to: string; tz: string; bucket: "hour" | "day" };
    totals: AiUsageTotals;
    previous: AiUsageTotals;
    series: AiUsageSeriesPoint[];
    series_features: string[];
    features: AiUsageFeatureRow[];
    modules: { module: ModuleKey | null; calls: number; cost_usd: number; tokens: number }[];
    models: { provider: AiProvider; model: string; calls: number; failed: number; input_tokens: number; output_tokens: number; cache_read_tokens: number; cost_usd: number; avg_latency_ms: number | null }[];
    channels: { channel: AccessChannel; calls: number; cost_usd: number }[];
    actors: AiUsageActorRow[];
    operations: { operation: AiOperation; calls: number; cost_usd: number }[];
    heatmap: { dow: number; hour: number; calls: number }[];
    latency: { le_ms: number | null; calls: number }[];
    top_records: (AiUsageRecordRef & { feature: string; calls: number; tokens: number; cost_usd: number })[];
    errors: { message: string; status: AiUsageStatus; feature: string; count: number; last_at: string }[];
    spend_limits: { connection_id: string; name: string; provider: AiProvider; is_default: boolean; monthly_limit_usd: number | null; month_to_date_usd: number; month_to_date_requests: number; projected_month_usd: number }[];
    catalog: { feature: string; label: string; description: string; module: ModuleKey | null }[];
    first_call_at: string | null;
}

/** One AI call (AiUsageEvent). */
export interface AiUsageEvent {
    id: string;
    created_at: string;
    feature: string;
    feature_label: string;
    module: ModuleKey | null;
    operation: AiOperation;
    status: AiUsageStatus;
    error_message: string | null;
    provider: AiProvider;
    model: string;
    channel: AccessChannel;
    actor_type: string;
    actor_member: AiUsagePerson | null;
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
}

export interface AiUsageEventList {
    data: AiUsageEvent[];
    pagination: PaginationMeta;
}
