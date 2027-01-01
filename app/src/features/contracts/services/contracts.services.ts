import { ApiRoutes } from "@/config/api/routes";
import { downloadFile } from "@/features/files/services/file-download.services";
import type {
    ApprovalPreview, ApprovalRule, Certificate, ContractAiExtractResult, ContractAiFinding, ContractAiReviewResult, ContractAnalytics, ObligationSuggestion, ContractClause, ContractComment, ContractDashboard, ContractDetail, ContractListItem, ContractTemplate, ContractType, ContractVersionDetail, CreateContractDto, CreateObligationDto, CreateSignatureResult, HistoryItem, LookupItem, MyApproval, Obligation, PartyInput, PublicSigningState, RenewalItem, SectionInput, SignatureRequest, SigningLink, TemplateSectionDef, UpdateContractDto, UpdateObligationDto, VersionCompare,
} from "../interfaces/contracts.interfaces";
import type { Paginated } from "@/interfaces/pagination/pagination.interface";
import { apiGet, apiPost, apiPatch, apiPut, apiDelete } from "@/config/api/request";

const R = ApiRoutes.contracts;
// Contracts
export const getContracts = (params: Record<string, unknown>) => apiGet<Paginated<ContractListItem>>(R.contracts.list, params);
export const getContract = (id: string) => apiGet<ContractDetail>(R.contracts.detail(id));
export const getContractDashboard = () => apiGet<ContractDashboard>(R.contracts.dashboard);
export const getContractAnalytics = (params: Record<string, unknown>) => apiGet<ContractAnalytics>(R.contracts.analytics, params);
// AI review & extraction (organization OpenAI key; humans decide)
export const getContractAiStatus = () => apiGet<{ configured: boolean }>(R.ai_status);
export const runContractAiReview = ({ id, versionId }: { id: string; versionId: string }) => apiPost<ContractAiReviewResult>(R.contracts.ai_review(id, versionId));
export const getContractAiFindings = (id: string, versionId: string) => apiGet<ContractAiFinding[]>(R.contracts.ai_findings(id, versionId));
export const decideContractAiFinding = ({ id, findingId, ...dto }: { id: string; findingId: string; status: "ACCEPTED" | "DISMISSED"; resolution_note?: string }) => apiPatch<ContractAiFinding>(R.contracts.ai_finding(id, findingId), dto);
export const extractContractObligations = ({ id, versionId }: { id: string; versionId: string }) => apiPost<ContractAiExtractResult>(R.contracts.ai_extract(id, versionId));
export const getObligationSuggestions = (id: string) => apiGet<ObligationSuggestion[]>(R.contracts.ai_suggestions(id));
export const reviewObligationSuggestion = ({ id, obligationId, ...dto }: { id: string; obligationId: string; decision: "CONFIRM" | "REJECT"; title?: string; due_date?: string | null }) =>
    apiPost<ObligationSuggestion>(R.contracts.ai_suggestion_review(id, obligationId), dto);
export const getRenewals = (params: Record<string, unknown>) => apiGet<Paginated<RenewalItem>>(R.contracts.renewals, params);
export const getContractHistory = (id: string) => apiGet<{ data: HistoryItem[] }>(R.contracts.history(id));
export const lookup = (kind: "members" | "companies" | "contacts" | "projects", params: { search?: string; company_id?: string }) => apiGet<{ data: LookupItem[] }>(R.contracts.lookup(kind), params);
export const createContract = (dto: CreateContractDto) => apiPost<ContractDetail>(R.contracts.list, dto);
export const updateContract = ({ id, ...dto }: UpdateContractDto & { id: string }) => apiPatch<ContractDetail>(R.contracts.detail(id), dto);
export const setParties = ({ id, parties }: { id: string; parties: PartyInput[] }) => apiPut<ContractDetail>(R.contracts.parties(id), { parties });
export const linkProject = ({ id, project_id }: { id: string; project_id: string }) => apiPost(R.contracts.projects(id), { project_id });
export const unlinkProject = ({ id, project_id }: { id: string; project_id: string }) => apiDelete(R.contracts.project(id, project_id));
export const archiveContract = (id: string) => apiPost(R.contracts.archive(id));
export const restoreContract = (id: string) => apiPost(R.contracts.restore(id));
export const deleteContract = (id: string) => apiDelete(R.contracts.detail(id));
export const renewalDecision = ({ id, ...dto }: { id: string; decision: "RENEW" | "DO_NOT_RENEW"; reason?: string }) => apiPost(R.contracts.renewal_decision(id), dto);
export const renewContract = ({ id, ...dto }: { id: string; term_months?: number; effective_date?: string; value_change_type?: "none" | "percent" | "amount"; value_change?: number; title?: string }) => apiPost<ContractDetail>(R.contracts.renew(id), dto);
export const amendContract = ({ id, ...dto }: { id: string; kind: "AMENDMENT" | "CHANGE_ORDER" | "SOW"; title?: string; reason?: string; effective_date?: string; value_delta?: number; changes?: { section_key: string; action: "replace" | "add" | "remove"; title?: string; text?: string }[] }) => apiPost<ContractDetail>(R.contracts.amend(id), dto);
export const terminateContract = ({ id, ...dto }: { id: string; type: string; reason?: string; effective_date: string; notice_date?: string; notes?: string; close_obligations?: "waive" | "cancel" | "keep" }) => apiPost<ContractDetail>(R.contracts.terminate(id), dto);

