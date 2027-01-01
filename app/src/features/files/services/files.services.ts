import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type {
    MemberRef, CreateShareDto, CreateVaultEntryDto, DocumentApprovalRow, DocumentDetail, DocumentRow, DocumentShare, DocumentVersion, DownloadUrl, FolderDetail, FolderNode, PublicShareAccess, PublicShareInfo, RevealResult, StorageUsage, VaultEntry, CreateVaultGrantDto, DocumentCategoryRef, DocumentTemplate, DocumentTemplateDto, FolderTemplate, FolderTemplateDto, PortalUserRef, RetentionPolicy, RetentionPolicyDto, VaultEntryDetail,
} from "../interfaces/files.interfaces";
import type { Paginated } from "@/interfaces/pagination/pagination.interface";
import type { UnknownRecord } from "@/interfaces/api/unknown-record.interface";
import { apiGet, apiPost, apiPatch } from "@/config/api/request";

const R = () => ApiRoutes.files;
const del = async <T,>(url: string, body?: unknown): Promise<T> => (await axiosInstance.delete(url, body ? { data: body } : undefined)).data;

export const getDocuments = (params: UnknownRecord) => apiGet<Paginated<DocumentRow>>(R().documents, params);
export const getRecent = () => apiGet<{ last_accessed_at: string; access_count: number; document: DocumentRow }[]>(R().recent);
export const getFavorites = () => apiGet<{ documents: DocumentRow[]; folders: { id: string; name: string }[] }>(R().favorites);
export const getStorageUsage = () => apiGet<StorageUsage>(R().storageUsage);
export const getDocument = (id: string) => apiGet<DocumentDetail>(R().document.detail(id));
export const updateDocument = ({ id, ...dto }: { id: string; title?: string; description?: string; is_sensitive?: boolean; customer_visible?: boolean }) => apiPatch<DocumentDetail>(R().document.detail(id), dto);
export const moveDocument = ({ id, folder_id }: { id: string; folder_id: string | null }) => apiPost(R().document.action(id, "move"), { folder_id });
export const archiveDocument = (id: string) => apiPost(R().document.action(id, "archive"));
export const unarchiveDocument = (id: string) => apiPost<DocumentDetail>(R().document.action(id, "unarchive"));
export const deleteDocument = (id: string) => del(R().document.detail(id));
export const restoreDocument = (id: string) => apiPost(R().document.action(id, "restore"));
export const setDocumentFavorite = ({ id, on }: { id: string; on: boolean }) => (on ? apiPost(R().document.action(id, "favorite")) : del(R().document.action(id, "favorite")));
export const setLegalHold = ({ id, on, reason }: { id: string; on: boolean; reason?: string }) => (on ? apiPost(R().document.action(id, "legal-hold"), { reason }) : del(R().document.action(id, "legal-hold")));
export const getVersions = (id: string) => apiGet<DocumentVersion[]>(R().document.versions(id));
export const restoreVersion = ({ id, versionId }: { id: string; versionId: string }) => apiPost(R().document.restoreVersion(id, versionId));
export const getDownloadUrl = (id: string, params: { version_id?: string; disposition?: "inline" | "attachment" } = {}) => apiGet<DownloadUrl>(R().document.downloadUrl(id), params);

/** Multipart upload with progress. `document_id` uploads a new version of that document; `title` defaults (API) to the file name without its extension. */
export const uploadFile = async ({ file, folder_id, document_id, title, change_note, onProgress }: { file: File; folder_id?: string | null; document_id?: string; title?: string; change_note?: string; onProgress?: (pct: number) => void }) => {
    const form = new FormData();
    form.append("file", file);
    if (title?.trim() && !document_id) form.append("title", title.trim());
    if (folder_id) form.append("folder_id", folder_id);
    if (document_id) form.append("document_id", document_id);
    if (change_note) form.append("change_note", change_note);
    const res = await axiosInstance.post<DocumentDetail>(R().upload, form, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
    });
    return res.data;
};

// Folders
export const getFolderTree = () => apiGet<FolderNode[]>(R().folders.tree);
export const getFolder = (id: string) => apiGet<FolderDetail>(R().folders.detail(id));
export const createFolder = (dto: { name: string; parent_folder_id?: string; description?: string }) => apiPost<FolderNode>(R().folders.list, dto);
export const renameFolder = ({ id, name }: { id: string; name: string }) => apiPatch(R().folders.detail(id), { name });
export const moveFolder = ({ id, parent_folder_id }: { id: string; parent_folder_id: string | null }) => apiPost<FolderDetail>(R().folders.move(id), { parent_folder_id });
export const deleteFolder = (id: string) => del(R().folders.detail(id));

// Shares
export const getShareDirectory = () => apiGet<{ members: MemberRef[]; teams: { id: string; name: string }[] }>(R().shares.directory);
export const getShares = (params: UnknownRecord) => apiGet<Paginated<DocumentShare>>(R().shares.list, params);
export const createShare = (dto: CreateShareDto) => apiPost<DocumentShare>(R().shares.list, dto);
export const revokeShare = (id: string) => apiPost(R().shares.revoke(id));

// Approvals
export const getApprovals = (params: UnknownRecord) => apiGet<Paginated<DocumentApprovalRow>>(R().approvals.list, params);
export const requestApproval = (dto: { document_id: string; approver_membership_ids: string[]; title?: string; message?: string; due_at?: string }) => apiPost<DocumentApprovalRow>(R().approvals.list, dto);
export const decideApproval = ({ id, decision, comment }: { id: string; decision: string; comment?: string }) => apiPost(R().approvals.decision(id), { decision, comment });
export const cancelApproval = (id: string) => apiPost(R().approvals.cancel(id));

