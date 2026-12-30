import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { insertEntity, patchEntity, removeEntity, useOptimisticMutation } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import { taskKeys } from "@/features/tasks/hooks/query-keys";
import { BILLING_KEY } from "@/features/billing/hooks/query-keys";
import { CONTRACTS_KEY } from "@/features/contracts/hooks/query-keys";
import { TIME_KEY } from "@/features/time/settings/hooks/use-time-settings";
import { crmKeys } from "@/features/crm/common/hooks/use-crm-invalidate";
import { memberOptionsKey } from "@/features/admin/members/hooks/use-members";
import { PROJECTS_KEY, projectKeys } from "./query-keys";
import * as service from "../services/projects.services";
import type { ProjectChildKind, ProjectDetail } from "../interfaces/projects.interfaces";

export { PROJECTS_KEY, projectKeys };

/** Project records + the task records that roll up into them: what a project write refreshes. */
const RECORDS: QueryKey[] = [...projectKeys.records, ...taskKeys.records];
/**
 * A change to the project itself (name, client, status, archive…) also shows in time entries, invoices and contracts
 * that name the project, and on the client's CRM page. A function: the Time module imports this file, so TIME_KEY is
 * read at call time (no import-cycle initialisation order issue).
 */
const linked = (): QueryKey[] => [...RECORDS, TIME_KEY, [...BILLING_KEY, "project-lookup"], [...BILLING_KEY, "invoices"], [...BILLING_KEY, "invoice"], CONTRACTS_KEY, crmKeys.companies];
/** Setup writes (types, statuses, templates) refresh the whole area: records show their names. */
const ALL: QueryKey[] = [PROJECTS_KEY, ...taskKeys.records];
type Params = Record<string, unknown>;

export const useProjects = (params: Params, enabled = true) =>
    useQuery({ queryKey: [...PROJECTS_KEY, "list", params], queryFn: () => service.getProjects(params), placeholderData: keepPreviousData, enabled });
export const useProject = (id: string | undefined) => useQuery({ queryKey: [...PROJECTS_KEY, "detail", id], queryFn: () => service.getProject(id as string), enabled: !!id });
export const useProjectLookup = (params: Params, enabled = true) =>
    useQuery({ queryKey: [...PROJECTS_KEY, "lookup", params], queryFn: () => service.lookupProjects(params), enabled, staleTime: STALE.options });
export const useProjectPeople = (search: string, enabled = true) =>
    useQuery({ queryKey: memberOptionsKey("projects", search), queryFn: () => service.getProjectPeople({ search: search || undefined }), enabled, staleTime: STALE.options });
export const useFavoriteProjects = () => useQuery({ queryKey: [...PROJECTS_KEY, "favorites"], queryFn: service.getFavoriteProjects });
export const usePortfolio = () => useQuery({ queryKey: [...PROJECTS_KEY, "portfolio"], queryFn: service.getPortfolio });
export const useMilestonesAcross = (params: Params) =>
    useQuery({ queryKey: [...PROJECTS_KEY, "milestones", params], queryFn: () => service.getMilestonesAcross(params), placeholderData: keepPreviousData });
export const useRaid = <T,>(params: Params) => useQuery({ queryKey: [...PROJECTS_KEY, "raid", params], queryFn: () => service.getRaid<T>(params), placeholderData: keepPreviousData });
export const useProjectWorkload = (params: Params) => useQuery({ queryKey: [...PROJECTS_KEY, "workload", params], queryFn: () => service.getProjectWorkload(params) });
export const usePortfolioTimeline = (params: Params) =>
    useQuery({ queryKey: [...PROJECTS_KEY, "timeline", params], queryFn: () => service.getPortfolioTimeline(params), placeholderData: keepPreviousData });
export const useProjectTimeline = (id: string | undefined, params: Params = {}) =>
    useQuery({ queryKey: [...PROJECTS_KEY, "timeline", id, params], queryFn: () => service.getProjectTimeline(id as string, params), enabled: !!id, placeholderData: keepPreviousData });
