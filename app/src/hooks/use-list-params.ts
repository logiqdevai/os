import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * URL-synced list state (page, search, filters) so list views are shareable. Search is debounced.
 * Usage: `const { params, page, setPage, search, setSearch, filters, setFilter, setFilters } = useListParams({ limit: 25 })`
 * then pass `params` to the list query.
 */
export function useListParams(defaults: { limit?: number; filters?: Record<string, string> } = {}) {
    const [sp, setSp] = useSearchParams();
    const [searchInput, setSearchInput] = useState(sp.get("q") ?? "");

    const page = Number(sp.get("page") ?? 1) || 1;
    const search = sp.get("q") ?? "";

    useEffect(() => {
        const t = setTimeout(() => {
            if (searchInput === search) return;
            setSp((prev) => {
                const next = new URLSearchParams(prev);
                if (searchInput) next.set("q", searchInput);
                else next.delete("q");
                next.delete("page");
                return next;
            }, { replace: true });
        }, 300);
        return () => clearTimeout(t);
    }, [searchInput, search, setSp]);

    const filters = useMemo(() => {
        const out: Record<string, string> = { ...(defaults.filters ?? {}) };
        sp.forEach((v, k) => {
            if (k !== "page" && k !== "q") out[k] = v;
        });
        return out;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sp]);

    const setPage = useCallback((p: number) => setSp((prev) => {
        const next = new URLSearchParams(prev);
        if (p > 1) next.set("page", String(p));
        else next.delete("page");
        return next;
    }), [setSp]);

    /**
     * A filter is kept out of the URL when it equals its default (no default = "all"). A filter with a default other than
     * "all" (e.g. the inbox's "unread" tab) stores "all" explicitly, otherwise choosing "All" would fall back to the default.
     */
    const writeFilter = useCallback((next: URLSearchParams, key: string, value: string | null | undefined) => {
        const fallback = defaults.filters?.[key] ?? "all";
        if (value && value !== fallback) next.set(key, value);
        else next.delete(key);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const setFilter = useCallback((key: string, value: string | null | undefined) => setSp((prev) => {
        const next = new URLSearchParams(prev);
        writeFilter(next, key, value);
        next.delete("page");
        return next;
    }), [setSp, writeFilter]);

    /** Set several filters in one URL update (calling setFilter in a loop keeps only the last one: react-router's updater sees the render-time params). */
    const setFilters = useCallback((values: Record<string, string | null | undefined>) => setSp((prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(values)) writeFilter(next, key, value);
        next.delete("page");
        return next;
    }), [setSp, writeFilter]);

    const params = useMemo(() => {
        const p: Record<string, string | number> = { page, limit: defaults.limit ?? 25 };
        if (search) p.search = search;
        for (const [k, v] of Object.entries(filters)) if (v && v !== "all") p[k] = v;
        return p;
    }, [page, search, filters, defaults.limit]);

    return { params, page, setPage, search: searchInput, setSearch: setSearchInput, filters, setFilter, setFilters };
}
