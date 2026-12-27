import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SsoConfiguration } from "../interfaces/sso.interfaces";
import { useEntityRemove, useEntityUpdate, useOptimisticMutation } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import * as service from "../services/sso.services";

const KEY = ["admin", "sso"] as const;

export const useSsoConfigurations = () => useQuery({ queryKey: KEY, queryFn: service.getSsoConfigurations, staleTime: STALE.config });

function useInvalidate() {
    const qc = useQueryClient();
    return () => qc.invalidateQueries({ queryKey: KEY });
}

export const useCreateSsoConfiguration = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.createSsoConfiguration, meta: { errorTitle: "Could not create SSO configuration" }, onSettled: invalidate });
};
export const useUpdateSsoConfiguration = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.updateSsoConfiguration, meta: { errorTitle: "Could not update SSO configuration" }, onSettled: invalidate });
};
/** Optimistic: the auto-provision switch / name change at once. */
export const useUpdateSsoSettings = () => useEntityUpdate({ root: KEY, mutationFn: service.updateSsoSettings, meta: { errorTitle: "Could not update the SSO settings" } });
/** Test sign-in: the browser leaves for the identity provider and comes back to /admin/sso?sso_test=<id>. */
export const useStartSsoTest = () => useMutation({ mutationFn: service.startSsoTest, meta: { errorTitle: "Could not start the test sign-in" }, onSuccess: (res) => window.location.assign(res.url) });
/** Optimistic: the provider disappears at once. */
export const useDeleteSsoConfiguration = () => useEntityRemove({ root: KEY, mutationFn: service.deleteSsoConfiguration, meta: { errorTitle: "Could not delete the SSO provider" } });
export const useAddGroupMapping = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.addGroupMapping, meta: { errorTitle: "Could not add group mapping" }, onSettled: invalidate });
};
export const useUpdateGroupMapping = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.updateGroupMapping, meta: { errorTitle: "Could not update group mapping" }, onSettled: invalidate });
};
/** Optimistic: the mapping disappears at once. */
export const useDeleteGroupMapping = () =>
    useOptimisticMutation({ roots: [KEY], mutationFn: service.deleteGroupMapping, meta: { errorTitle: "Could not delete the group mapping" }, apply: (qc, v) => qc.setQueryData<{ data: SsoConfiguration[] }>(KEY, (res) => res && { ...res, data: res.data.map((c) => (c.id === v.configId ? { ...c, group_mappings: c.group_mappings.filter((m) => m.id !== v.mappingId) } : c)) }) });
export const useCreateScimToken = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.createScimToken, meta: { errorTitle: "Could not create the SCIM token" }, onSettled: invalidate });
};
export const useRotateScimToken = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.rotateScimToken, meta: { errorTitle: "Could not rotate the SCIM token" }, onSettled: invalidate });
};
/** Optimistic: the token disappears at once. */
export const useRevokeScimToken = () =>
    useOptimisticMutation({ roots: [KEY], mutationFn: service.revokeScimToken, meta: { errorTitle: "Could not revoke the SCIM token" }, apply: (qc, v) => qc.setQueryData<{ data: SsoConfiguration[] }>(KEY, (res) => res && { ...res, data: res.data.map((c) => (c.id === v.configId ? { ...c, scim: { ...c.scim, tokens: c.scim.tokens.filter((t) => t.id !== v.tokenId) } } : c)) }) });
