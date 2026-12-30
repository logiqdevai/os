import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { patchEntity, removeEntity, useEntityRemove, useEntityUpdate, useOptimisticMutation } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import { memberOptionsKey } from "@/features/admin/members/hooks/use-members";
import * as service from "../services/docs.services";
import { useNavigate } from "react-router-dom";
import { useRealtimeEvent } from "@/hooks/use-realtime";
import type { MemberRef, WikiChecklistRunDetail, WikiPoll, WikiPageComment, WikiPageDetail, WikiTreeNode } from "../interfaces/docs.interfaces";

export const DOCS_KEY = ["docs"] as const;
const KEY = DOCS_KEY;
type Params = Record<string, unknown>;

/**
 * Plain docs mutation: refreshes the docs cache when it settles. No success toast (the UI shows the result); a failure is
 * toasted once by the global MutationCache with `errorTitle` (or shown inline when `errorToast` is false).
 */
function mutation<TVars, TData>(fn: (v: TVars) => Promise<TData>, errorTitle: string, errorToast = true) {
    return () => {
        const qc = useQueryClient();
        return useMutation({ mutationFn: fn, meta: { errorTitle, errorToast }, onSettled: () => qc.invalidateQueries({ queryKey: KEY }) });
    };
}

type PageAction = Parameters<typeof service.pageAction>[0]["action"];
const commentsKey = (pageId: string) => [...KEY, "page", pageId, "comments"];

export const useDocsHome = () => useQuery({ queryKey: [...KEY, "home"], queryFn: service.getHome });
export const useDocsSearch = (params: Params, enabled: boolean) => useQuery({ queryKey: [...KEY, "search", params], queryFn: () => service.searchPages(params), enabled, placeholderData: keepPreviousData });
export const useDocsTrash = (params: Params) => useQuery({ queryKey: [...KEY, "trash", params], queryFn: () => service.getTrash(params), placeholderData: keepPreviousData });
export const useDocsDirectory = (enabled = true) => useQuery({ queryKey: memberOptionsKey("docs"), queryFn: () => service.getDirectory(), enabled, staleTime: STALE.options });

export const useSpaces = (params: Params) => useQuery({ queryKey: [...KEY, "spaces", params], queryFn: () => service.getSpaces(params), placeholderData: keepPreviousData });
export const useSpace = (id: string | undefined) => useQuery({ queryKey: [...KEY, "space", id], queryFn: () => service.getSpace(id as string), enabled: !!id });
export const useSpaceTree = (id: string | undefined) => useQuery({ queryKey: [...KEY, "space", id, "tree"], queryFn: () => service.getSpaceTree(id as string), enabled: !!id });
export const useCreateSpace = mutation(service.createSpace, "Could not create the space");
/** Autosaved space settings: optimistic, failures show in the dialog's <SaveStatus />. */
export const useUpdateSpace = () => useEntityUpdate({ root: KEY, mutationFn: service.updateSpace, meta: { errorTitle: "Could not save the space", errorToast: false } });
export const useArchiveSpace = () => useEntityRemove({ root: [...KEY, "spaces"], mutationFn: service.archiveSpace, alsoInvalidate: [KEY], meta: { errorTitle: "Could not archive the space" } });
/** Unarchive: the space leaves the Archived list and its page drops the Archived badge at once. */
export const useUnarchiveSpace = () =>
    useOptimisticMutation({
        roots: [KEY],
        meta: { errorTitle: "Could not unarchive the space" },
        mutationFn: service.unarchiveSpace,
        apply: (qc, id) => { removeEntity(qc, [...KEY, "spaces"], id); patchEntity(qc, [...KEY, "space", id], id, { archived_at: null }); },
    });

