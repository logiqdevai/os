import { useQuery } from "@tanstack/react-query";
import * as s from "../services/api-reference.services";

const KEY = ["api-reference"] as const;
/** The reference only changes with a deploy: keep it for the whole visit. */
const STATIC = { staleTime: Infinity, gcTime: 60 * 60_000 } as const;

export const useApiReferenceNav = () => useQuery({ queryKey: [...KEY, "nav"], queryFn: s.getApiReferenceNav, ...STATIC });
export const useApiOperation = (tag: string | undefined, slug: string | undefined) =>
    useQuery({ queryKey: [...KEY, "operation", tag, slug], queryFn: () => s.getApiOperation(tag as string, slug as string), enabled: !!tag && !!slug, retry: false, ...STATIC });