// Permanent deletion (request → approval by someone else)
export const getDeletionRequests = (params: UnknownRecord) => apiGet<Paginated<{ id: string; document_id: string; status: string; reason: string | null; created_at: string; requested_by_membership_id: string | null }>>(R().deletionRequests.list, params);
export const requestDeletion = ({ document_id, reason }: { document_id: string; reason?: string }) => apiPost(R().deletionRequests.list, { document_id, reason });
export const deletionRequestAction = ({ id, action, reason }: { id: string; action: "approve" | "reject" | "cancel"; reason?: string }) => apiPost(R().deletionRequests.action(id, action), action === "reject" ? { reason } : {});

// Vault
export const getVaultEntries = (params: UnknownRecord) => apiGet<Paginated<VaultEntry>>(R().vault.list, params);
export const getVaultEntry = (id: string) => apiGet<VaultEntry>(R().vault.detail(id));
export const createVaultEntry = (dto: CreateVaultEntryDto) => apiPost<VaultEntry>(R().vault.list, dto);
export const updateVaultEntry = ({ id, ...dto }: Partial<CreateVaultEntryDto> & { id: string }) => apiPatch<VaultEntry>(R().vault.detail(id), dto);
export const deleteVaultEntry = (id: string) => del(R().vault.detail(id));
export const revealVaultEntry = ({ id, reason }: { id: string; reason?: string }) => apiPost<RevealResult>(R().vault.reveal(id), { reason });
export const logVaultCopy = (id: string) => apiPost(R().vault.copy(id));

// Public share (no credential)
export const getPublicShare = (token: string) => apiGet<PublicShareInfo>(R().public.share(token));
export const accessPublicShare = ({ token, password }: { token: string; password?: string }) => apiPost<PublicShareAccess>(R().public.access(token), { password });

// Vault grants (17 §12)
export const getVaultEntryDetail = (id: string) => apiGet<VaultEntryDetail>(R().vault.detail(id));
export const addVaultGrant = ({ id, ...dto }: CreateVaultGrantDto & { id: string }) => apiPost(R().vault.grants(id), dto);
export const revokeVaultGrant = ({ id, grantId }: { id: string; grantId: string }) => del(R().vault.grant(id, grantId));
export const getVaultPortalUsers = (id: string) => apiGet<PortalUserRef[]>(R().vault.portalUsers(id));

// Retention (17 §13)
export const getCategories = () => apiGet<DocumentCategoryRef[]>(R().categories);
export const getRetentionPolicies = (params?: { archived?: boolean }) => apiGet<RetentionPolicy[]>(R().retention.policies, params);
export const createRetentionPolicy = (dto: RetentionPolicyDto) => apiPost<RetentionPolicy>(R().retention.policies, dto);
export const updateRetentionPolicy = ({ id, ...dto }: Partial<RetentionPolicyDto> & { id: string }) => apiPatch<RetentionPolicy>(R().retention.policy(id), dto);
export const archiveRetentionPolicy = (id: string) => apiPost(R().retention.archive(id));
export const restoreRetentionPolicy = (id: string) => apiPost<RetentionPolicy>(R().retention.restore(id));

// Templates (17 §4, §7)
export const getFolderTemplates = (params: UnknownRecord) => apiGet<Paginated<FolderTemplate>>(R().folderTemplates.list, params);
export const createFolderTemplate = (dto: FolderTemplateDto) => apiPost<FolderTemplate>(R().folderTemplates.list, dto);
export const updateFolderTemplate = ({ id, ...dto }: Partial<FolderTemplateDto> & { id: string }) => apiPatch<FolderTemplate>(R().folderTemplates.detail(id), dto);
export const archiveFolderTemplate = (id: string) => apiPost(R().folderTemplates.action(id, "archive"));
export const restoreFolderTemplate = (id: string) => apiPost<FolderTemplate>(R().folderTemplates.action(id, "restore"));
export const applyFolderTemplate = ({ id, ...dto }: { id: string; parent_folder_id?: string; root_name?: string }) => apiPost<{ root_folder_id: string | null; created: { id: string; name: string }[] }>(R().folderTemplates.action(id, "apply"), dto);
export const getDocumentTemplates = (params: UnknownRecord) => apiGet<Paginated<DocumentTemplate>>(R().documentTemplates.list, params);
export const getDocumentTemplate = (id: string) => apiGet<DocumentTemplate>(R().documentTemplates.detail(id));
export const createDocumentTemplate = (dto: DocumentTemplateDto) => apiPost<DocumentTemplate>(R().documentTemplates.list, dto);
export const updateDocumentTemplate = ({ id, ...dto }: Partial<DocumentTemplateDto> & { id: string }) => apiPatch<DocumentTemplate>(R().documentTemplates.detail(id), dto);
export const archiveDocumentTemplate = (id: string) => apiPost(R().documentTemplates.action(id, "archive"));
export const restoreDocumentTemplate = (id: string) => apiPost<DocumentTemplate>(R().documentTemplates.action(id, "restore"));
export const generateFromTemplate = ({ id, ...dto }: { id: string; values: Record<string, string>; title?: string; folder_id?: string }) => apiPost<{ document_id: string; title: string; filename: string }>(R().documentTemplates.action(id, "generate"), dto);