// Versions, review, approval, comments
export const getVersion = (id: string, vid: string) => apiGet<ContractVersionDetail>(R.contracts.version(id, vid));
export const createVersion = ({ id, ...dto }: { id: string; from_version_id?: string; change_summary?: string }) => apiPost<ContractVersionDetail>(R.contracts.versions(id), dto);
export const saveSections = ({ id, vid, sections }: { id: string; vid: string; sections: SectionInput[] }) => apiPut<ContractVersionDetail>(R.contracts.sections(id, vid), { sections });
export const compareVersions = (id: string, from: string, to: string) => apiGet<VersionCompare>(R.contracts.compare(id), { from, to });
export const requestReview = ({ id, vid, ...dto }: { id: string; vid: string; reviewer_membership_ids?: string[]; due_at?: string; comment?: string }) => apiPost<ContractVersionDetail>(R.contracts.reviews(id, vid), dto);
export const decideReview = ({ id, reviewId, ...dto }: { id: string; reviewId: string; decision: "APPROVED" | "REJECTED" | "CHANGES_REQUESTED"; comment?: string }) => apiPost<ContractVersionDetail>(R.contracts.review_decision(id, reviewId), dto);
export const getApprovalPreview = (id: string, vid: string) => apiGet<ApprovalPreview>(R.contracts.approval_preview(id, vid));
export const submitForApproval = ({ id, vid, ...dto }: { id: string; vid: string; comment?: string; steps?: { step: number; step_name?: string; approver_membership_id: string }[] }) => apiPost<ContractVersionDetail>(R.contracts.submit_for_approval(id, vid), dto);
export const decideApproval = ({ id, approvalId, ...dto }: { id: string; approvalId: string; decision: "APPROVED" | "REJECTED"; comment?: string }) => apiPost<ContractVersionDetail>(R.contracts.approval_decision(id, approvalId), dto);
export const getMyApprovals = () => apiGet<{ data: MyApproval[] }>(R.my_approvals);
export const getComments = (id: string, params: Record<string, unknown>) => apiGet<{ data: ContractComment[]; current_version_id: string | null }>(R.contracts.comments(id), params);
export const createComment = ({ id, ...dto }: { id: string; body: string; version_id?: string; section_id?: string; is_internal?: boolean; is_blocking?: boolean; parent_comment_id?: string }) => apiPost<ContractComment>(R.contracts.comments(id), dto);
export const resolveComment = ({ id, commentId, resolved }: { id: string; commentId: string; resolved: boolean }) => apiPatch<ContractComment>(R.contracts.comment(id, commentId), { resolved });

// Signatures
export const sendForSignature = ({ id, vid, ...dto }: { id: string; vid: string; signing_order?: "SEQUENTIAL" | "PARALLEL"; message?: string; expires_in_days?: number; signers?: { signatory_id?: string; name: string; email: string; title?: string; order?: number }[] }) =>
    apiPost<CreateSignatureResult>(R.contracts.signature_requests(id, vid), dto);
export const getSignatureRequests = (params: Record<string, unknown>) => apiGet<Paginated<SignatureRequest>>(R.signature_requests.list, params);
export const getSignatureRequest = (id: string) => apiGet<SignatureRequest>(R.signature_requests.detail(id));
export const getCertificate = (id: string) => apiGet<Certificate>(R.signature_requests.certificate(id));
export const downloadCertificatePdf = (id: string) => downloadFile(R.signature_requests.certificate_pdf(id), { fallbackName: "certificate.pdf" });
export const downloadContractVersionPdf = ({ id, versionId }: { id: string; versionId: string }) => downloadFile(R.contracts.version_pdf(id, versionId), { fallbackName: "contract.pdf" });
export const resendSignature = ({ id, ...body }: { id: string; signer_ids?: string[]; message?: string }) => apiPost<{ links: SigningLink[]; email_sent: boolean; mail_configured: boolean }>(R.signature_requests.resend(id), body);
export const reissueLink = ({ id, signerId }: { id: string; signerId: string }) => apiPost<SigningLink & { emailed: boolean; mail_configured: boolean }>(R.signature_requests.link(id, signerId));
export const cancelSignature = ({ id, reason }: { id: string; reason?: string }) => apiPost<SignatureRequest>(R.signature_requests.cancel(id), { reason });

