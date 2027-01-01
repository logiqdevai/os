import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type {
    ChecklistItemInput, CreateChecklistDto, CreateFormDto, CreatePageDto, CreateSpaceDto, CreateTemplateDto, TemplateFromPageDto, CustomForm, CustomFormDetail, DocsDirectory, FillableForm, FormAssignment, FormRecipient, FormSubmission, FormSummary, MyFormAssignment, UpdateFormDto, UpdatePageDto, UpdateSpaceDto, WikiAcknowledgements, ChecklistRunRecordType, WikiChecklist, WikiChecklistRun, WikiChecklistRunDetail, WikiHome, WikiPageComment, WikiPageDetail, WikiPageLinks, WikiPageListItem, WikiPagePermissions, SetPagePermissionsDto, PollInput, WikiPoll, WikiPageVersion, WikiSpace, WikiSpaceDetail, WikiPrincipalType, WikiPermissionLevel, WikiTemplate, WikiTreeNode, DocsAiAnswer, DocsAiStatus, DocsAnalytics, DocsExportScope, DocsImportResult, DocsTransferJob,
} from "../interfaces/docs.interfaces";
import type { Paginated } from "@/interfaces/pagination/pagination.interface";
import type { UnknownRecord } from "@/interfaces/api/unknown-record.interface";
import { apiGet, apiPost, apiPatch, apiPut, apiDelete } from "@/config/api/request";

const R = () => ApiRoutes.docs;
export const getHome = () => apiGet<WikiHome>(R().home);
export const searchPages = (params: UnknownRecord) => apiGet<Paginated<WikiPageListItem>>(R().search, params);
export const getTrash = (params: UnknownRecord) => apiGet<Paginated<WikiPageListItem>>(R().trash, params);
export const getDirectory = (search?: string) => apiGet<DocsDirectory>(R().spaces.directory, { search });

// Spaces
export const getSpaces = (params: UnknownRecord) => apiGet<Paginated<WikiSpace>>(R().spaces.list, params);
export const getSpace = (id: string) => apiGet<WikiSpaceDetail>(R().spaces.detail(id));
export const getSpaceTree = (id: string) => apiGet<WikiTreeNode[]>(R().spaces.tree(id));
export const createSpace = (dto: CreateSpaceDto) => apiPost<WikiSpace>(R().spaces.list, dto);
export const updateSpace = ({ id, ...dto }: UpdateSpaceDto & { id: string }) => apiPatch<WikiSpace>(R().spaces.detail(id), dto);
export const archiveSpace = (id: string) => apiPost<WikiSpace>(R().spaces.archive(id));
export const unarchiveSpace = (id: string) => apiPost<WikiSpace>(R().spaces.unarchive(id));

// Pages
export const getPages = (params: UnknownRecord) => apiGet<Paginated<WikiPageListItem>>(R().pages.list, params);
export const getPage = (id: string) => apiGet<WikiPageDetail>(R().pages.detail(id));
export const createPage = (dto: CreatePageDto) => apiPost<WikiPageDetail>(R().pages.list, dto);
export const updatePage = ({ id, ...dto }: UpdatePageDto & { id: string }) => apiPatch<WikiPageDetail>(R().pages.detail(id), dto);
export const movePage = ({ id, ...dto }: { id: string; parent_page_id?: string | null; space_id?: string; sort_order?: number }) => apiPost(R().pages.action(id, "move"), dto);
export const pageAction = ({ id, action, body }: { id: string; action: "archive" | "unarchive" | "trash" | "restore" | "acknowledge" | "reacknowledge"; body?: unknown }) => apiPost(R().pages.action(id, action), body);
/** Upload an image for the page (cover or inline). `src` goes in the markdown, `document_id` in cover_document_id. */
export const uploadPageImage = async ({ id, file }: { id: string; file: File }) => {
    const form = new FormData();
    form.append("file", file);
    return (await axiosInstance.post<{ document_id: string; src: string; url: string; expires_at: string }>(R().pages.attachments(id), form, { headers: { "Content-Type": "multipart/form-data" } })).data;
};
export const getPageImageUrl = (id: string, documentId: string) => apiGet<{ url: string; expires_at: string }>(R().pages.attachmentUrl(id, documentId));
export const deletePage = (id: string) => apiDelete(R().pages.detail(id));
export const setFavorite = ({ id, on }: { id: string; on: boolean }) => (on ? apiPost(R().pages.action(id, "favorite")) : apiDelete(R().pages.action(id, "favorite")));
export const recordView = (id: string) => apiPost(R().pages.action(id, "view"));
export const getVersions = (id: string) => apiGet<WikiPageVersion[]>(R().pages.versions(id));
export const getVersion = (id: string, n: number) => apiGet<WikiPageVersion>(R().pages.version(id, n));
export const restoreVersion = ({ id, n }: { id: string; n: number }) => apiPost(R().pages.restoreVersion(id, n));
export const getComments = (id: string) => apiGet<WikiPageComment[]>(R().pages.comments(id));
export const addComment = ({ id, body, parent_comment_id }: { id: string; body: string; parent_comment_id?: string }) => apiPost<WikiPageComment>(R().pages.comments(id), { body, parent_comment_id });
export const commentAction = ({ id, commentId, action }: { id: string; commentId: string; action: "resolve" | "reopen" }) => apiPost(R().pages.commentAction(id, commentId, action));
export const deleteComment = ({ id, commentId }: { id: string; commentId: string }) => apiDelete(R().pages.comment(id, commentId));
export const getLinks = (id: string) => apiGet<WikiPageLinks>(R().pages.links(id));
export const getPagePermissions = (id: string) => apiGet<WikiPagePermissions>(R().pages.permissions(id));
export const setPagePermissions = ({ id, ...dto }: SetPagePermissionsDto & { id: string }) => apiPut<WikiPagePermissions>(R().pages.permissions(id), dto);
export const getAcknowledgements = (id: string) => apiGet<WikiAcknowledgements>(R().pages.acknowledgements(id));

