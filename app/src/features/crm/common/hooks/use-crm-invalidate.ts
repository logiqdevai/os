import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { patchEntity, removeEntity, useEntityRemove, useEntityUpdate, useOptimisticMutation } from "@/lib/query/optimistic";
import { PROPOSALS_KEY } from "@/features/proposals/hooks/query-keys";
import { CONTRACTS_KEY } from "@/features/contracts/hooks/query-keys";
import { BILLING_KEY } from "@/features/billing/hooks/query-keys";
import { projectKeys } from "@/features/projects/hooks/query-keys";
import { taskKeys } from "@/features/tasks/hooks/query-keys";

/** Root query key of every CRM query. */
export const CRM_KEY = ["crm"] as const;

/**
 * CRM query keys. Records (and the dashboards, reports and counters computed from them) are refreshed by every record
 * write; setup data (custom fields, pipelines, options, tags, saved views, rules, members) only by its own writes, so
 * editing a deal no longer refetches every picker and form definition on screen.
 */
export const crmKeys = {
    all: CRM_KEY,
    companies: [...CRM_KEY, "companies"] as const,
    contacts: [...CRM_KEY, "contacts"] as const,
    deals: [...CRM_KEY, "deals"] as const,
    leads: [...CRM_KEY, "leads"] as const,
    activities: [...CRM_KEY, "activities"] as const,
    notes: [...CRM_KEY, "notes"] as const,
    dashboard: [...CRM_KEY, "dashboard"] as const,
    forecast: [...CRM_KEY, "forecast"] as const,
    reports: [...CRM_KEY, "reports"] as const,
    targets: [...CRM_KEY, "targets"] as const,
    merge: [...CRM_KEY, "merge"] as const,
    imports: [...CRM_KEY, "imports"] as const,
    // Setup
    customFields: [...CRM_KEY, "custom-fields"] as const,
    pipelines: [...CRM_KEY, "pipelines"] as const,
    settings: [...CRM_KEY, "settings"] as const,
    members: [...CRM_KEY, "members"] as const,
    tags: [...CRM_KEY, "tags"] as const,
    savedViews: [...CRM_KEY, "saved-views"] as const,
    rules: [...CRM_KEY, "rules"] as const,
};

/** Every CRM record query root (not setup). */
export const CRM_RECORD_KEYS: QueryKey[] = [
    crmKeys.companies, crmKeys.contacts, crmKeys.deals, crmKeys.leads, crmKeys.activities, crmKeys.notes,
    crmKeys.dashboard, crmKeys.forecast, crmKeys.reports, crmKeys.targets, crmKeys.merge,
];

/**
 * Other modules that show CRM companies, contacts and deals (name, owner, stage…): a write to those records refreshes
 * them too, so a company rename shows at once in its proposals, contracts, invoices, projects and tasks.
 */
export const CRM_LINKED_KEYS: QueryKey[] = [PROPOSALS_KEY, CONTRACTS_KEY, BILLING_KEY, ...projectKeys.records, ...taskKeys.records];

/**
 * What a CRM write refreshes when it settles:
 *   - `"records"` (default): every CRM record query;
 *   - `"linked"`: records + the other modules that show companies / contacts / deals;
 *   - a list of keys: exactly those (setup writes pass their own key, plus records when records embed the setup row).
 */
export type CrmScope = "records" | "linked" | QueryKey[];
export const crmScopeKeys = (scope: CrmScope = "records"): QueryKey[] =>
    scope === "records" ? CRM_RECORD_KEYS : scope === "linked" ? [...CRM_RECORD_KEYS, ...CRM_LINKED_KEYS] : scope;

/** Roots whose records are shown in other modules (a write to them uses the `"linked"` scope by default). */
const LINKED_ROOTS = new Set(["companies", "contacts", "deals"]);
const defaultScope = (root: QueryKey): CrmScope => (LINKED_ROOTS.has(String(root[1])) ? "linked" : "records");

/** Mutation meta read by the global MutationCache (see QueryProvider). */
export type CrmMutationMeta = { errorTitle?: string; errorToast?: boolean };

/** Refresh the CRM queries a write affects (see `CrmScope`). */
export function useCrmInvalidate() {
    const qc = useQueryClient();
    return (scope: CrmScope = "records") => {
        for (const queryKey of crmScopeKeys(scope)) qc.invalidateQueries({ queryKey });
    };
}

/**
 * Plain CRM write (create, send, run…): refreshes the queries of `scope` when it settles. No success toast — the UI
 * shows the result; a failure is toasted once by the global MutationCache with `meta.errorTitle` (or shown inline when
 * `meta.errorToast` is false).
 */
export function useCrmMutation<TData, TVars>(mutationFn: (vars: TVars) => Promise<TData>, meta: CrmMutationMeta, scope: CrmScope = "records") {
    const invalidate = useCrmInvalidate();
    return useMutation<TData, Error, TVars>({ mutationFn, meta, onSettled: () => invalidate(scope) });
}

/** Optimistic CRM update by id: every cached list/detail under `root` changes at once, rolls back on failure. */
export function useCrmUpdate<TBody extends object, TData = unknown>(root: QueryKey, mutationFn: (vars: TBody & { id: string }) => Promise<TData>, meta: CrmMutationMeta, scope: CrmScope = defaultScope(root)) {
    return useEntityUpdate<TBody, TData>({ root, mutationFn, alsoInvalidate: crmScopeKeys(scope), meta });
}

/** Optimistic CRM archive / delete by id: the record leaves every cached list at once and comes back on failure. */
export function useCrmRemove<TData = unknown>(root: QueryKey, mutationFn: (id: string) => Promise<TData>, meta: CrmMutationMeta, scope: CrmScope = defaultScope(root)) {
    return useEntityRemove<TData>({ root, mutationFn, alsoInvalidate: crmScopeKeys(scope), meta });
}

/**
 * Optimistic by-id action with a known outcome (archive in place, restore, make default…): `patch` is applied to the
 * record in every cached list/detail under `root` at once; rolls back on failure. Called as `mutate(id)`.
 */
export function useCrmPatchById<TData = unknown>(root: QueryKey, mutationFn: (id: string) => Promise<TData>, patch: () => Record<string, unknown>, meta: CrmMutationMeta, scope: CrmScope = defaultScope(root)) {
    return useOptimisticMutation<TData, string>({ roots: [root], alsoInvalidate: crmScopeKeys(scope), meta, mutationFn, apply: (qc, id) => patchEntity(qc, root, id, patch()) });
}

/** Optimistic archive: the record leaves every cached list and its open detail page shows it as archived at once. */
export function useCrmArchive<TData = unknown>(root: QueryKey, mutationFn: (id: string) => Promise<TData>, meta: CrmMutationMeta, scope: CrmScope = defaultScope(root)) {
    return useOptimisticMutation<TData, string>({
        roots: [root], alsoInvalidate: crmScopeKeys(scope), meta, mutationFn,
        apply: (qc, id) => { removeEntity(qc, root, id); patchEntity(qc, root, id, { archived_at: new Date().toISOString() }); },
    });
}