export const usePages = (params: Params, enabled = true) => useQuery({ queryKey: [...KEY, "pages", params], queryFn: () => service.getPages(params), enabled, placeholderData: keepPreviousData });
export const usePage = (id: string | undefined) => useQuery({ queryKey: [...KEY, "page", id], queryFn: () => service.getPage(id as string), enabled: !!id });
export const useCreatePage = mutation(service.createPage, "Could not create the page");
/**
 * Page editor autosave (sends base_version_number): a 409 "page changed" opens the merge prompt and other failures show
 * in the editor's <SaveStatus />, so no toast. The saved page is written into its cache (no refetch of the open page on
 * every autosave). Lists, search and trees are marked stale; the open space tree refetches only when the title changed.
 */
export const useUpdatePage = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.updatePage,
        meta: { errorTitle: "Could not save the page", errorToast: false },
        onSuccess: (saved, { id, title }) => {
            const before = qc.getQueryData<WikiPageDetail>([...KEY, "page", id]);
            qc.setQueryData<WikiPageDetail>([...KEY, "page", id], (pg) => (pg ? { ...pg, ...saved } : saved));
            qc.invalidateQueries({ queryKey: [...KEY, "page", id, "versions"] });
            const renamed = title !== undefined && title !== before?.title;
            qc.invalidateQueries({
                queryKey: KEY,
                refetchType: renamed ? "active" : "none",
                predicate: (q) => !(q.queryKey[1] === "page" && q.queryKey[2] === id),
            });
        },
        onError: () => qc.invalidateQueries({ queryKey: [...KEY, "page"] }),
    });
};
/** Rename from the page view / tree: optimistic everywhere (tree, lists, breadcrumbs). */
export const useRenamePage = () => useEntityUpdate({ root: KEY, mutationFn: service.updatePage, meta: { errorTitle: "Could not rename the page" } });
/** Move / reorder in the tree: the node takes its new parent and position at once. */
export const useMovePage = () =>
    useOptimisticMutation({
        roots: [KEY],
        meta: { errorTitle: "Could not move the page" },
        mutationFn: service.movePage,
        apply: (qc, { id, ...to }) => {
            // Re-order the space tree at once: the node takes its new parent and index, siblings shift.
            qc.setQueriesData<WikiTreeNode[]>({ queryKey: [...KEY, "space"], predicate: (q) => q.queryKey[3] === "tree" }, (tree) => {
                if (!tree?.some((n) => n.id === id)) return tree;
                const node = tree.find((n) => n.id === id) as WikiTreeNode;
                const parent = to.parent_page_id === undefined ? node.parent_page_id : to.parent_page_id;
                const siblings = tree.filter((n) => n.parent_page_id === parent && n.id !== id).sort((a, b) => a.sort_order - b.sort_order);
                siblings.splice(Math.min(to.sort_order ?? siblings.length, siblings.length), 0, { ...node, parent_page_id: parent });
                const order = new Map(siblings.map((n, i) => [n.id, i]));
                return tree.map((n) => (n.id === id ? { ...n, parent_page_id: parent, sort_order: order.get(id) ?? 0 } : order.has(n.id) ? { ...n, sort_order: order.get(n.id) as number } : n));
            });
            if (to.parent_page_id !== undefined) patchEntity(qc, KEY, id, { parent_page_id: to.parent_page_id });
        },
    });
/**
 * Notion "+": create an empty "Untitled" page and open it with the title focused (`?new=1`). Uses the last space when
 * none is given.
 */
export const useCreateUntitledPage = () => {
    const create = useCreatePage();
    const navigate = useNavigate();
    return {
        isPending: create.isPending,
        create: (opts: { space_id: string; parent_page_id?: string; template_id?: string }, after?: () => void) =>
            create.mutate({ ...opts, title: "" }, {
                onSuccess: (pg) => {
                    try { localStorage.setItem("docs:last-space", opts.space_id); } catch { /* storage blocked */ }
                    navigate(`/docs/pages/${pg.id}?new=1`);
                    after?.();
                },
            }),
    };
};
export const useUploadPageImage = () => useMutation({ mutationFn: service.uploadPageImage, meta: { errorTitle: "Could not upload the image" } });
const PAGE_ACTION_PATCH: Partial<Record<PageAction, () => Partial<WikiPageDetail>>> = {
    archive: () => ({ archived_at: new Date().toISOString() }),
    unarchive: () => ({ archived_at: null }),
};
/**
 * Archive / trash / restore / acknowledge / ask to re-acknowledge. The page shows its new state at once: trashed pages
 * leave lists and the tree, restored ones leave the trash, the acknowledgement banner turns green.
 */