/** Governance & closeout reads: gates | reviews | checklists | handovers | closeout. */
export const useGovernance = <T,>(id: string | undefined, path: "gates" | "reviews" | "checklists" | "handovers" | "closeout") =>
    useQuery({ queryKey: [...PROJECTS_KEY, "governance", id, path], queryFn: () => service.getGovernance<T>(id as string, path), enabled: !!id });
export const useProjectChildren = <T,>(id: string | undefined, kind: ProjectChildKind) =>
    useQuery({ queryKey: [...PROJECTS_KEY, "children", id, kind], queryFn: () => service.getProjectChildren<T>(id as string, kind), enabled: !!id });
/** `includeArchived` (setup pages): archived rows too, so they can be restored. */
export const useProjectTypes = (includeArchived = false) =>
    useQuery({ queryKey: [...PROJECTS_KEY, "types", { includeArchived }], queryFn: () => service.getProjectTypes(includeArchived ? { include_archived: true } : {}), staleTime: STALE.config });
export const useProjectStatuses = (includeArchived = false) =>
    useQuery({ queryKey: [...PROJECTS_KEY, "statuses", { includeArchived }], queryFn: () => service.getProjectStatuses(includeArchived ? { include_archived: true } : {}), staleTime: STALE.config });
export const useProjectTemplates = (includeInactive = false) =>
    useQuery({ queryKey: [...PROJECTS_KEY, "templates", { includeInactive }], queryFn: () => service.getProjectTemplates(includeInactive ? { include_archived: true } : {}), staleTime: STALE.config });

/**
 * Non-optimistic project mutation (creations, server-computed transitions): refreshes `keys` (project + task records by
 * default) when it settles. No success toast (the UI shows the result); a failure is toasted once globally with `errorTitle`.
 */
function useProjectMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>, errorTitle: string, errorToast = true, keys: QueryKey[] = RECORDS) {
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
 * Optimistic project mutation: `apply` patches the projects cache (ids are unique, so patches find every copy); `keys`
 * are snapshotted for rollback and refreshed when it settles.
 */
function useProjectOptimistic<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>, errorTitle: string, apply: (qc: QueryClient, vars: TVars) => void, errorToast = true, keys: QueryKey[] = RECORDS) {
    return useOptimisticMutation<TResult, TVars>({ roots: keys, meta: { errorTitle, errorToast }, mutationFn: fn, apply });
}

const patchDetail = (qc: QueryClient, id: string, fn: (p: ProjectDetail) => ProjectDetail) =>
    patchEntity<ProjectDetail>(qc, PROJECTS_KEY, id, (p) => ("members" in p ? fn(p) : p));

/** Creation: the new page opens on success. */
export const useCreateProject = () => useProjectMutation(service.createProject, "Could not create project", true, linked());
/**
 * Optimistic: header, lists and pickers change at once; pass display objects (status, owner…) in `optimistic`.
 * `inline: true` for autosaving forms that show the error in <SaveStatus /> instead of a toast.
 */
export const useUpdateProject = ({ inline = false }: { inline?: boolean } = {}) =>
    useProjectOptimistic(
        ({ optimistic: _o, ...body }: Parameters<typeof service.updateProject>[0] & { optimistic?: Params }) => service.updateProject(body as Parameters<typeof service.updateProject>[0]),
        "Could not update project",
        (qc, { id, optimistic, ...body }) => patchEntity(qc, PROJECTS_KEY, id, { ...body, ...(optimistic ?? {}) }),
        !inline,
        linked(),
    );
export const useDeleteProject = () => useProjectOptimistic(service.deleteProject, "Could not delete project", (qc, { id }) => removeEntity(qc, PROJECTS_KEY, id), true, linked());
/** Archive: gone from lists at once; the open detail page shows "Archived". */
export const useArchiveProject = () =>
    useProjectOptimistic(service.archiveProject, "Could not archive project", (qc, id) => {
        removeEntity(qc, PROJECTS_KEY, id);
        patchEntity(qc, PROJECTS_KEY, id, { archived_at: new Date().toISOString() });
    }, true, linked());