// Templates
export const getTemplates = (params: UnknownRecord) => apiGet<Paginated<WikiTemplate>>(R().templates.list, params);
export const createTemplate = (dto: CreateTemplateDto) => apiPost<WikiTemplate>(R().templates.list, dto);
export const updateTemplate = ({ id, ...dto }: Partial<CreateTemplateDto> & { id: string }) => apiPatch<WikiTemplate>(R().templates.detail(id), dto);
export const archiveTemplate = (id: string) => apiPost(R().templates.action(id, "archive"));
export const unarchiveTemplate = (id: string) => apiPost(R().templates.action(id, "unarchive"));
export const duplicateTemplate = (id: string) => apiPost<WikiTemplate>(R().templates.action(id, "duplicate"));
/** "Save as template" from a page (docs.spaces.manage). */
export const createTemplateFromPage = (dto: TemplateFromPageDto) => apiPost<WikiTemplate>(R().templates.fromPage, dto);

// Checklists
export const getChecklists = (params: UnknownRecord) => apiGet<Paginated<WikiChecklist>>(R().checklists.list, params);
export const getChecklist = (id: string) => apiGet<WikiChecklist>(R().checklists.detail(id));
export const createChecklist = (dto: CreateChecklistDto) => apiPost<WikiChecklist>(R().checklists.list, dto);
export const updateChecklist = ({ id, ...dto }: Partial<Omit<CreateChecklistDto, "items">> & { id: string }) => apiPatch<WikiChecklist>(R().checklists.detail(id), dto);
export const replaceChecklistItems = ({ id, items }: { id: string; items: ChecklistItemInput[] }) => apiPut<WikiChecklist>(R().checklists.items(id), { items });
export const archiveChecklist = (id: string) => apiPost(R().checklists.archive(id));
export const unarchiveChecklist = (id: string) => apiPost(R().checklists.unarchive(id));
export const startChecklistRun = ({ id, ...body }: { id: string; subject_membership_id?: string; entity_type?: ChecklistRunRecordType; entity_id?: string; due_at?: string }) => apiPost<WikiChecklistRun>(R().checklists.runs(id), body);
export const getChecklistRuns = (params: UnknownRecord) => apiGet<Paginated<WikiChecklistRun>>(R().runs.list, params);
export const getChecklistRun = (id: string) => apiGet<WikiChecklistRunDetail>(R().runs.detail(id));
export const runItemAction = ({ id, itemId, action, reason }: { id: string; itemId: string; action: "complete" | "reopen" | "skip"; reason?: string }) => apiPost(R().runs.item(id, itemId, action), action === "skip" ? { reason } : {});
export const cancelChecklistRun = (id: string) => apiPost(R().runs.cancel(id));

// Forms
export const getForms = (params: UnknownRecord) => apiGet<Paginated<CustomForm>>(R().forms.list, params);
export const getAssignedForms = () => apiGet<MyFormAssignment[]>(R().forms.assigned);
export const getForm = (id: string) => apiGet<CustomFormDetail>(R().forms.detail(id));
export const createForm = (dto: CreateFormDto) => apiPost<CustomForm>(R().forms.list, dto);
export const updateForm = ({ id, ...dto }: UpdateFormDto & { id: string }) => apiPatch<CustomForm>(R().forms.detail(id), dto);
export const formAction = ({ id, action, body }: { id: string; action: "publish" | "close" | "reopen" | "archive" | "unarchive"; body?: unknown }) => apiPost<CustomForm>(R().forms.action(id, action), body);
export const deleteForm = (id: string) => apiDelete(R().forms.detail(id));
export const getFormAssignments = (id: string) => apiGet<FormAssignment[]>(R().forms.assignments(id));
export const getFormRecipients = (id: string) => apiGet<FormRecipient[]>(R().forms.recipients(id));
export const createFormAssignment = ({ id, ...dto }: { id: string; target_type: string; target_id?: string; due_at?: string; message?: string }) => apiPost<FormAssignment>(R().forms.assignments(id), dto);
export const getFillableForm = (id: string) => apiGet<FillableForm>(R().forms.fill(id));
export const submitForm = ({ id, answers }: { id: string; answers: Record<string, unknown> }) => apiPost(R().forms.submissions(id), { answers });
export const getFormResponses = (id: string, params: UnknownRecord) => apiGet<Paginated<FormSubmission>>(R().forms.responses(id), params);
export const getFormSummary = (id: string) => apiGet<FormSummary>(R().forms.summary(id));
export const reviewResponse = ({ id, submissionId, status, review_notes }: { id: string; submissionId: string; status: string; review_notes?: string }) => apiPatch(R().forms.response(id, submissionId), { status, review_notes });