export const usePageAction = () =>
    useOptimisticMutation({
        roots: [KEY],
        meta: { errorTitle: "Could not update the page" },
        mutationFn: service.pageAction,
        apply: (qc, { id, action }) => {
            const patch = PAGE_ACTION_PATCH[action];
            if (patch) patchEntity(qc, KEY, id, patch());
            if (action === "trash") removeEntity(qc, KEY, id);
            if (action === "restore" || action === "unarchive") removeEntity(qc, [...KEY, "trash"], id);
            if (action === "acknowledge")
                patchEntity<WikiPageDetail>(qc, [...KEY, "page", id], id, (pg) => (pg.my_acknowledgement ? { ...pg, my_acknowledgement: { ...pg.my_acknowledgement, is_current: true, acknowledged_at: new Date().toISOString() } } : pg));
        },
    });
export const useDeletePage = () => useEntityRemove({ root: KEY, mutationFn: service.deletePage, meta: { errorTitle: "Could not delete the page" } });
/** Optimistic star / unstar. */
export const useSetFavorite = () =>
    useOptimisticMutation({ roots: [KEY], meta: { errorTitle: "Could not update favorites" }, mutationFn: service.setFavorite, apply: (qc, v) => patchEntity(qc, KEY, v.id, { is_favorite: v.on }) });
export const usePageVersions = (id: string | undefined, enabled = true) => useQuery({ queryKey: [...KEY, "page", id, "versions"], queryFn: () => service.getVersions(id as string), enabled: !!id && enabled });
export const usePageVersion = (id: string | undefined, n: number | null) => useQuery({ queryKey: [...KEY, "page", id, "version", n], queryFn: () => service.getVersion(id as string, n as number), enabled: !!id && n !== null });
export const useRestoreVersion = mutation(service.restoreVersion, "Could not restore the version");
export const usePageComments = (id: string | undefined) => useQuery({ queryKey: [...KEY, "page", id, "comments"], queryFn: () => service.getComments(id as string), enabled: !!id });
/** Optimistic: the comment shows at once (`author` is display-only, never sent). */
export const useAddComment = () =>
    useOptimisticMutation<WikiPageComment, Parameters<typeof service.addComment>[0] & { author?: MemberRef | null }>({
        roots: [[...KEY, "page"]],
        meta: { errorTitle: "Could not post the comment" },
        mutationFn: ({ author: _a, ...v }) => service.addComment(v),
        apply: (qc, v) => {
            const now = new Date().toISOString();
            const temp: WikiPageComment = { id: `temp-${Date.now()}`, page_id: v.id, parent_comment_id: v.parent_comment_id ?? null, author_membership_id: v.author?.id ?? null, body: v.body, resolved_at: null, edited_at: null, created_at: now, author: v.author ?? null };
            qc.setQueryData<WikiPageComment[]>(commentsKey(v.id), (d) => (d ? [temp, ...d] : d));
        },
    });
/** Optimistic resolve / reopen. */
export const useCommentAction = () =>
    useOptimisticMutation({
        roots: [[...KEY, "page"]],
        meta: { errorTitle: "Could not update the comment" },
        mutationFn: service.commentAction,
        apply: (qc, v) => patchEntity(qc, commentsKey(v.id), v.commentId, { resolved_at: v.action === "resolve" ? new Date().toISOString() : null }),
    });
/** Optimistic: the comment disappears at once. */
export const useDeleteComment = () =>
    useOptimisticMutation({
        roots: [[...KEY, "page"]],
        meta: { errorTitle: "Could not delete the comment" },
        mutationFn: service.deleteComment,
        apply: (qc, v) => removeEntity(qc, commentsKey(v.id), v.commentId),
    });
export const usePageLinks = (id: string | undefined) => useQuery({ queryKey: [...KEY, "page", id, "links"], queryFn: () => service.getLinks(id as string), enabled: !!id });

