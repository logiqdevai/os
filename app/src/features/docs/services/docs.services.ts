import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type {
    ChecklistItemInput, CreateChecklistDto, CreateFormDto, CreatePageDto, CreateSpaceDto, CreateTemplateDto, TemplateFromPageDto, CustomForm, CustomFormDetail, DocsDirectory,
    FillableForm, FormAssignment, FormRecipient, FormSubmission, FormSummary, MyFormAssignment, Paginated, UpdateFormDto, UpdatePageDto, UpdateSpaceDto,
    WikiAcknowledgements, ChecklistRunRecordType, WikiChecklist, WikiChecklistRun, WikiChecklistRunDetail, WikiHome, WikiPageComment, WikiPageDetail, WikiPageLinks, WikiPageListItem, WikiPagePermissions, SetPagePermissionsDto,
    PollInput, WikiPoll, WikiPageVersion, WikiSpace, WikiSpaceDetail, WikiPrincipalType, WikiPermissionLevel, WikiTemplate, WikiTreeNode, DocsAiAnswer, DocsAiStatus, DocsAnalytics, DocsExportScope, DocsImportResult, DocsTransferJob,
} from "../interfaces/docs.interfaces";

const R = () => ApiRoutes.docs;
type Params = Record<string, unknown>;
const get = async <T,>(url: string, params?: Params): Promise<T> => (await axiosInstance.get(url, { params })).data;
const post = async <T,>(url: string, body?: unknown): Promise<T> => (await axiosInstance.post(url, body ?? {})).data;
const patch = async <T,>(url: string, body: unknown): Promise<T> => (await axiosInstance.patch(url, body)).data;
const put = async <T,>(url: string, body: unknown): Promise<T> => (await axiosInstance.put(url, body)).data;
const del = async <T,>(url: string): Promise<T> => (await axiosInstance.delete(url)).data;

export const getHome = () => get<WikiHome>(R().home);
export const searchPages = (params: Params) => get<Paginated<WikiPageListItem>>(R().search, params);
export const getTrash = (params: Params) => get<Paginated<WikiPageListItem>>(R().trash, params);
export const getDirectory = (search?: string) => get<DocsDirectory>(R().spaces.directory, { search });

// Spaces
export const getSpaces = (params: Params) => get<Paginated<WikiSpace>>(R().spaces.list, params);
export const getSpace = (id: string) => get<WikiSpaceDetail>(R().spaces.detail(id));
export const getSpaceTree = (id: string) => get<WikiTreeNode[]>(R().spaces.tree(id));
export const createSpace = (dto: CreateSpaceDto) => post<WikiSpace>(R().spaces.list, dto);
export const updateSpace = ({ id, ...dto }: UpdateSpaceDto & { id: string }) => patch<WikiSpace>(R().spaces.detail(id), dto);
export const archiveSpace = (id: string) => post<WikiSpace>(R().spaces.archive(id));
export const unarchiveSpace = (id: string) => post<WikiSpace>(R().spaces.unarchive(id));

