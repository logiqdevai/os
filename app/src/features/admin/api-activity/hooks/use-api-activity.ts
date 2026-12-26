import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { patchEntity, useOptimisticMutation } from "@/lib/query/optimistic";
import * as service from "../services/api-activity.services";

const KEY = ["admin", "api-activity"] as const;

export const useApiCalls = (params: Record<string, unknown>) =>
    useQuery({ queryKey: [...KEY, "list", params], queryFn: () => service.getApiCalls(params), placeholderData: keepPreviousData,
        // New calls (incl. ones awaiting confirmation) arrive on page 1; older pages do not change. Paused in background tabs (TanStack default).
        refetchInterval: Number(params.page ?? 1) > 1 ? false : 30_000 });

function useInvalidate() {
    const qc = useQueryClient();
    return () => {
        qc.invalidateQueries({ queryKey: KEY });
        qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    };
}

export const useConfirmApiCall = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: service.confirmApiCall, meta: { errorTitle: "Could not confirm the call" }, onSettled: invalidate });
};
/** Optimistic: the call shows Rejected at once (confirming runs the tool, so it waits for the result). */
export const useRejectApiCall = () =>
    useOptimisticMutation({ roots: [KEY], alsoInvalidate: [["admin", "overview"]], mutationFn: service.rejectApiCall, meta: { errorTitle: "Could not reject the call" }, apply: (qc, id) => patchEntity(qc, KEY, id, { status: "REJECTED" }) });
