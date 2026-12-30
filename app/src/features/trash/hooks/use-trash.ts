import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { removeEntity, useOptimisticMutation } from "@/lib/query/optimistic";
import * as service from "../services/trash.services";
import type { TrashListParams, TrashModule } from "../interfaces/trash.interfaces";

export const TRASH_KEY = ["trash"] as const;
const SETTINGS_KEY = [...TRASH_KEY, "settings"] as const;

export const useTrash = (params: TrashListParams) =>
    useQuery({ queryKey: [...TRASH_KEY, "list", params], queryFn: () => service.getTrash(params), placeholderData: keepPreviousData });

/**
 * Restore / delete forever: the row leaves the trash at once and comes back if the API refuses. Everything else is
 * refreshed when it settles (the restored record shows up again in its app's lists).
 */
export const useRestoreTrashItem = () =>
    useOptimisticMutation({
        roots: [TRASH_KEY],
        alsoInvalidate: [[]],
        meta: { errorTitle: "Could not restore" },
        mutationFn: service.restoreTrashItem,
        apply: (qc, v) => removeEntity(qc, TRASH_KEY, v.id),
    });

export const usePurgeTrashItem = () =>
    useOptimisticMutation({
        roots: [TRASH_KEY],
        meta: { errorTitle: "Could not delete permanently" },
        mutationFn: service.purgeTrashItem,
        apply: (qc, v) => removeEntity(qc, TRASH_KEY, v.id),
    });

export const useEmptyTrash = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.emptyTrash,
        meta: { errorTitle: "Could not empty the trash" },
        onSettled: () => qc.invalidateQueries({ queryKey: TRASH_KEY }),
    });
};

export const useTrashSettings = (enabled = true) => useQuery({ queryKey: SETTINGS_KEY, queryFn: service.getTrashSettings, enabled });

export const useUpdateTrashDefault = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.updateTrashDefault,
        meta: { errorTitle: "Could not save the trash period", errorToast: false },
        onSuccess: (data) => qc.setQueryData(SETTINGS_KEY, data),
        onSettled: () => qc.invalidateQueries({ queryKey: TRASH_KEY }),
    });
};

export const useUpdateAppTrashSettings = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.updateAppTrashSettings,
        meta: { errorTitle: "Could not save the trash period", errorToast: false },
        onSettled: () => qc.invalidateQueries({ queryKey: TRASH_KEY }),
    });
};

export type { TrashModule };