// Pages
export const getPages = (params: Params) => get<Paginated<WikiPageListItem>>(R().pages.list, params);
export const getPage = (id: string) => get<WikiPageDetail>(R().pages.detail(id));
export const createPage = (dto: CreatePageDto) => post<WikiPageDetail>(R().pages.list, dto);
export const updatePage = ({ id, ...dto }: UpdatePageDto & { id: string }) => patch<WikiPageDetail>(R().pages.detail(id), dto);
export const movePage = ({ id, ...dto }: { id: string; parent_page_id?: string | null; space_id?: string; sort_order?: number }) => post(R().pages.action(id, "move"), dto);
export const pageAction = ({ id, action, body }: { id: string; action: "archive" | "unarchive" | "trash" | "restore" | "acknowledge" | "reacknowledge"; body?: unknown }) => post(R().pages.action(id, action), body);
/** Upload an image for the page (cover or inline). `src` goes in the markdown, `document_id` in cover_document_id. */
export const uploadPageImage = async ({ id, file }: { id: string; file: File }) => {
    const form = new FormData();
    form.append("file", file);
    return (await axiosInstance.post<{ document_id: string; src: string; url: string; expires_at: string }>(R().pages.attachments(id), form, { headers: { "Content-Type": "multipart/form-data" } })).data;
};
export const getPageImageUrl = (id: string, documentId: string) => get<{ url: string; expires_at: string }>(R().pages.attachmentUrl(id, documentId));
export const deletePage = (id: string) => del(R().pages.detail(id));
export const setFavorite = ({ id, on }: { id: string; on: boolean }) => (on ? post(R().pages.action(id, "favorite")) : del(R().pages.action(id, "favorite")));
export const recordView = (id: string) => post(R().pages.action(id, "view"));
export const getVersions = (id: string) => get<WikiPageVersion[]>(R().pages.versions(id));
export const getVersion = (id: string, n: number) => get<WikiPageVersion>(R().pages.version(id, n));
export const restoreVersion = ({ id, n }: { id: string; n: number }) => post(R().pages.restoreVersion(id, n));
export const getComments = (id: string) => get<WikiPageComment[]>(R().pages.comments(id));
export const addComment = ({ id, body, parent_comment_id }: { id: string; body: string; parent_comment_id?: string }) => post<WikiPageComment>(R().pages.comments(id), { body, parent_comment_id });
export const commentAction = ({ id, commentId, action }: { id: string; commentId: string; action: "resolve" | "reopen" }) => post(R().pages.commentAction(id, commentId, action));
export const deleteComment = ({ id, commentId }: { id: string; commentId: string }) => del(R().pages.comment(id, commentId));
export const getLinks = (id: string) => get<WikiPageLinks>(R().pages.links(id));
export const getPagePermissions = (id: string) => get<WikiPagePermissions>(R().pages.permissions(id));
export const setPagePermissions = ({ id, ...dto }: SetPagePermissionsDto & { id: string }) => put<WikiPagePermissions>(R().pages.permissions(id), dto);
export const getAcknowledgements = (id: string) => get<WikiAcknowledgements>(R().pages.acknowledgements(id));

// Templates
export const getTemplates = (params: Params) => get<Paginated<WikiTemplate>>(R().templates.list, params);
export const createTemplate = (dto: CreateTemplateDto) => post<WikiTemplate>(R().templates.list, dto);
export const updateTemplate = ({ id, ...dto }: Partial<CreateTemplateDto> & { id: string }) => patch<WikiTemplate>(R().templates.detail(id), dto);
export const archiveTemplate = (id: string) => post(R().templates.action(id, "archive"));
export const unarchiveTemplate = (id: string) => post(R().templates.action(id, "unarchive"));
export const duplicateTemplate = (id: string) => post<WikiTemplate>(R().templates.action(id, "duplicate"));
/** "Save as template" from a page (docs.spaces.manage). */
export const createTemplateFromPage = (dto: TemplateFromPageDto) => post<WikiTemplate>(R().templates.fromPage, dto);

// Checklists
export const getChecklists = (params: Params) => get<Paginated<WikiChecklist>>(R().checklists.list, params);
export const getChecklist = (id: string) => get<WikiChecklist>(R().checklists.detail(id));
export const createChecklist = (dto: CreateChecklistDto) => post<WikiChecklist>(R().checklists.list, dto);
export const updateChecklist = ({ id, ...dto }: Partial<Omit<CreateChecklistDto, "items">> & { id: string }) => patch<WikiChecklist>(R().checklists.detail(id), dto);
export const replaceChecklistItems = ({ id, items }: { id: string; items: ChecklistItemInput[] }) => put<WikiChecklist>(R().checklists.items(id), { items });
export const archiveChecklist = (id: string) => post(R().checklists.archive(id));
export const unarchiveChecklist = (id: string) => post(R().checklists.unarchive(id));
export const startChecklistRun = ({ id, ...body }: { id: string; subject_membership_id?: string; entity_type?: ChecklistRunRecordType; entity_id?: string; due_at?: string }) => post<WikiChecklistRun>(R().checklists.runs(id), body);
export const getChecklistRuns = (params: Params) => get<Paginated<WikiChecklistRun>>(R().runs.list, params);
export const getChecklistRun = (id: string) => get<WikiChecklistRunDetail>(R().runs.detail(id));
export const runItemAction = ({ id, itemId, action, reason }: { id: string; itemId: string; action: "complete" | "reopen" | "skip"; reason?: string }) => post(R().runs.item(id, itemId, action), action === "skip" ? { reason } : {});
export const cancelChecklistRun = (id: string) => post(R().runs.cancel(id));

