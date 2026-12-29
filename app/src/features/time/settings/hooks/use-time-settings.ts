import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { patchEntity, useOptimisticMutation } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import { PROJECTS_KEY } from "@/features/projects/hooks/query-keys";
import { TASKS_KEY } from "@/features/tasks/hooks/query-keys";
import { SUPPORT_KEY } from "@/features/support/hooks/use-support";
import { memberOptionsKey } from "@/features/admin/members/hooks/use-members";
import type { TimeTrackingSettings } from "../interfaces/time-settings.interfaces";
import * as service from "../services/time-settings.services";

/** Root query key of the Time area's records (entries, weeks, timesheets, reports, timer…): entry writes invalidate it. */
export const TIME_KEY = ["time"] as const;
/**
 * Time configuration (organization rules, activity types, per-project settings): a separate root, so the frequent entry
 * and week-grid writes under TIME_KEY do not refetch it; configuration writes refresh both roots.
 */
export const TIME_CONFIG_KEY = ["time-config"] as const;
const KEY = TIME_CONFIG_KEY;

/**
 * Time writes change the logged hours that Projects (budget burn, portfolio), Tasks and support tickets (time spent) show. Mark those
 * caches stale without refetching them here (they are not on Time screens): they refresh when next shown.
 */
export function markTimeDependentsStale(qc: QueryClient) {
    qc.invalidateQueries({ queryKey: PROJECTS_KEY, refetchType: "none" });
    qc.invalidateQueries({ queryKey: TASKS_KEY, refetchType: "none" });
    // Ticket pages show the time spent on the ticket (18 §8) and log time from it: refetch an open ticket page at once.
    qc.invalidateQueries({ queryKey: [...SUPPORT_KEY, "ticket"], refetchType: "active" });
}

export const useTimeSettings = (enabled = true) => useQuery({ queryKey: [...KEY, "org"], queryFn: service.getTimeSettings, enabled, staleTime: STALE.config });
export const useActivityTypes = (includeArchived = false) =>
    useQuery({ queryKey: [...KEY, "activity-types", includeArchived], queryFn: () => service.getActivityTypes(includeArchived), staleTime: STALE.config });
/** Project / task / member pickers live under the owning module's root, so its writes (rename, archive…) refresh them. */
export const useTimeProjects = (search?: string) =>
    useQuery({ queryKey: [...PROJECTS_KEY, "options", "time", search ?? ""], queryFn: () => service.getTimeProjects(search), staleTime: STALE.options });
export const useTimeTasks = (projectId?: string | null, search?: string) =>
    useQuery({ queryKey: [...TASKS_KEY, "options", "time", projectId ?? "", search ?? ""], queryFn: () => service.getTimeTasks(projectId, search), enabled: !!projectId, staleTime: STALE.options });
/** Support tickets (13) for the entry form; under Support's root so ticket changes refresh the picker. */
export const useTimeTickets = (projectId?: string | null, search?: string, enabled = true) =>
    useQuery({ queryKey: [...SUPPORT_KEY, "options", "time", projectId ?? "", search ?? ""], queryFn: () => service.getTimeTickets(projectId, search), enabled, staleTime: STALE.options });
export const useTimeMembers = (scope: "team" | "all" = "all", enabled = true) =>
    useQuery({ queryKey: memberOptionsKey("time", scope), queryFn: () => service.getTimeMembers(scope), enabled, staleTime: STALE.options });

export const useProjectTimeSettings = (search?: string) =>
    useQuery({ queryKey: [...KEY, "project-settings", search ?? ""], queryFn: () => service.getProjectTimeSettings(search), placeholderData: keepPreviousData });

/*
 * Settings writes: no success toasts (autosave shows <SaveStatus />, lists change in place); failures are toasted once
 * globally unless `inline` (the form shows the error itself). Entries show activity type names, so records refresh too.
 */
function useSettingsMutation<A, R>(fn: (a: A) => Promise<R>, errorTitle: string, errorToast = true) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: fn,
        meta: { errorTitle, errorToast },
        onSettled: () => {
            qc.invalidateQueries({ queryKey: KEY });
            qc.invalidateQueries({ queryKey: TIME_KEY });
        },
    });
}
/** Organization rules: optimistic (pickers that read the rules see them at once). */
export const useUpdateTimeSettings = ({ inline = false }: { inline?: boolean } = {}) =>
    useOptimisticMutation({
        roots: [KEY],
        meta: { errorTitle: "Could not save the time settings", errorToast: !inline },
        mutationFn: service.updateTimeSettings,
        apply: (qc, dto) => qc.setQueryData<TimeTrackingSettings>([...KEY, "org"], (s) => (s ? ({ ...s, ...dto } as TimeTrackingSettings) : s)),
    });
export const useCreateActivityType = () => useSettingsMutation(service.createActivityType, "Could not add the activity type");
export const useUpdateActivityType = () =>
    useOptimisticMutation({ roots: [KEY], alsoInvalidate: [TIME_KEY], meta: { errorTitle: "Could not update the activity type" }, mutationFn: service.updateActivityType, apply: (qc, { id, ...dto }) => patchEntity(qc, KEY, id, dto) });
/** Archive / restore toggle: the row flips at once. */
export const useArchiveActivityType = () =>
    useOptimisticMutation({
        roots: [KEY],
        meta: { errorTitle: "Could not update the activity type" },
        mutationFn: service.archiveActivityType,
        apply: (qc, { id, restore }) => patchEntity(qc, KEY, id, { archived_at: restore ? null : new Date().toISOString() }),
    });
/** Per-project billing defaults: the row shows the new values at once; `inline` for the autosaving dialog. */
export const useUpdateProjectTimeSettings = ({ inline = false }: { inline?: boolean } = {}) =>
    useOptimisticMutation({
        roots: [KEY],
        meta: { errorTitle: "Could not save the project settings", errorToast: !inline },
        mutationFn: service.updateProjectTimeSettings,
        apply: (qc, { projectId, ...dto }) =>
            patchEntity<{ settings: Record<string, unknown> | null }>(qc, KEY, projectId, (row) => ({ ...row, settings: { ...(row.settings ?? {}), ...dto } })),
    });
