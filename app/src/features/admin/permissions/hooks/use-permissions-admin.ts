import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useEntityRemove } from "@/lib/query/optimistic";
import { SESSION_QUERY_KEY } from "@/features/session/hooks/use-session";
import { STALE } from "@/lib/query/stale";
import * as service from "../services/permissions.services";
import { useInvalidateKeys } from "@/lib/query/use-invalidate-keys";

export const useCatalog = (params: Record<string, unknown> = {}, enabled = true) =>
    useQuery({ queryKey: ["admin", "permissions", "catalog", params], queryFn: () => service.getCatalog({ limit: 2000, ...params }), placeholderData: keepPreviousData, staleTime: STALE.static, enabled });

export const useGrants = (params: Record<string, unknown>, enabled = true) =>
    useQuery({ queryKey: ["admin", "grants", params], queryFn: () => service.getGrants(params), enabled });

/** The grant may be the caller's own */
const useInvalidate = () => useInvalidateKeys(["admin", "grants"], ["admin", "members"], SESSION_QUERY_KEY);

export const useCreateGrant = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.createGrant, meta: { errorTitle: "Could not create grant" }, onSettled: invalidate });
};
/** Optimistic: the exception disappears at once (from grant lists and the member detail). */
export const useRevokeGrant = () =>
    useEntityRemove({ root: ["admin", "grants"], alsoInvalidate: [["admin", "members"], SESSION_QUERY_KEY], mutationFn: service.revokeGrant, meta: { errorTitle: "Could not remove the exception" } });
export const useSimulate = () => useMutation({ mutationFn: service.simulate, meta: { errorTitle: "Could not simulate" } });