// Obligations
export const getObligations = (params: Record<string, unknown>) => apiGet<Paginated<Obligation>>(R.obligations.list, params);
export const createObligation = (dto: CreateObligationDto) => apiPost<Obligation>(R.obligations.list, dto);
export const updateObligation = ({ id, ...dto }: UpdateObligationDto & { id: string }) => apiPatch<Obligation>(R.obligations.detail(id), dto);
export const fulfilObligation = (id: string) => apiPost<Obligation>(R.obligations.fulfil(id));
export const waiveObligation = (id: string) => apiPost<Obligation>(R.obligations.waive(id));
export const deleteObligation = (id: string) => apiDelete(R.obligations.detail(id));

// Library
export const getContractTypes = (params: Record<string, unknown>) => apiGet<Paginated<ContractType>>(R.types.list, params);
export const createContractType = (dto: { name: string; description?: string; default_renewal_type?: string; default_notice_days?: number; default_template_id?: string }) => apiPost<ContractType>(R.types.list, dto);
export const updateContractType = ({ id, ...dto }: { id: string; name?: string; description?: string; default_renewal_type?: string; default_notice_days?: number; default_template_id?: string }) => apiPatch<ContractType>(R.types.detail(id), dto);
export const archiveContractType = (id: string) => apiPost(R.types.archive(id));
export const restoreContractType = (id: string) => apiPost(R.types.restore(id));
export const getContractTemplates = (params: Record<string, unknown>) => apiGet<Paginated<ContractTemplate>>(R.templates.list, params);
export const getContractTemplate = (id: string) => apiGet<ContractTemplate>(R.templates.detail(id));
export const createContractTemplate = (dto: { name: string; description?: string; type_id?: string; sections: TemplateSectionDef[]; publish?: boolean }) => apiPost<ContractTemplate>(R.templates.list, dto);
export const addTemplateVersion = ({ id, ...dto }: { id: string; change_summary?: string; sections: TemplateSectionDef[] }) => apiPost(R.templates.versions(id), dto);
export const publishTemplateVersion = ({ id, vid }: { id: string; vid: string }) => apiPost<ContractTemplate>(R.templates.publish(id, vid));
export const deprecateTemplate = (id: string) => apiPost<ContractTemplate>(R.templates.deprecate(id));
export const getContractClauses = (params: Record<string, unknown>) => apiGet<Paginated<ContractClause>>(R.clauses.list, params);
export const getContractClause = (id: string) => apiGet<ContractClause>(R.clauses.detail(id));
export const createContractClause = (dto: { key: string; name: string; category: string; description?: string; text: string }) => apiPost<ContractClause>(R.clauses.list, dto);
export const updateContractClause = ({ id, ...dto }: { id: string; name?: string; category?: string; description?: string; status?: string }) => apiPatch<ContractClause>(R.clauses.detail(id), dto);
export const addClauseVersion = ({ id, ...dto }: { id: string; text: string; change_summary?: string }) => apiPost<ContractClause>(R.clauses.versions(id), dto);
export const getApprovalRules = () => apiGet<ApprovalRule[]>(R.approval_rules.list);
export const createApprovalRule = (dto: Omit<ApprovalRule, "id">) => apiPost<ApprovalRule>(R.approval_rules.list, dto);
export const updateApprovalRule = ({ id, ...dto }: Partial<ApprovalRule> & { id: string }) => apiPatch<ApprovalRule>(R.approval_rules.detail(id), dto);
export const deleteApprovalRule = (id: string) => apiDelete(R.approval_rules.detail(id));

// Public signing (no auth header needed; axios adds it only when signed in)
export const getSigningState = (token: string) => apiGet<PublicSigningState>(R.public_sign.state(token));
export const sendSigningCode = ({ token, channel }: { token: string; channel: "EMAIL" | "SMS" }) =>
    apiPost<{ sent: boolean; channel: "EMAIL" | "SMS"; fallback: string | null; recipient: string; expires_in_seconds: number; dev_code?: string }>(R.public_sign.send_code(token), { channel });
export const verifySigningCode = ({ token, code }: { token: string; code: string }) => apiPost<{ verified: boolean }>(R.public_sign.verify(token), { code });
export const signDocument = ({ token, ...dto }: { token: string; signature_type: "TYPED" | "DRAWN"; typed_name?: string; signature_data_url?: string; consent_accepted: boolean; consent_text_id: string }) => apiPost<PublicSigningState>(R.public_sign.sign(token), dto);
export const declineSigning = ({ token, reason }: { token: string; reason: string }) => apiPost<PublicSigningState>(R.public_sign.decline(token), { reason });
export const getPublicCertificate = (token: string) => apiGet<Certificate>(R.public_sign.certificate(token));
export const downloadPublicSignedPdf = (token: string) => downloadFile(R.public_sign.signed_pdf(token), { fallbackName: "signed-contract.pdf" });
export const downloadPublicCertificatePdf = (token: string) => downloadFile(R.public_sign.certificate_pdf(token), { fallbackName: "certificate.pdf" });