export const usePagePermissions = (id: string | undefined, enabled = true) => useQuery({ queryKey: [...KEY, "page", id, "permissions"], queryFn: () => service.getPagePermissions(id as string), enabled: !!id && enabled });
/** Autosaved permissions panel: failures show in its <SaveStatus />. */
export const useSetPagePermissions = mutation(service.setPagePermissions, "Could not save permissions", false);
export const useDocTemplates = (params: Params) => useQuery({ queryKey: [...KEY, "templates", params], queryFn: () => service.getTemplates(params) });
export const useCreateDocTemplate = mutation(service.createTemplate, "Could not create the template");
/** Autosaved template edit dialog: optimistic, failures show in its <SaveStatus />. */
export const useUpdateDocTemplate = () => useEntityUpdate({ root: KEY, mutationFn: service.updateTemplate, meta: { errorTitle: "Could not save the template", errorToast: false } });
export const useDuplicateDocTemplate = mutation(service.duplicateTemplate, "Could not duplicate the template");
export const useCreateTemplateFromPage = mutation(service.createTemplateFromPage, "Could not save the page as a template");
export const useArchiveDocTemplate = () => useEntityRemove({ root: [...KEY, "templates"], mutationFn: service.archiveTemplate, alsoInvalidate: [KEY], meta: { errorTitle: "Could not archive the template" } });
/** Unarchive: the template leaves the Archived list and is back in the gallery. */
export const useUnarchiveDocTemplate = () => useEntityRemove({ root: [...KEY, "templates"], mutationFn: service.unarchiveTemplate, alsoInvalidate: [KEY], meta: { errorTitle: "Could not unarchive the template" } });

export const useChecklists = (params: Params) => useQuery({ queryKey: [...KEY, "checklists", params], queryFn: () => service.getChecklists(params), placeholderData: keepPreviousData });
export const useChecklist = (id: string | undefined) => useQuery({ queryKey: [...KEY, "checklist", id], queryFn: () => service.getChecklist(id as string), enabled: !!id });
export const useCreateChecklist = mutation(service.createChecklist, "Could not create the checklist");
export const useUpdateChecklist = () => useEntityUpdate({ root: KEY, mutationFn: service.updateChecklist, meta: { errorTitle: "Could not update the checklist" } });
/** Autosaved item editor: failures show in its <SaveStatus />. */
export const useReplaceChecklistItems = mutation(service.replaceChecklistItems, "Could not save the items", false);
export const useArchiveChecklist = () =>
    useOptimisticMutation({ roots: [KEY], meta: { errorTitle: "Could not archive the checklist" }, mutationFn: service.archiveChecklist, apply: (qc, id) => patchEntity(qc, KEY, id, { archived_at: new Date().toISOString() }) });
/** Unarchive: the checklist comes back inactive (switch it on again to start runs). */
export const useUnarchiveChecklist = () =>
    useOptimisticMutation({ roots: [KEY], meta: { errorTitle: "Could not unarchive the checklist" }, mutationFn: service.unarchiveChecklist, apply: (qc, id) => patchEntity(qc, KEY, id, { archived_at: null }) });
export const useStartChecklistRun = mutation(service.startChecklistRun, "Could not start the checklist");
export const useChecklistRuns = (params: Params) => useQuery({ queryKey: [...KEY, "runs", params], queryFn: () => service.getChecklistRuns(params), placeholderData: keepPreviousData });
export const useChecklistRun = (id: string | undefined) => useQuery({ queryKey: [...KEY, "run", id], queryFn: () => service.getChecklistRun(id as string), enabled: !!id });
const ITEM_STATUS = { complete: "COMPLETED", reopen: "PENDING", skip: "SKIPPED" } as const;
/** Optimistic: the item ticks / unticks / skips at once (progress refreshes when the request settles). */
export const useRunItemAction = () =>
    useOptimisticMutation({
        roots: [[...KEY, "run"]],
        alsoInvalidate: [KEY],
        meta: { errorTitle: "Could not update the item" },
        mutationFn: service.runItemAction,
        apply: (qc, v) =>
            qc.setQueryData<WikiChecklistRunDetail>([...KEY, "run", v.id], (d) =>
                d ? { ...d, items: d.items.map((it) => (it.id === v.itemId ? { ...it, status: ITEM_STATUS[v.action], completed_at: v.action === "complete" ? new Date().toISOString() : null, skipped_reason: v.action === "skip" ? v.reason ?? null : null } : it)) } : d),
    });