// Forms
export const getForms = (params: Params) => get<Paginated<CustomForm>>(R().forms.list, params);
export const getAssignedForms = () => get<MyFormAssignment[]>(R().forms.assigned);
export const getForm = (id: string) => get<CustomFormDetail>(R().forms.detail(id));
export const createForm = (dto: CreateFormDto) => post<CustomForm>(R().forms.list, dto);
export const updateForm = ({ id, ...dto }: UpdateFormDto & { id: string }) => patch<CustomForm>(R().forms.detail(id), dto);
export const formAction = ({ id, action, body }: { id: string; action: "publish" | "close" | "reopen" | "archive" | "unarchive"; body?: unknown }) => post<CustomForm>(R().forms.action(id, action), body);
export const deleteForm = (id: string) => del(R().forms.detail(id));
export const getFormAssignments = (id: string) => get<FormAssignment[]>(R().forms.assignments(id));
export const getFormRecipients = (id: string) => get<FormRecipient[]>(R().forms.recipients(id));
export const createFormAssignment = ({ id, ...dto }: { id: string; target_type: string; target_id?: string; due_at?: string; message?: string }) => post<FormAssignment>(R().forms.assignments(id), dto);
export const getFillableForm = (id: string) => get<FillableForm>(R().forms.fill(id));
export const submitForm = ({ id, answers }: { id: string; answers: Record<string, unknown> }) => post(R().forms.submissions(id), { answers });
export const getFormResponses = (id: string, params: Params) => get<Paginated<FormSubmission>>(R().forms.responses(id), params);
export const getFormSummary = (id: string) => get<FormSummary>(R().forms.summary(id));
export const reviewResponse = ({ id, submissionId, status, review_notes }: { id: string; submissionId: string; status: string; review_notes?: string }) => patch(R().forms.response(id, submissionId), { status, review_notes });

// Public form (no credential)
export const getPublicForm = (id: string) => get<FillableForm>(R().publicForms.detail(id));
export const submitPublicForm = ({ id, answers }: { id: string; answers: Record<string, unknown> }) => post<{ confirmation_message?: string | null }>(R().publicForms.submit(id), { answers });

// AI Q&A (15 §6)
export const askDocs = (dto: { question: string; space_id?: string }) => post<DocsAiAnswer>(R().ai.ask, dto);
export const getDocsAiStatus = () => get<DocsAiStatus>(R().ai.status);
export const reindexDocsAi = () => post<{ pages: number; chunks: number; embedded: number; ai_configured: boolean }>(R().ai.reindex);

// Analytics, import / export (15 §2)
export const getDocsAnalytics = (params: Params) => get<DocsAnalytics>(R().analytics, params);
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
export const getDocsTransfers = () => get<DocsTransferJob[]>(R().transfers);
export const duplicatePage = ({ id, ...dto }: { id: string; title?: string; parent_page_id?: string | null; space_id?: string; include_children?: boolean }) => post<{ id: string; title: string }>(R().pages.action(id, "duplicate"), dto);
export const setSpaceMember = ({ id, ...dto }: { id: string; principal_type: WikiPrincipalType; principal_id: string; level: WikiPermissionLevel }) => put(R().spaces.members(id), dto);
export const removeSpaceMember = ({ id, memberId }: { id: string; memberId: string }) => del(R().spaces.member(id, memberId));

// --- Polls (15 §5b) -------------------------------------------------------------------
export const getPolls = (params: Params) => get<Paginated<WikiPoll>>(R().polls.list, params);
export const getPoll = (id: string) => get<WikiPoll>(R().polls.detail(id));
export const createPoll = (dto: PollInput) => post<WikiPoll>(R().polls.list, dto);
export const updatePoll = ({ id, ...dto }: Partial<PollInput> & { id: string }) => patch<WikiPoll>(R().polls.detail(id), dto);
export const votePoll = ({ id, option_ids }: { id: string; option_ids: string[] }) => put<WikiPoll>(R().polls.vote(id), { option_ids });
export const pollAction = ({ id, action }: { id: string; action: "close" | "reopen" | "archive" | "unarchive" }) => post<WikiPoll>(R().polls.action(id, action));
export const deletePoll = (id: string) => del<{ id: string; trashed: true; purge_at: string | null }>(R().polls.detail(id));
/** Downloads the results CSV (the API returns { filename, content }). */
export const exportPoll = async (id: string) => {
    const { filename, content } = await post<{ filename: string; content: string }>(R().polls.action(id, "export"));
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
