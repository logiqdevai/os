import { keepPreviousData, useMutation, useMutationState, useQuery, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import * as service from "../services/tasks.services";
import { patchEntity, removeEntity, useOptimisticMutation } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import { projectKeys } from "@/features/projects/hooks/query-keys";
import { memberOptionsKey } from "@/features/admin/members/hooks/use-members";
import { TASKS_KEY, taskKeys } from "./query-keys";
import type { BoardData, MemberRef, TaskComment, TaskDetail, TaskRef, TaskStatus } from "../interfaces/tasks.interfaces";

export { TASKS_KEY, taskKeys };
type Params = Record<string, unknown>;

export const useTasks = (params: Params, enabled = true) =>
    useQuery({ queryKey: [...TASKS_KEY, "list", params], queryFn: () => service.getTasks(params), placeholderData: keepPreviousData, enabled });
export const useBoard = (params: Params) => useQuery({ queryKey: [...TASKS_KEY, "board", params], queryFn: () => service.getBoard(params) });
export const useTask = (id: string | undefined) => useQuery({ queryKey: [...TASKS_KEY, "detail", id], queryFn: () => service.getTask(id as string), enabled: !!id });
export const useTaskLookup = (params: Params, enabled = true) => useQuery({ queryKey: [...TASKS_KEY, "lookup", params], queryFn: () => service.lookupTasks(params), enabled });
export const useTaskPeople = (search: string, enabled = true) =>
    useQuery({ queryKey: memberOptionsKey("tasks", search), queryFn: () => service.getTaskPeople({ search: search || undefined }), enabled, staleTime: STALE.options });
export const useTaskActivity = (id: string | undefined) => useQuery({ queryKey: [...TASKS_KEY, "activity", id], queryFn: () => service.getTaskActivity(id as string), enabled: !!id });
/** Repeat rule of a task (or of its original when it is a copy). */
export const useTaskRecurrence = (id: string | undefined) => useQuery({ queryKey: [...TASKS_KEY, "recurrence", id], queryFn: () => service.getTaskRecurrence(id as string), enabled: !!id });
export const useTaskComments = (id: string | undefined) => useQuery({ queryKey: [...TASKS_KEY, "comments", id], queryFn: () => service.getTaskComments(id as string), enabled: !!id });
export const useTaskWorkload = (params: Params) => useQuery({ queryKey: [...TASKS_KEY, "workload", params], queryFn: () => service.getTaskWorkload(params) });
export const useTaskReport = (params: Params) =>
    useQuery({ queryKey: [...TASKS_KEY, "report", params], queryFn: () => service.getTaskReport(params), placeholderData: keepPreviousData });
/** `includeArchived` (setup page): archived statuses / types / labels too, so they can be restored. */
export const useTaskStatuses = (teamId: string | null | undefined, enabled = true, includeArchived = false) =>
    useQuery({
        queryKey: [...TASKS_KEY, "statuses", teamId ?? "none", ...(includeArchived ? ["with-archived"] : [])],
        queryFn: () => service.getTaskStatuses({ team_id: teamId ?? "none", ...(includeArchived && { include_archived: true }) }),
        enabled,
        staleTime: STALE.config,
    });
export const useWorkflows = (enabled = true) => useQuery({ queryKey: [...TASKS_KEY, "workflows"], queryFn: service.getWorkflows, staleTime: STALE.config, enabled });
export const useTaskTypes = (includeArchived = false) =>
    useQuery({ queryKey: [...TASKS_KEY, "types", ...(includeArchived ? ["with-archived"] : [])], queryFn: () => service.getTaskTypes(includeArchived ? { include_archived: true } : {}), staleTime: STALE.config });
export const useTaskLabels = (includeArchived = false) =>
    useQuery({ queryKey: [...TASKS_KEY, "labels", ...(includeArchived ? ["with-archived"] : [])], queryFn: () => service.getTaskLabels(includeArchived ? { include_archived: true } : {}), staleTime: STALE.config });
export const useCycles = (params: Params) => useQuery({ queryKey: [...TASKS_KEY, "cycles", params], queryFn: () => service.getCycles(params), placeholderData: keepPreviousData });
export const useCycle = (id: string | undefined) => useQuery({ queryKey: [...TASKS_KEY, "cycle", id], queryFn: () => service.getCycle(id as string), enabled: !!id });
export const useReleases = (params: Params) => useQuery({ queryKey: [...TASKS_KEY, "releases", params], queryFn: () => service.getReleases(params), placeholderData: keepPreviousData });
export const useRelease = (id: string | undefined) => useQuery({ queryKey: [...TASKS_KEY, "release", id], queryFn: () => service.getRelease(id as string), enabled: !!id });

/** Task records + the project records that roll tasks up (progress, timelines): what a task write refreshes. */
const RECORDS: QueryKey[] = [...taskKeys.records, ...projectKeys.records];
/** Setup writes (statuses, types, labels) refresh the whole area: records show their names and colours. */
const ALL: QueryKey[] = [TASKS_KEY, ...projectKeys.records];
/** A comment changes only its thread, the activity feed and the comment count on the detail. */
const THREAD: QueryKey[] = [taskKeys.part("comments"), taskKeys.part("activity"), taskKeys.part("detail")];

/**
 * Non-optimistic task mutation (creations and server-computed results): refreshes task records (and project rollups)
 * when it settles — setup data (statuses, labels, people…) is left alone. No success toast (the UI shows the result);
 * a failure is toasted once by the global MutationCache.
 */
function useTaskMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>, errorTitle: string, errorToast = true, keys: QueryKey[] = RECORDS) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: fn,
        meta: { errorTitle, errorToast },
        onSettled: () => {
            for (const queryKey of keys) qc.invalidateQueries({ queryKey });
        },
    });
}