export const useCancelChecklistRun = () =>
    useOptimisticMutation({ roots: [KEY], meta: { errorTitle: "Could not cancel the run" }, mutationFn: service.cancelChecklistRun, apply: (qc, id) => patchEntity(qc, KEY, id, { status: "CANCELLED" }) });

export const useForms = (params: Params, enabled = true) => useQuery({ queryKey: [...KEY, "forms", params], queryFn: () => service.getForms(params), placeholderData: keepPreviousData, enabled });
export const useAssignedForms = () => useQuery({ queryKey: [...KEY, "forms", "assigned"], queryFn: service.getAssignedForms });
export const useForm = (id: string | undefined) => useQuery({ queryKey: [...KEY, "form", id], queryFn: () => service.getForm(id as string), enabled: !!id });
export const useCreateForm = mutation(service.createForm, "Could not create the form");
/** Autosaved form builder: failures show in its <SaveStatus />. */
export const useUpdateForm = mutation(service.updateForm, "Could not save the form", false);
const FORM_STATUS = { publish: "PUBLISHED", close: "CLOSED", reopen: "PUBLISHED", archive: "ARCHIVED" } as const;
/** Publish / close / reopen / archive: the status badge changes at once. */
export const useFormAction = () =>
    useOptimisticMutation({
        roots: [KEY],
        meta: { errorTitle: "Could not update the form" },
        mutationFn: service.formAction,
        apply: (qc, v) => { if (v.action in FORM_STATUS) patchEntity(qc, KEY, v.id, { status: FORM_STATUS[v.action as keyof typeof FORM_STATUS] }); },
    });
export const useDeleteForm = () => useEntityRemove({ root: KEY, mutationFn: service.deleteForm, meta: { errorTitle: "Could not move the form to the trash" } });
export const useFormAssignments = (id: string | undefined) => useQuery({ queryKey: [...KEY, "form", id, "assignments"], queryFn: () => service.getFormAssignments(id as string), enabled: !!id });
export const useCreateFormAssignment = mutation(service.createFormAssignment, "Could not assign the form");
export const useFillableForm = (id: string | undefined) => useQuery({ queryKey: [...KEY, "form", id, "fill"], queryFn: () => service.getFillableForm(id as string), enabled: !!id });
export const useSubmitForm = mutation(service.submitForm, "Could not submit");
export const useFormResponses = (id: string | undefined, params: Params) => useQuery({ queryKey: [...KEY, "form", id, "responses", params], queryFn: () => service.getFormResponses(id as string, params), enabled: !!id, placeholderData: keepPreviousData });
export const useFormSummary = (id: string | undefined) => useQuery({ queryKey: [...KEY, "form", id, "summary"], queryFn: () => service.getFormSummary(id as string), enabled: !!id });
/** Optimistic: the response's status changes at once. */
export const useReviewResponse = () =>
    useOptimisticMutation({
        roots: [[...KEY, "form"]],
        alsoInvalidate: [KEY],
        meta: { errorTitle: "Could not update the response" },
        mutationFn: service.reviewResponse,
        apply: (qc, v) => patchEntity(qc, [...KEY, "form", v.id, "responses"], v.submissionId, { status: v.status }),
    });

export const usePublicForm = (id: string | undefined) => useQuery({ queryKey: ["public-form", id], queryFn: () => service.getPublicForm(id as string), enabled: !!id, retry: false });
export const useSubmitPublicForm = () => useMutation({ mutationFn: service.submitPublicForm, meta: { errorTitle: "Could not submit" } });