export const useRestoreProject = () => useProjectOptimistic(service.restoreProject, "Could not restore project", (qc, id) => patchEntity(qc, PROJECTS_KEY, id, { archived_at: null }), true, linked());
/** Completing is checked by the server (gates, checklists): not optimistic, the confirmation shows the outcome. */
export const useCompleteProject = () => useProjectMutation(service.completeProject, "Could not complete project", true, linked());
export const useReopenProject = () =>
    useProjectOptimistic(service.reopenProject, "Could not reopen project", (qc, { id }) => patchEntity(qc, PROJECTS_KEY, id, { completed_at: null }), true, linked());
export const useSetProjectFavorite = () =>
    useProjectOptimistic(service.setProjectFavorite, "Could not update favorites", (qc, { id, favorite }) => {
        patchEntity(qc, PROJECTS_KEY, id, { is_favorite: favorite });
        if (!favorite) qc.setQueryData<{ id: string }[]>([...PROJECTS_KEY, "favorites"], (d) => d?.filter((f) => f.id !== id));
    });
/** Adding needs the server's member row (role, joined date): not optimistic; the dialog closes on success. */
export const useAddProjectMember = () => useProjectMutation(service.addProjectMember, "Could not add member");
export const useRemoveProjectMember = () =>
    useProjectOptimistic(service.removeProjectMember, "Could not remove member", (qc, { id, membership_id }) =>
        patchDetail(qc, id, (p) => ({ ...p, members: p.members.filter((m) => m.membership_id !== membership_id) })),
    );

/** Child records (milestones, deliverables, RAID, updates…). Creation is not optimistic; dialogs close on success. */
export const useCreateProjectChild = (label: string) => useProjectMutation(service.createProjectChild, `Could not add ${label.toLowerCase()}`);
type ChildUpdateVars = Parameters<typeof service.updateProjectChild>[0] & { optimistic?: Params };
/**
 * Optimistic: the row (in every list, timeline and detail) shows `dto` + `optimistic` display objects at once.
 * `inline: true` for autosaving edit dialogs that show failures in <SaveStatus /> instead of a toast.
 */
export const useUpdateProjectChild = (label: string, { inline = false }: { inline?: boolean } = {}) =>
    useProjectOptimistic((v: ChildUpdateVars) => service.updateProjectChild(v), `Could not update ${label.toLowerCase()}`, (qc, { itemId, dto, optimistic }) =>
        patchEntity(qc, PROJECTS_KEY, itemId, { ...dto, ...(optimistic ?? {}) }), !inline,
    );
export const useDeleteProjectChild = (label: string) =>
    useProjectOptimistic(service.deleteProjectChild, `Could not delete ${label.toLowerCase()}`, (qc, { itemId }) => removeEntity(qc, PROJECTS_KEY, itemId));
type ChildActionVars = Parameters<typeof service.projectChildAction>[0] & { optimistic?: Params };
/** Workflow actions (complete, submit, review, publish…). Pass `optimistic` (e.g. `{ status: "COMPLETED" }`) to show the result at once. */
export const useProjectChildAction = (errorTitle = "Could not complete the action") =>
    useProjectOptimistic((v: ChildActionVars) => service.projectChildAction(v), errorTitle, (qc, { itemId, optimistic }) => {
        if (optimistic) patchEntity(qc, PROJECTS_KEY, itemId, optimistic);
    });

export const useCreateProjectType = () => useProjectMutation(service.createProjectType, "Could not create type", true, ALL);
export const useUpdateProjectType = ({ inline = false }: { inline?: boolean } = {}) =>
    useProjectOptimistic(service.updateProjectType, "Could not update type", (qc, { id, ...dto }) => patchEntity(qc, PROJECTS_KEY, id, dto), !inline, ALL);
/** Archive / restore toggle: the row flips at once. */
export const useArchiveProjectType = () =>
    useProjectOptimistic(service.archiveProjectType, "Could not archive type", (qc, id) =>
        patchEntity<{ archived_at: string | null }>(qc, PROJECTS_KEY, id, (e) => ({ ...e, archived_at: e.archived_at ? null : new Date().toISOString() })), true, ALL,
    );
