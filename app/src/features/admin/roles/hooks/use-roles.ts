import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SESSION_QUERY_KEY } from "@/features/session/hooks/use-session";
import { STALE } from "@/lib/query/stale";
import * as service from "../services/roles.services";

const KEY = ["admin", "roles"] as const;

export const useRoles = (params: Record<string, unknown>, options: { enabled?: boolean } = {}) =>
    useQuery({ queryKey: [...KEY, "list", params], queryFn: () => service.getRoles(params), placeholderData: keepPreviousData, enabled: options.enabled ?? true });

/** Published roles that can be assigned (templates + custom), for pickers. */
export const useAssignableRoles = (enabled = true) =>
    useQuery({
        queryKey: [...KEY, "assignable"],
        queryFn: async () => (await service.getRoles({ status: "PUBLISHED", limit: 200, order_by: "name", order_direction: "asc" })).data.filter((r) => r.type !== "CUSTOMER_PORTAL"),
        enabled,
        staleTime: STALE.options,
    });

export const useRole = (id: string | undefined) => useQuery({ queryKey: [...KEY, "detail", id], queryFn: () => service.getRole(id as string), enabled: !!id });

/** One published version (permissions as they were published); versions never change, so it is cached for good. */
export const useRoleVersion = (id: string | undefined, version: number | null) =>
    useQuery({ queryKey: [...KEY, "detail", id, "version", version], queryFn: () => service.getRoleVersion(id as string, version as number), enabled: !!id && !!version, staleTime: Infinity });

function useInvalidate() {
    const qc = useQueryClient();
    return () => {
        qc.invalidateQueries({ queryKey: KEY });
        // A role's permissions are the effective permissions of everyone holding it (member pages) and maybe of the caller.
        qc.invalidateQueries({ queryKey: ["admin", "members"] });
        qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
    };
}

export const useCreateRole = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.createRole, meta: { errorTitle: "Could not create role" }, onSettled: invalidate });
};
/** `errorToast: false` when autosaved (the role page shows failures in its <SaveStatus />). */
export const useUpdateRole = (errorToast = true) => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.updateRole, meta: { errorTitle: "Could not update the role", errorToast }, onSettled: invalidate });
};
export const usePublishRole = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.publishRole, meta: { errorTitle: "Could not publish role" }, onSettled: invalidate });
};
/** Drop the organization's changes to a system role (back to the platform defaults). */
export const useResetRole = () => {
    const qc = useQueryClient();
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: service.resetRole,
        meta: { errorTitle: "Could not reset the role" },
        // The reset role is the new baseline at once, so the role page's permission autosave sees nothing to save
        // (otherwise it sits on "Saving…" until the refetch lands).
        onSuccess: (fresh, id) => qc.setQueryData([...KEY, "detail", id], fresh),
        onSettled: invalidate,
    });
};
export const useDeprecateRole = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.deprecateRole, meta: { errorTitle: "Could not deprecate role" }, onSettled: invalidate });
};

/** Who holds a custom role (for the delete dialog); always fresh when the dialog opens. */
export const useRoleUsage = (id: string | undefined, enabled = true) =>
    useQuery({ queryKey: [...KEY, "detail", id, "usage"], queryFn: () => service.getRoleUsage(id as string), enabled: !!id && enabled, staleTime: 0 });

/** Delete a custom role, moving or removing everyone who holds it. Errors are shown in the dialog. */
export const useDeleteRole = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.deleteRole,
        meta: { errorToast: false },
        // The deleted role's page is still mounted until the dialog navigates away, so its queries are left out of the refresh
        // (refetching them would 404); unused, they expire from the cache.
        onSettled: (_r, _e, v) => {
            qc.invalidateQueries({ queryKey: KEY, predicate: (q) => q.queryKey[3] !== v.id });
            qc.invalidateQueries({ queryKey: ["admin", "members"] });
            qc.invalidateQueries({ queryKey: ["admin", "invitations"] });
            qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
        },
    });
};