// Public form (no credential)
export const getPublicForm = (id: string) => apiGet<FillableForm>(R().publicForms.detail(id));
export const submitPublicForm = ({ id, answers }: { id: string; answers: Record<string, unknown> }) => apiPost<{ confirmation_message?: string | null }>(R().publicForms.submit(id), { answers });

// AI Q&A (15 §6)
export const askDocs = (dto: { question: string; space_id?: string }) => apiPost<DocsAiAnswer>(R().ai.ask, dto);
export const getDocsAiStatus = () => apiGet<DocsAiStatus>(R().ai.status);
export const reindexDocsAi = () => apiPost<{ pages: number; chunks: number; embedded: number; ai_configured: boolean }>(R().ai.reindex);

// Analytics, import / export (15 §2)
export const getDocsAnalytics = (params: UnknownRecord) => apiGet<DocsAnalytics>(R().analytics, params);
/** Downloads the export ZIP with the caller's credentials; API errors (sent as a JSON blob) become readable messages. */
export const exportDocs = async (params: { scope: DocsExportScope; page_id?: string; space_id?: string }) => {
    let res;
    try {
        res = await axiosInstance.get<Blob>(R().export, { params, responseType: "blob" });
    } catch (error) {
        const data = (error as { response?: { data?: unknown } }).response?.data;
        if (data instanceof Blob) {
            const body = JSON.parse(await data.text().catch(() => "{}")) as { message?: string | string[] };
            throw new Error(Array.isArray(body.message) ? body.message.join(". ") : body.message || "The export failed.");
        }
        throw error;
    }
    const name = /filename="?([^";]+)"?/.exec(String(res.headers["content-disposition"] ?? ""))?.[1] ?? "docs-export.zip";
    const href = URL.createObjectURL(res.data);
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    return name;
};
export const importDocs = async ({ file, space_id, parent_page_id }: { file: File; space_id: string; parent_page_id?: string }) => {
    const form = new FormData();
    form.append("file", file);
    form.append("space_id", space_id);
    if (parent_page_id) form.append("parent_page_id", parent_page_id);
    return (await axiosInstance.post<DocsImportResult>(R().import, form, { headers: { "Content-Type": "multipart/form-data" } })).data;
};
export const getDocsTransfers = () => apiGet<DocsTransferJob[]>(R().transfers);
export const duplicatePage = ({ id, ...dto }: { id: string; title?: string; parent_page_id?: string | null; space_id?: string; include_children?: boolean }) => apiPost<{ id: string; title: string }>(R().pages.action(id, "duplicate"), dto);
export const setSpaceMember = ({ id, ...dto }: { id: string; principal_type: WikiPrincipalType; principal_id: string; level: WikiPermissionLevel }) => apiPut(R().spaces.members(id), dto);
export const removeSpaceMember = ({ id, memberId }: { id: string; memberId: string }) => apiDelete(R().spaces.member(id, memberId));

// --- Polls (15 §5b) -------------------------------------------------------------------
export const getPolls = (params: UnknownRecord) => apiGet<Paginated<WikiPoll>>(R().polls.list, params);
export const getPoll = (id: string) => apiGet<WikiPoll>(R().polls.detail(id));
export const createPoll = (dto: PollInput) => apiPost<WikiPoll>(R().polls.list, dto);
export const updatePoll = ({ id, ...dto }: Partial<PollInput> & { id: string }) => apiPatch<WikiPoll>(R().polls.detail(id), dto);
export const votePoll = ({ id, option_ids }: { id: string; option_ids: string[] }) => apiPut<WikiPoll>(R().polls.vote(id), { option_ids });
export const pollAction = ({ id, action }: { id: string; action: "close" | "reopen" | "archive" | "unarchive" }) => apiPost<WikiPoll>(R().polls.action(id, action));
export const deletePoll = (id: string) => apiDelete<{ id: string; trashed: true; purge_at: string | null }>(R().polls.detail(id));
/** Downloads the results CSV (the API returns { filename, content }). */
export const exportPoll = async (id: string) => {
    const { filename, content } = await apiPost<{ filename: string; content: string }>(R().polls.action(id, "export"));
    const href = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    return filename;
};
