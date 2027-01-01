import { ModuleKey } from 'generated/prisma';

/** What a provider knows about the organization it seeds. */
export interface StarterDataContext {
    organization_id: string;
    /** ISO 3166-1 alpha-2, upper case; null until the organization sets it. */
    country: string | null;
    timezone: string;
    currency: string;
    language: string;
}

/**
 * `applied`: the provider is done for this organization and never runs again.
 * `deferred`: it needs something the organization has not set yet (e.g. the country); it runs on the next apply.
 */
export type StarterDataOutcome = 'applied' | 'deferred';

/**
 * Starter data one module contributes to every new organization (skills, labels, tags, categories, tax rates, ...).
 * Rows are ORG-OWNED (organization_id set, never platform/system rows) and editable/deletable through the module's
 * normal endpoints. Register the provider in a `<feature>.starter-data.ts` class (OnModuleInit), like MCP tools.
 *
 * `seed` must be idempotent (skipDuplicates / upsert on the org-unique slug): a failed run is retried on the next apply.
 */
export interface OrganizationStarterDataProvider {
    /** `<module>.<data>`, e.g. `people.skills`. Stored per organization once applied; never rename. */
    key: string;
    module: ModuleKey;
    description: string;
    seed(ctx: StarterDataContext): Promise<StarterDataOutcome | void>;
}

export interface StarterDataApplyResult {
    applied: string[];
    deferred: string[];
    failed: { key: string; error: string }[];
}