/**
 * Optimistic task mutation: `apply` patches the tasks cache before the request; `keys` are snapshotted for rollback on
 * failure and refreshed when it settles (task + project records by default).
 */
function useTaskOptimistic<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>, errorTitle: string, apply: (qc: QueryClient, vars: TVars) => void, errorToast = true, keys: QueryKey[] = RECORDS) {
    return useOptimisticMutation<TResult, TVars>({ roots: keys, meta: { errorTitle, errorToast }, mutationFn: fn, apply });
}

/** Patch the open task detail (the only cache that holds checklist, links, attachments, sub-tasks). */
const patchTaskDetail = (qc: QueryClient, id: string, fn: (t: TaskDetail) => TaskDetail) =>
    patchEntity<TaskDetail>(qc, TASKS_KEY, id, (t) => ("checklist_items" in t ? fn(t) : t));
const tempId = () => `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
/** True for rows added optimistically that the server has not confirmed yet (hide their row actions). */
export const isTempId = (id: string) => id.startsWith("temp-");

export const useCreateTask = () => useTaskMutation(service.createTask, "Could not create task");
/**
 * Sub-task: appears under the parent at once (temporary row, replaced by the refresh). `optimistic.assignees` etc. are
 * not needed — a new sub-task starts unassigned in the parent's first status.
 */
export const useCreateSubtask = () =>
    useTaskOptimistic(
        (v: Parameters<typeof service.createTask>[0] & { parent_task_id: string }) => service.createTask(v),
        "Could not add sub-task",
        (qc, v) => patchTaskDetail(qc, v.parent_task_id, (t) => ({
            ...t,
            subtasks: [...t.subtasks, { id: tempId(), identifier: "…", title: v.title, status: t.workflow_statuses[0] ?? null, assignees: [] } as unknown as TaskRef],
        })),
    );
/** Optimistic: every cached list, board and detail shows the change at once; `optimistic` carries display objects (status, assignee…). */
export const useUpdateTask = () =>
    useTaskOptimistic(
        ({ optimistic: _o, ...body }: Parameters<typeof service.updateTask>[0] & { optimistic?: Record<string, unknown> }) => service.updateTask(body as Parameters<typeof service.updateTask>[0]),
        "Could not update task",
        (qc, { id, optimistic, ...body }) => patchEntity(qc, TASKS_KEY, id, { ...body, ...(optimistic ?? {}) }),
    );
type MoveVars = Parameters<typeof service.moveTask>[0];

/** Place the task in its new status and position on every cached board, so a drop shows at once. */
function moveOnBoard(data: BoardData | undefined, v: MoveVars): BoardData | undefined {
    if (!data) return data;
    const task = data.tasks.find((t) => t.id === v.id);
    if (!task) return data;
    const status = v.status_id ? data.statuses.find((s) => s.id === v.status_id) : undefined;
    const moved = { ...task, ...(v.status_id && { status_id: v.status_id }), ...(status && { status }) };
    const rest = data.tasks.filter((t) => t.id !== v.id);
    let at = v.before_task_id ? rest.findIndex((t) => t.id === v.before_task_id) : -1;
    if (at < 0 && v.after_task_id) {
        const i = rest.findIndex((t) => t.id === v.after_task_id);
        if (i >= 0) at = i + 1;
    }
    if (at < 0) at = rest.length;
    return { ...data, tasks: [...rest.slice(0, at), moved, ...rest.slice(at)] };
}

/** Board drag and drop: optimistic move, rolled back if the API refuses (e.g. a completion gate). */
export const useMoveTask = () => {
    const qc = useQueryClient();
    const boardKey = [...TASKS_KEY, "board"];
    return useMutation({
        mutationFn: service.moveTask,
        onMutate: async (v: MoveVars) => {
            await qc.cancelQueries({ queryKey: boardKey });
            const previous = qc.getQueriesData<BoardData>({ queryKey: boardKey });
            qc.setQueriesData<BoardData>({ queryKey: boardKey }, (d) => moveOnBoard(d, v));
            return { previous };
        },
        meta: { errorTitle: "Could not move task" },
        onError: (_e, _v, context) => {
            for (const [key, data] of context?.previous ?? []) qc.setQueryData(key, data);
        },
        onSettled: () => {
            for (const queryKey of RECORDS) qc.invalidateQueries({ queryKey });
        },
    });
};
export const useDeleteTask = () => useTaskOptimistic(service.deleteTask, "Could not delete task", (qc, id: string) => removeEntity(qc, TASKS_KEY, id));
export const useArchiveTask = () => useTaskOptimistic(service.archiveTask, "Could not archive task", (qc, id: string) => removeEntity(qc, TASKS_KEY, id));
/** Restore: the task leaves the archived list and its detail drops the Archived state at once; active lists refresh on settle. */
export const useRestoreTask = () =>
    useTaskOptimistic(service.restoreTask, "Could not restore task", (qc, id: string) => {
        qc.setQueriesData<{ data?: { id: string }[] }>({ queryKey: [...TASKS_KEY, "list", { archived: true }] }, (d) => (d?.data ? { ...d, data: d.data.filter((t) => t.id !== id) } : d));
        patchEntity(qc, TASKS_KEY, id, { archived_at: null });
    });
/** Set or stop the repeat rule: the rule shows when the server answers (it computes the next due days). */
export const useSetTaskRecurrence = () => useTaskMutation(service.setTaskRecurrence, "Could not save the repeat rule", true, [taskKeys.part("recurrence"), taskKeys.part("activity"), taskKeys.part("list"), taskKeys.part("board")]);
export const useStopTaskRecurrence = () => useTaskMutation(service.stopTaskRecurrence, "Could not stop repeating", true, [taskKeys.part("recurrence"), taskKeys.part("activity"), taskKeys.part("list"), taskKeys.part("board")]);
/**
 * Bulk changes: optimistic (fields patched / archived rows removed at once). The server reports per-task failures;
 * the refresh on settle puts refused tasks back and the caller toasts the partial failure.
 * Pass display objects for id fields in `optimistic` (e.g. `{ assignees }`).
 */
export const useBulkTasks = () =>
    useTaskOptimistic(
        ({ optimistic: _o, ...v }: Parameters<typeof service.bulkTasks>[0] & { optimistic?: Record<string, unknown> }) => service.bulkTasks(v),
        "Bulk update failed",
        (qc, { task_ids, patch, action, optimistic }) => {
            for (const id of task_ids) {
                if (action === "archive" || action === "delete" || action === "restore") removeEntity(qc, TASKS_KEY, id);
                else if (patch || optimistic) patchEntity(qc, TASKS_KEY, id, { ...(patch ?? {}), ...(optimistic ?? {}) });
            }
        },
    );

/** Comment: shows at once at the end of the thread (temporary row with `optimistic.author`), replaced by the refresh. */
type CommentVars = Parameters<typeof service.createComment>[0] & { optimistic?: { author: MemberRef | null; author_membership_id: string | null } };
export const useCreateComment = () =>
    useTaskOptimistic(
        ({ optimistic: _o, ...v }: CommentVars) => service.createComment(v),
        "Could not post comment",
        (qc, v) => qc.setQueryData<TaskComment[]>([...TASKS_KEY, "comments", v.id], (list) => [
            ...(list ?? []),
            {
                id: tempId(), body: v.body, visibility: (v.visibility ?? "INTERNAL") as TaskComment["visibility"], parent_comment_id: null,
                author: v.optimistic?.author ?? null, author_membership_id: v.optimistic?.author_membership_id ?? null, edited_at: null, created_at: new Date().toISOString(),
            },
        ]),
        true,
        THREAD,
    );
/** Edit my comment: the new text shows at once (marked edited); rolled back if refused. */
export const useUpdateComment = () =>
    useTaskOptimistic(service.updateComment, "Could not edit comment", (qc, { commentId, body }) =>
        patchEntity(qc, TASKS_KEY, commentId, { body, edited_at: new Date().toISOString() }), true, THREAD);
export const useDeleteComment = () =>
    useTaskOptimistic(service.deleteComment, "Could not delete comment", (qc, { commentId }) => removeEntity(qc, TASKS_KEY, commentId), true, THREAD);

/** Checklist: add / tick / remove change the panel at once. */
export const useAddChecklistItem = () =>
    useTaskOptimistic(service.addChecklistItem, "Could not add item", (qc, { id, title }) =>
        patchTaskDetail(qc, id, (t) => ({ ...t, checklist_items: [...t.checklist_items, { id: tempId(), title, is_completed: false, sort_order: t.checklist_items.length }] })),
    );
export const useUpdateChecklistItem = () =>
    useTaskOptimistic(service.updateChecklistItem, "Could not update item", (qc, { id, itemId, ...dto }) =>
        patchTaskDetail(qc, id, (t) => ({ ...t, checklist_items: t.checklist_items.map((i) => (i.id === itemId ? { ...i, ...dto } : i)) })),
    );
export const useDeleteChecklistItem = () =>
    useTaskOptimistic(service.deleteChecklistItem, "Could not remove item", (qc, { id, itemId }) =>
        patchTaskDetail(qc, id, (t) => ({ ...t, checklist_items: t.checklist_items.filter((i) => i.id !== itemId) })),
    );

/** Linking needs the server's task reference: the picker closes at once and the link appears on refresh. */
export const useAddDependency = () => useTaskMutation(service.addDependency, "Could not link tasks");
export const useRemoveDependency = () =>
    useTaskOptimistic(service.removeDependency, "Could not remove link", (qc, { id, depId }) =>
        patchTaskDetail(qc, id, (t) => ({ ...t, dependencies_from: t.dependencies_from.filter((d) => d.id !== depId), dependencies_to: t.dependencies_to.filter((d) => d.id !== depId) })),
    );
export const useSetWatching = () =>
    useTaskOptimistic(service.setWatching, "Could not update subscription", (qc, { id, watching }) => patchEntity(qc, TASKS_KEY, id, { is_watching: watching }));
/**
 * Uploading creates a document on the server, so it is not optimistic: a placeholder tile shows while it uploads and the
 * returned attachment is added to the open detail at once (the detail is cached by key, e.g. DEV-1, not by id, so it is
 * patched by task id and the detail / activity roots are refreshed).
 */
export const useAddAttachment = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationKey: ["task-upload"],
        mutationFn: service.addAttachment,
        meta: { errorTitle: "Could not upload file", errorToast: true },
        onSuccess: (att: TaskDetail["attachments"][number], v) =>
            patchTaskDetail(qc, v.id, (t) => (t.attachments.some((a) => a.id === att.id) ? t : { ...t, attachments: [...t.attachments, att] })),
        onSettled: () => {
            for (const queryKey of [taskKeys.part("detail"), taskKeys.part("activity")]) qc.invalidateQueries({ queryKey });
        },
    });
};
/** Files of this task still uploading (from the button, a drop or a paste). */
export const useUploadingCount = (id: string) => useMutationState({ filters: { mutationKey: ["task-upload"], status: "pending" }, select: (m) => (m.state.variables as { id: string }).id }).filter((x) => x === id).length;
export const useRemoveAttachment = () =>
    useTaskOptimistic(service.removeAttachment, "Could not remove attachment", (qc, { id, attId }) =>
        patchTaskDetail(qc, id, (t) => ({ ...t, attachments: t.attachments.filter((a) => a.id !== attId) })),
    );

// Setup: statuses, types, labels.
export const useCreateTaskStatus = () => useTaskMutation(service.createTaskStatus, "Could not add status", true, ALL);
export const useUpdateTaskStatus = ({ inline = false }: { inline?: boolean } = {}) =>
    useTaskOptimistic(service.updateTaskStatus, "Could not update status", (qc, { id, ...dto }) => patchEntity(qc, TASKS_KEY, id, dto), !inline, ALL);
/** Archiving moves tasks to the replacement status on the server; the status disappears at once. */
export const useArchiveTaskStatus = () =>
    useTaskOptimistic(service.archiveTaskStatus, "Could not archive status", (qc, { id }) => removeEntity(qc, TASKS_KEY, id), true, ALL);
/** Restore (the archive endpoint toggles an archived status back): the row drops its archived state at once. */
export const useRestoreTaskStatus = () =>
    useTaskOptimistic((id: string) => service.archiveTaskStatus({ id }), "Could not restore status", (qc, id) => patchEntity(qc, TASKS_KEY, id, { archived_at: null }), true, ALL);
/** Reorder: the new order shows at once in every cached status list. */
export const useReorderTaskStatuses = () =>
    useTaskOptimistic(service.reorderTaskStatuses, "Could not reorder statuses", (qc, ids) => {
        const order = new Map(ids.map((id, i) => [id, i]));
        qc.setQueriesData<TaskStatus[]>({ queryKey: [...TASKS_KEY, "statuses"] }, (list) =>
            Array.isArray(list) ? [...list].sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9)) : list,
        );
    }, true, ALL);
export const useCreateTaskType = () => useTaskMutation(service.createTaskType, "Could not add type", true, ALL);
/** Archive / restore toggle: the row flips at once. */
export const useArchiveTaskType = () =>
    useTaskOptimistic(service.archiveTaskType, "Could not archive type", (qc, id) =>
        patchEntity<{ archived_at: string | null }>(qc, TASKS_KEY, id, (e) => ({ ...e, archived_at: e.archived_at ? null : new Date().toISOString() })), true, ALL,
    );
export const useCreateTaskLabel = () => useTaskMutation(service.createTaskLabel, "Could not add label", true, ALL);
export const useUpdateTaskLabel = () => useTaskOptimistic(service.updateTaskLabel, "Could not update label", (qc, { id, ...dto }) => patchEntity(qc, TASKS_KEY, id, dto), true, ALL);
export const useArchiveTaskLabel = () => useTaskOptimistic(service.archiveTaskLabel, "Could not archive label", (qc, id) => removeEntity(qc, TASKS_KEY, id), true, ALL);
/** Restore (the archive endpoint toggles an archived label back): the row drops its archived state at once. */
export const useRestoreTaskLabel = () =>
    useTaskOptimistic(service.archiveTaskLabel, "Could not restore label", (qc, id: string) => patchEntity(qc, TASKS_KEY, id, { archived_at: null }), true, ALL);

// Cycles and releases.
export const useCreateCycle = () => useTaskMutation(service.createCycle, "Could not create cycle");
export const useUpdateCycle = ({ inline = false }: { inline?: boolean } = {}) =>
    useTaskOptimistic(service.updateCycle, "Could not update cycle", (qc, { id, ...dto }) => patchEntity(qc, TASKS_KEY, id, dto), !inline);
/** Completing carries unfinished tasks over on the server: the cycle shows Completed at once, tasks move on refresh. */
export const useCompleteCycle = () =>
    useTaskOptimistic(service.completeCycle, "Could not complete cycle", (qc, { id }) => patchEntity(qc, TASKS_KEY, id, { status: "COMPLETED" }));
export const useCreateRelease = () => useTaskMutation(service.createRelease, "Could not create release");
export const useUpdateRelease = ({ inline = false }: { inline?: boolean } = {}) =>
    useTaskOptimistic(service.updateRelease, "Could not update release", (qc, { id, ...dto }) => patchEntity(qc, TASKS_KEY, id, dto), !inline);
export const useAddReleaseDeployment = () => useTaskMutation(service.addReleaseDeployment, "Could not record deployment");
export const useDraftReleaseNotes = () => useTaskMutation(service.draftReleaseNotes, "Could not draft release notes");
/** Publishing is an outward action with its own button; the notes show as published at once. */
export const usePublishReleaseNotes = () =>
    useTaskOptimistic(service.publishReleaseNotes, "Could not publish release notes", (qc, { id, notes }) =>
        patchEntity(qc, TASKS_KEY, id, { notes, notes_published_at: new Date().toISOString() }),
    );