export const useAskDocs = () => useMutation({ mutationFn: service.askDocs, meta: { errorTitle: "Could not answer" } });
export const useDocsAiStatus = (enabled = true) => useQuery({ queryKey: [...KEY, "ai-status"], queryFn: service.getDocsAiStatus, enabled, staleTime: STALE.options });
export const useReindexDocsAi = mutation(service.reindexDocsAi, "Could not rebuild the index");
export const useDocsAnalytics = (params: Params) => useQuery({ queryKey: [...KEY, "analytics", params], queryFn: () => service.getDocsAnalytics(params), placeholderData: keepPreviousData });
/** The browser download is the feedback. */
export const useExportDocs = () => useMutation({ mutationFn: service.exportDocs, meta: { errorTitle: "Export failed" } });
/** The import dialog shows the result (and the error) inline. */
export const useImportDocs = mutation(service.importDocs, "Import failed", false);
export const useDocsTransfers = (enabled = true) => useQuery({ queryKey: [...KEY, "transfers"], queryFn: service.getDocsTransfers, enabled });
export const useDuplicatePage = mutation(service.duplicatePage, "Could not duplicate the page");
export const useSetSpaceMember = mutation(service.setSpaceMember, "Could not update access", true);
export const useRemoveSpaceMember = mutation(service.removeSpaceMember, "Could not remove access", true);

// --- Polls (15 §5b) -------------------------------------------------------------------
export const pollKey = (id: string) => [...KEY, "poll", id] as const;
export const usePolls = (params: Params) => useQuery({ queryKey: [...KEY, "polls", params], queryFn: () => service.getPolls(params), placeholderData: keepPreviousData });
/** One poll; live: votes anywhere refetch it (the API sends only the id, the refetch applies the caller's permissions). */
export const usePoll = (id: string | undefined) => {
    const qc = useQueryClient();
    useRealtimeEvent<{ id: string }>("docs.poll_updated", (e) => { if (e.id === id) qc.invalidateQueries({ queryKey: pollKey(e.id) }); }, !!id);
    return useQuery({ queryKey: pollKey(id ?? ""), queryFn: () => service.getPoll(id as string), enabled: !!id, retry: false });
};
const setPoll = (qc: ReturnType<typeof useQueryClient>, poll: WikiPoll) => { qc.setQueryData(pollKey(poll.id), poll); qc.invalidateQueries({ queryKey: [...KEY, "polls"] }); };
export const useCreatePoll = () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: service.createPoll, meta: { errorTitle: "Could not create the poll", errorToast: false }, onSuccess: (p) => setPoll(qc, p) });
};
export const useUpdatePoll = () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: service.updatePoll, meta: { errorTitle: "Could not save the poll", errorToast: false }, onSuccess: (p) => setPoll(qc, p) });
};
/** Optimistic: the picked options show at once; the counts come back from the server. */
export const useVotePoll = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.votePoll,
        meta: { errorTitle: "Could not save your vote" },
        onMutate: async (v) => {
            await qc.cancelQueries({ queryKey: pollKey(v.id) });
            const before = qc.getQueryData<WikiPoll>(pollKey(v.id));
            if (before) qc.setQueryData<WikiPoll>(pollKey(v.id), { ...before, my_option_ids: v.option_ids });
            return { before };
        },
        onError: (_e, v, c) => { if (c?.before) qc.setQueryData(pollKey(v.id), c.before); },
        onSuccess: (p) => setPoll(qc, p),
    });
};
export const usePollAction = () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: service.pollAction, meta: { errorTitle: "Could not update the poll" }, onSuccess: (p) => setPoll(qc, p) });
};
export const useDeletePoll = () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: service.deletePoll, meta: { errorTitle: "Could not move the poll to the trash" }, onSuccess: (_r, id) => { qc.removeQueries({ queryKey: pollKey(id) }); qc.invalidateQueries({ queryKey: [...KEY, "polls"] }); } });
};
/** The browser download is the feedback. */
export const useExportPoll = () => useMutation({ mutationFn: service.exportPoll, meta: { errorTitle: "Export failed" } });
