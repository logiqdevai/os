import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { patchEntity, removeEntity, useOptimisticMutation, type EntityPatchVars } from "@/lib/query/optimistic";
import { markTimeDependentsStale, TIME_KEY } from "@/features/time/settings/hooks/use-time-settings";
import * as service from "../services/time-entries.services";

const KEY = [...TIME_KEY, "entries"] as const;

export const useTimeEntries = (params: Record<string, unknown>, enabled = true) =>
    useQuery({ queryKey: [...KEY, "list", params], queryFn: () => service.getTimeEntries(params), placeholderData: keepPreviousData, enabled });
export const useTimeEntry = (id: string | undefined) => useQuery({ queryKey: [...KEY, "detail", id], queryFn: () => service.getTimeEntry(id as string), enabled: !!id });

/**
 * Entry writes change week grids, timesheets, reports and unbilled time: the Time records cache (not its configuration)
 * is refreshed when a write settles, and Projects / Tasks hour totals are marked stale. No success toasts (the lists
 * show the result); failures are toasted once globally (meta.errorTitle).
 */
function useTimeMutation<A, R>(fn: (a: A) => Promise<R>, errorTitle: string, errorToast = true) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: fn,
        meta: { errorTitle, errorToast },
        onSettled: () => {
            qc.invalidateQueries({ queryKey: TIME_KEY });
            markTimeDependentsStale(qc);
        },
    });
}
/** Optimistic entry write over the Time records cache; on success Projects / Tasks hour totals are marked stale. */
function useTimeOptimistic<TVars, TData>(mutationFn: (v: TVars) => Promise<TData>, errorTitle: string, apply: (qc: QueryClient, vars: TVars) => void, errorToast = true) {
    const qc = useQueryClient();
    return useOptimisticMutation<TData, TVars>({ roots: [TIME_KEY], meta: { errorTitle, errorToast }, mutationFn, apply, onDone: () => markTimeDependentsStale(qc) });
}
type UpdateEntryVars = EntityPatchVars<Omit<Parameters<typeof service.updateTimeEntry>[0], "id">>;

/** Creating needs the server's computed rate and status: not optimistic; the dialog closes on success. */
export const useCreateTimeEntry = () => useTimeMutation(service.createTimeEntry, "Could not log time");
/**
 * Optimistic: the row shows the new values at once in every entries list; `optimistic` carries display objects.
 * `inline: true` for the autosaving edit dialog (its <SaveStatus /> shows failures instead of a toast).
 */
export const useUpdateTimeEntry = ({ inline = false }: { inline?: boolean } = {}) =>
    useTimeOptimistic<UpdateEntryVars, unknown>(
        ({ optimistic: _o, ...body }) => service.updateTimeEntry(body as Parameters<typeof service.updateTimeEntry>[0]),
        "Could not save time",
        (qc, { id, optimistic, ...body }) => patchEntity(qc, TIME_KEY, id, { ...(body as object), ...(optimistic ?? {}) }),
        !inline,
    );
export const useDeleteTimeEntry = () => useTimeOptimistic(service.deleteTimeEntry, "Could not delete the entry", (qc, id: string) => removeEntity(qc, TIME_KEY, id));
export const useApproveTimeEntry = () => useTimeOptimistic(service.approveTimeEntry, "Could not approve the entry", (qc, id: string) => patchEntity(qc, TIME_KEY, id, { status: "APPROVED" }));
export const useRejectTimeEntry = () =>
    useTimeOptimistic(service.rejectTimeEntry, "Could not reject the entry", (qc, { id }: { id: string; reason: string }) => patchEntity(qc, TIME_KEY, id, { status: "REJECTED" }));
export const useUnlockTimeEntry = () =>
    useTimeOptimistic(service.unlockTimeEntry, "Could not unlock the entry", (qc, { id }: { id: string; reason: string }) => patchEntity(qc, TIME_KEY, id, { is_locked: false }));
/** The week grid keeps its own draft (the cells already show the values); this refreshes totals after saving. */
export const useSaveWeekGrid = ({ inline = false }: { inline?: boolean } = {}) => useTimeMutation(service.saveWeekGrid, "Could not save the week", !inline);
