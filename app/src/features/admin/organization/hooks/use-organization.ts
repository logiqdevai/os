import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { OrganizationModuleRow } from "../interfaces/organization.interfaces";
import { useOptimisticMutation } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import { SESSION_QUERY_KEY } from "@/features/session/hooks/use-session";
import * as service from "../services/organization.services";

const KEY = ["admin", "organization"] as const;

export const useOrganization = () => useQuery({ queryKey: [...KEY, "profile"], queryFn: service.getOrganization, staleTime: STALE.config });
export const useOrganizationModules = () => useQuery({ queryKey: [...KEY, "modules"], queryFn: service.getModules, staleTime: STALE.config });

function useInvalidate() {
    const qc = useQueryClient();
    return () => {
        qc.invalidateQueries({ queryKey: KEY });
        // Name, logo and enabled modules feed the app shell through the session bootstrap.
        qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
    };
}

/** Autosaved by Organization settings (failures show in its <SaveStatus />, no toast). */
export const useUpdateOrganization = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.updateOrganization, meta: { errorToast: false }, onSettled: invalidate });
};
/** Autosaved by Branding (failures show in its <SaveStatus />, no toast). */
export const useUpdateBranding = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.updateBranding, meta: { errorToast: false }, onSettled: invalidate });
};
export const useUploadLogo = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.uploadLogo, meta: { errorTitle: "Could not upload the logo" }, onSettled: invalidate });
};
export const useRemoveLogo = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.removeLogo, meta: { errorTitle: "Could not remove the logo" }, onSettled: invalidate });
};
/** Optimistic: the module switch flips at once. */
export const useSetModule = () =>
    useOptimisticMutation({
        roots: [[...KEY, "modules"]],
        alsoInvalidate: [KEY, SESSION_QUERY_KEY],
        mutationFn: service.setModule,
        meta: { errorTitle: "Could not change the module" },
        apply: (qc, v) => qc.setQueryData<OrganizationModuleRow[]>([...KEY, "modules"], (rows) => rows?.map((r) => (r.module === v.module ? { ...r, enabled: v.enabled } : r))),
    });
