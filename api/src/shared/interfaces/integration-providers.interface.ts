import { IntegrationCategory, IntegrationProvider } from '../../generated/prisma';

export interface IntegrationFieldSpec {
    /** Key inside the secret JSON (secret fields) or inside IntegrationConnection.config (config fields). */
    key: string;
    label: string;
    /** UI input type. Secret fields are always rendered as write-only password inputs with the stored hint next to them. */
    input: 'text' | 'password' | 'url' | 'select' | 'number' | 'textarea';
    required: boolean;
    placeholder?: string;
    /** Value prefilled in the connect form (config fields only). */
    default_value?: string;
    help?: string;
    /** For input = 'select'. */
    options?: string[];
    /** Extra validation of the value. `from_address`: `hello@agency.com` or `Agency <hello@agency.com>`. */
    format?: 'from_address' | 'port';
}

/**
 * A guardrail the organization may set on a connection (stored in IntegrationConnection.usage_limits under `key`).
 * Only declare limits that the consuming adapter actually enforces before each call.
 */
export interface IntegrationUsageLimitSpec {
    key: string;
    label: string;
    /** `usd`: an amount in US dollars, compared with this calendar month's (UTC) estimated cost in IntegrationUsageDaily.cost_micros. */
    unit: 'usd';
    /** Largest value accepted. */
    max: number;
    help?: string;
}

export interface IntegrationProviderSpec {
    provider: IntegrationProvider;
    category: IntegrationCategory;
    label: string;
    description: string;
    /** Fields stored encrypted in secret_ciphertext. */
    secrets: IntegrationFieldSpec[];
    /** Fields stored in the clear in config. */
    config: IntegrationFieldSpec[];
    /** Provider has separate test and live credentials (IntegrationMode). */
    hasTestMode: boolean;
    /** Provider calls back (webhook): the connection gets a webhook_token and the URL /webhooks/integrations/:token. */
    webhook: boolean;
    /** What "Test connection" calls; must be a cheap, read-only request that proves the credentials work. */
    verify: string;
    /** Guardrails the organization may set (IntegrationConnection.usage_limits). Empty: the provider has none. */
    usageLimits: IntegrationUsageLimitSpec[];
    docsUrl?: string;
    /** false: never the default connection of its category (TypeSafe only classifies, it writes no text). Default true. */
    canBeDefault?: boolean;
}
