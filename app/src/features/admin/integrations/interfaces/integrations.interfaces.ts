export type IntegrationProvider = "OPENAI" | "ANTHROPIC" | "TYPESAFE" | "RESEND" | "SENDGRID" | "SMTP" | "TWILIO" | "STRIPE" | "VIVA_WALLET" | "FIGMA";
export type IntegrationCategory = "AI" | "EMAIL" | "SMS" | "PAYMENTS" | "DESIGN";
export type IntegrationStatus = "PENDING" | "ACTIVE" | "ERROR" | "DISABLED" | "DISCONNECTED";
export type IntegrationMode = "LIVE" | "TEST";

export interface IntegrationFieldSpec {
    key: string;
    label: string;
    input: "text" | "password" | "url" | "select" | "number" | "textarea";
    required: boolean;
    placeholder?: string;
    /** Prefilled in the connect form. */
    default_value?: string;
    help?: string;
    options?: string[];
    format?: "from_address" | "port";
}

/** A guardrail stored in IntegrationConnection.usage_limits under `key` (API: integration-providers.ts). */
export interface IntegrationUsageLimitSpec {
    key: string;
    label: string;
    /** `usd`: compared with this calendar month's (UTC) estimated spend. */
    unit: "usd";
    max: number;
    help?: string;
}

export interface IntegrationProviderSpec {
    provider: IntegrationProvider;
    category: IntegrationCategory;
    label: string;
    description: string;
    secrets: IntegrationFieldSpec[];
    config: IntegrationFieldSpec[];
    hasTestMode: boolean;
    webhook: boolean;
    verify: string;
    /** Empty: the provider has no usage limits. */
    usageLimits: IntegrationUsageLimitSpec[];
    docsUrl?: string;
    /** false: never the default of its category (TypeSafe). */
    canBeDefault?: boolean;
}

export interface IntegrationConnection {
    id: string;
    provider: IntegrationProvider;
    category: IntegrationCategory;
    name: string;
    status: IntegrationStatus;
    mode: IntegrationMode;
    credential_source: "ORGANIZATION" | "PLATFORM";
    secret_hints: Record<string, string> | null;
    config: Record<string, string> | null;
    capabilities: Record<string, unknown> | null;
    usage_limits: Record<string, number> | null;
    is_default: boolean;
    branch_id: string | null;
    last_verified_at: string | null;
    last_used_at: string | null;
    last_error: string | null;
    last_error_at: string | null;
    rotated_at: string | null;
    connected_at: string | null;
    disconnected_at: string | null;
    created_at: string;
    webhook_url: string | null;
    branch: { id: string; name: string } | null;
    created_by: { id: string; user: { display_name: string | null; email: string } } | null;
}

export interface IntegrationDetail extends IntegrationConnection {
    /** Last 30 days; cost_usd is the estimated cost (null when no call had a known price). */
    usage: { date: string; requests: number; failures: number; units: number; cost_usd: number | null }[];
    /** Calendar month to date (UTC), compared with the usage limits. */
    this_month: { since: string; requests: number; failures: number; cost_usd: number };
    verification?: { ok: boolean; automatic: boolean; error: string | null };
}

export interface CreateIntegrationDto {
    provider: IntegrationProvider;
    name: string;
    mode?: IntegrationMode;
    secrets: Record<string, string>;
    config?: Record<string, string>;
    branch_id?: string;
    make_default?: boolean;
}

export interface UpdateIntegrationDto {
    name?: string;
    config?: Record<string, string>;
    branch_id?: string | null;
}
