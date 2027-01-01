/**
 * How long cached data counts as fresh before a newly mounted screen refetches it (TanStack Query `staleTime`).
 *
 * The default (0) is right for records and lists: another user, the REST API or MCP may change them at any moment, so
 * opening a screen shows the cache at once and refreshes it in the background. Data that changes only through admin
 * screens of this app (whose mutations invalidate it) can stay fresh longer, which removes a request on every mount of
 * every form, picker and filter bar that reads it.
 */
export const STALE = {
    /** Session: user, organizations, permissions, modules (also refetched on window focus). */
    session: 60_000,
    /** Org-wide configuration: catalogs, pipelines, statuses, types, categories, custom fields, settings, tags. */
    config: 5 * 60_000,
    /** Dropdown / picker options built from records (people, teams, branches, lookups by search term). */
    options: 60_000,
    /** Static server catalogs that only change with a deploy (permission catalog, event types, providers). */
    static: Infinity,
} as const;

/** Guide content only changes with a deploy: keep it for the whole visit. */
export const STATIC = { staleTime: Infinity, gcTime: 60 * 60_000 } as const;