export const useCreateProjectStatus = () => useProjectMutation(service.createProjectStatus, "Could not create status", true, ALL);
export const useUpdateProjectStatus = ({ inline = false }: { inline?: boolean } = {}) =>
    useProjectOptimistic(service.updateProjectStatus, "Could not update status", (qc, { id, ...dto }) => patchEntity(qc, PROJECTS_KEY, id, dto), !inline, ALL);
/** Archive / restore toggle: the row flips at once (setup lists filter by `archived_at`). */
export const useArchiveProjectStatus = () =>
    useProjectOptimistic(service.archiveProjectStatus, "Could not archive status", (qc, id) =>
        patchEntity<{ archived_at: string | null }>(qc, PROJECTS_KEY, id, (e) => ({ ...e, archived_at: e.archived_at ? null : new Date().toISOString() })), true, ALL,
    );
export const useCreateProjectTemplate = () => useProjectMutation(service.createProjectTemplate, "Could not create template", true, ALL);
/** Editing a template's content publishes a new immutable version (existing projects keep theirs). */
export const usePublishProjectTemplateVersion = () => useProjectMutation(service.publishProjectTemplateVersion, "Could not save template", true, ALL);
/** "Make this a template" from a project: the new template is returned so the page can link to it. */
export const useSaveProjectAsTemplate = () => useProjectMutation(service.saveProjectAsTemplate, "Could not create template", true, ALL);
/** Deactivating / reactivating (`is_active`) flips the row at once (setup lists filter by `is_active`). */
export const useUpdateProjectTemplate = () =>
    useProjectOptimistic(service.updateProjectTemplate, "Could not update template", (qc, { id, ...dto }) => patchEntity(qc, PROJECTS_KEY, id, dto), true, ALL);

/**
 * Governance & closeout writes. Optional optimistic hints on the variables (never sent):
 *   - `patch: { id, value }` merges `value` (or applies a function) into the entity `id` anywhere in the projects cache;
 *   - `removeId` removes that entity from cached lists;
 *   - `insert: { root, entity }` prepends a temporary entity to a cached list.
 */
type GovernanceHints = {
    patch?: { id: string; value: Params | ((e: never) => unknown) };
    removeId?: string;
    insert?: { root: readonly unknown[]; entity: { id: string } };
};
function applyGovernance(qc: QueryClient, h: GovernanceHints) {
    if (h.patch) patchEntity(qc, PROJECTS_KEY, h.patch.id, h.patch.value as Params);
    if (h.removeId) removeEntity(qc, PROJECTS_KEY, h.removeId);
    if (h.insert) insertEntity(qc, h.insert.root, h.insert.entity);
}
type GovVars<T> = T & GovernanceHints;
export const useGovernancePost = (errorTitle = "Could not save", errorToast = true) =>
    useOptimisticMutation<unknown, GovVars<Parameters<typeof service.postGovernance>[0]>>({
        roots: RECORDS, meta: { errorTitle, errorToast }, mutationFn: (v) => service.postGovernance(v), apply: applyGovernance,
    });
export const useGovernancePatch = (errorTitle = "Could not save", errorToast = true) =>
    useOptimisticMutation<unknown, GovVars<Parameters<typeof service.patchGovernance>[0]>>({
        roots: RECORDS, meta: { errorTitle, errorToast }, mutationFn: (v) => service.patchGovernance(v), apply: applyGovernance,
    });
export const useGovernancePut = (errorTitle = "Could not save", errorToast = true) =>
    useOptimisticMutation<unknown, GovVars<Parameters<typeof service.putGovernance>[0]>>({
        roots: RECORDS, meta: { errorTitle, errorToast }, mutationFn: (v) => service.putGovernance(v), apply: applyGovernance,
    });
export const useGovernanceDelete = (errorTitle = "Could not delete") =>
    useOptimisticMutation<unknown, GovVars<Parameters<typeof service.deleteGovernance>[0]>>({
        roots: RECORDS, meta: { errorTitle }, mutationFn: (v) => service.deleteGovernance(v), apply: applyGovernance,
    });
/** AI status-update draft: the caller opens the draft or shows why AI is unavailable. */
export const useDraftStatusUpdate = () => useProjectMutation(service.draftStatusUpdate, "Could not draft the update");
