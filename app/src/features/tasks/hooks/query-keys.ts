/**
 * Query keys of the Tasks module (one factory, used by the queries, the mutations and by other modules that must
 * refresh tasks). Kept free of imports so any module can depend on it without import cycles.
 */
export const TASKS_KEY = ["tasks"] as const;

/** Setup data that changes only through Tasks settings (long `staleTime`, refreshed by setup writes only). */
const CONFIG_PARTS = ["statuses", "workflows", "types", "labels"] as const;
/** Records and everything computed from them (refreshed by every task write). */
const RECORD_PARTS = ["list", "board", "detail", "lookup", "activity", "comments", "recurrence", "workload", "report", "cycles", "cycle", "releases", "release"] as const;

export const taskKeys = {
    all: TASKS_KEY,
    part: (part: (typeof CONFIG_PARTS)[number] | (typeof RECORD_PARTS)[number], ...rest: unknown[]) => [...TASKS_KEY, part, ...rest] as const,
    /** Roots of the setup queries (long staleTime; refreshed by setup writes). */
    config: CONFIG_PARTS.map((p) => [...TASKS_KEY, p] as const),
    /** Roots of every record query (not setup): what a task write invalidates. */
    records: RECORD_PARTS.map((p) => [...TASKS_KEY, p] as const),
};
