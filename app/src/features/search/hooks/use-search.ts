import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { globalSearch } from "../services/search.services";
import type { SearchParams } from "../interfaces/search.interfaces";

export const SEARCH_KEY = ["global-search"] as const;

/** Global search across apps; runs from 2 characters. Keeps the previous results while the next ones load. */
export const useGlobalSearch = (params: SearchParams, enabled = true) =>
    useQuery({
        queryKey: [...SEARCH_KEY, params],
        queryFn: () => globalSearch(params),
        enabled: enabled && params.q.trim().length >= 2,
        placeholderData: keepPreviousData,
        staleTime: 15_000,
    });
