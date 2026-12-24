/**
 * Query keys of the Projects module (one factory, used by the queries, the mutations and by other modules that must
 * refresh projects). Kept free of imports so any module can depend on it without import cycles.
 */
export const PROJECTS_KEY = ["projects"] as const;

/** Setup data that changes only through Projects settings (long `staleTime`, refreshed by setup writes only). */
const CONFIG_PARTS = ["types", "statuses", "templates"] as const;
/** Records and everything computed from them (refreshed by every project write). */
const RECORD_PARTS = ["list", "detail", "lookup", "favorites", "portfolio", "milestones", "raid", "workload", "timeline", "governance", "children"] as const;

export const projectKeys = {
    all: PROJECTS_KEY,
    part: (part: (typeof CONFIG_PARTS)[number] | (typeof RECORD_PARTS)[number], ...rest: unknown[]) => [...PROJECTS_KEY, part, ...rest] as const,
    /** Roots of the setup queries (long staleTime; refreshed by setup writes). */
    config: CONFIG_PARTS.map((p) => [...PROJECTS_KEY, p] as const),
    /** Roots of every record query (not setup): what a project write invalidates. */
    records: RECORD_PARTS.map((p) => [...PROJECTS_KEY, p] as const),
};
