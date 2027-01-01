import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import { getPortalStoreState } from "@/stores/portal";
import { downloadFile } from "@/features/files/services/file-download.services";
import type {
    HelpArticle, HelpHome, PortalAttentionCounts, PortalCompany, PortalContract, PortalContractDetail, PortalProfileChangeTarget, PortalConversation, PortalConversationDetail, PortalDashboard, PortalDeliverable, PortalDocument, PortalInvoice, PortalMembershipOption, PortalNotificationPreferences, PortalNotificationPreferencesDto, PortalProject, PortalProjectDetail, PortalProposal, PortalRequest, PortalRequestDetail, PortalSession, PortalTeam,
} from "../interfaces/portal.interfaces";
import type { Paginated } from "@/interfaces/pagination/pagination.interface";
import type { UnknownRecord } from "@/interfaces/api/unknown-record.interface";

const R = () => ApiRoutes.portal.customer;
/** Every customer portal call carries the chosen company (CustomerPortalMembership). */
const cfg = (params?: UnknownRecord) => {
    const id = getPortalStoreState().membership_id;
    const headers: Record<string, string> = id ? { "X-Portal-Membership-Id": id } : {};
    return { params, headers };
};
const get = async <T,>(url: string, params?: UnknownRecord): Promise<T> => (await axiosInstance.get(url, cfg(params))).data;
const post = async <T,>(url: string, body?: unknown): Promise<T> => (await axiosInstance.post(url, body ?? {}, cfg())).data;
const patch = async <T,>(url: string, body: unknown): Promise<T> => (await axiosInstance.patch(url, body, cfg())).data;

export const getPortalMemberships = async (): Promise<PortalMembershipOption[]> => (await axiosInstance.get(R().memberships)).data;
export const getPortalSession = () => get<PortalSession>(R().me);
export const getPortalDashboard = () => get<PortalDashboard>(R().dashboard);
export const getPortalAttention = () => get<PortalAttentionCounts>(R().attention);
export const getPortalProjects = (params: UnknownRecord) => get<Paginated<PortalProject>>(R().projects, params);
export const getPortalProject = (id: string) => get<PortalProjectDetail>(R().project(id));
export const getPortalApprovals = (params: UnknownRecord) => get<Paginated<PortalDeliverable>>(R().approvals, params);
export const reviewDeliverable = ({ id, ...dto }: { id: string; decision: "ACCEPTED" | "CHANGES_REQUESTED" | "REJECTED"; comment?: string }) => post<{ id: string; status: string }>(R().review(id), dto);
export const getPortalRequests = (params: UnknownRecord) => get<Paginated<PortalRequest>>(R().requests, params);
export const getPortalRequest = (idOrRef: string) => get<PortalRequestDetail>(R().request(idOrRef));
export const createPortalRequest = (dto: { subject: string; description: string; type: string; priority?: string; project_id?: string }) => post<PortalRequestDetail>(R().requests, dto);
export const updatePortalRequest = ({ id, ...dto }: { id: string; subject?: string; description?: string; priority?: string }) => patch<PortalRequestDetail>(R().request(id), dto);
export const replyToPortalRequest = ({ id, body }: { id: string; body: string }) => post<PortalRequestDetail>(R().requestReplies(id), { body });
export const ratePortalRequest = ({ id, rating, comment }: { id: string; rating: number; comment?: string }) => post<{ success: boolean }>(R().requestRating(id), { rating, comment });
export const getPortalConversations = (params: UnknownRecord) => get<Paginated<PortalConversation>>(R().conversations, params);
export const getPortalConversation = (id: string) => get<PortalConversationDetail>(R().conversation(id));
export const startPortalConversation = (dto: { subject?: string; body: string }) => post<PortalConversationDetail>(R().conversations, dto);
export const postPortalMessage = ({ id, body }: { id: string; body: string }) => post<PortalConversationDetail>(R().conversationMessages(id), { body });
export const getPortalDocuments = (params: UnknownRecord) => get<Paginated<PortalDocument>>(R().documents, params);
export const getPortalProposals = (params: UnknownRecord) => get<Paginated<PortalProposal>>(R().proposals, params);
export const getPortalContracts = (params: UnknownRecord) => get<Paginated<PortalContract>>(R().contracts, params);
export const getPortalContract = (id: string) => get<PortalContractDetail>(R().contract(id));
/** Contract / proposal PDFs stream through the API with the portal session (the server checks they are shared with the company). */
export const downloadPortalContractPdf = ({ id, number }: { id: string; number: string }) => downloadFile(R().contractPdf(id), { headers: cfg().headers, fallbackName: `${number}.pdf` });
export const downloadPortalProposalPdf = ({ id, number }: { id: string; number: string }) => downloadFile(R().proposalPdf(id), { headers: cfg().headers, fallbackName: `${number}.pdf` });
export const getPortalInvoices = (params: UnknownRecord) => get<Paginated<PortalInvoice> & { outstanding: { currency: string; amount_due: string | null; count: number }[] }>(R().invoices, params);
export const getHelpHome = () => get<HelpHome>(R().knowledge);
export const getHelpArticles = (params: UnknownRecord) => get<Paginated<HelpArticle>>(R().articles, params);
export const getHelpArticle = (slug: string) => get<HelpArticle>(R().article(slug));
export const getPortalCompany = () => get<PortalCompany>(R().company);
export const requestProfileChange = (dto: { target?: PortalProfileChangeTarget; contact_id?: string; changes: Record<string, unknown> }) => post<{ id: string; status: string }>(R().profileChanges, dto);
export const getPortalTeam = () => get<PortalTeam>(R().team);
export const inviteColleagues = (dto: { emails: string[]; role_id?: string; message?: string }) => post<{ results: { email: string; status: string }[] }>(R().teamInvitations, dto);
export const cancelColleagueInvitation = (id: string) => post(R().cancelInvitation(id));
export const updateTeamMember = ({ id, ...dto }: { id: string; role_id?: string; status?: string }) => patch(R().teamMember(id), dto);

/** Multipart upload into the company's shared folder (portal.documents.upload). */
export const uploadPortalDocument = async ({ file, title, project_id, onProgress }: { file: File; title?: string; project_id?: string; onProgress?: (pct: number) => void }) => {
    const form = new FormData();
    form.append("file", file);
    if (title) form.append("title", title);
    if (project_id) form.append("project_id", project_id);
    const c = cfg();
    return (await axiosInstance.post<{ id: string; title: string }>(R().documents, form, { ...c, onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0) })).data;
};
export const getPortalDocumentDownload = (id: string) => get<{ path: string; filename: string }>(R().documentDownload(id));
export const openPortalProposal = (id: string) => post<{ path: string; access: string | null; token_prefix: string }>(R().proposalOpen(id));
export const signPortalContract = (id: string) => post<{ path: string }>(R().contractSign(id));
export const getPortalNotificationPreferences = () => get<PortalNotificationPreferences>(R().notificationPreferences);
export const updatePortalNotificationPreferences = (dto: PortalNotificationPreferencesDto) => patch<PortalNotificationPreferences>(R().notificationPreferences, dto);
