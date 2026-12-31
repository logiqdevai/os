import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SESSION_QUERY_KEY } from "@/features/session/hooks/use-session";
import { createOrganization } from "@/features/session/services/session.services";
import * as service from "../services/organizations.services";

export const MY_ORGANIZATIONS_KEY = ["my-organizations"] as const;

/**
 * The signed-in user's organizations. While a copy into one of them runs (01 §149), it refetches every 2 seconds
 * so its progress and summary appear without a reload.
 */
export function useMyOrganizations({ enabled = true }: { enabled?: boolean } = {}) {
    return useQuery({
        queryKey: MY_ORGANIZATIONS_KEY,
        enabled,
        queryFn: service.getMyOrganizations,
        refetchInterval: (q) => (q.state.data?.some((o) => o.copy && (o.copy.status === "QUEUED" || o.copy.status === "RUNNING")) ? 2000 : false),
    });
}

export function useRemoveOrganization() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.removeOrganization,
        meta: { errorTitle: "Could not remove the organization" },
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: MY_ORGANIZATIONS_KEY });
            qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
        },
    });
}

/**
 * Create an organization from an existing one (01 §149). Unlike a plain create, the app stays where it is: the copy
 * runs in the background and the person opens the new organization from the progress view once it is done.
 */
export function useCreateOrganizationCopy() {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: createOrganization,
        meta: { errorTitle: "Could not create the organization" },
        onSuccess: () => qc.invalidateQueries({ queryKey: MY_ORGANIZATIONS_KEY }),
    });
}
