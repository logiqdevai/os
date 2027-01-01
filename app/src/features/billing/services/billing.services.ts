import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import { downloadFile } from "@/features/files/services/file-download.services";
import type {
    BillingProfileSuggestion, InvoiceProposalSource, ApprovalInbox, BillingProfile, BillingProfileDetail, CompanyLookup, Coupon, CreditNote, FinanceDashboard, FinanceReport, Invoice, InvoiceDetail, InvoiceFromTimeInput, InvoiceInput, AddTimeToInvoiceInput, InvoiceListResponse, PaymentDetail, PaymentLink, PaymentListResponse, Product, ProjectLookup, ProviderConnection, Refund, SubscriptionDetail, SubscriptionListResponse, TaxRate,
} from "../interfaces/billing.interfaces";
import type { Paginated } from "@/interfaces/pagination/pagination.interface";
import type { UnknownRecord } from "@/interfaces/api/unknown-record.interface";
import { apiGet, apiPost, apiPatch, apiPut } from "@/config/api/request";

/** 08 Billing service functions (plain async wrappers over axiosInstance). */

const R = ApiRoutes.billing;
export const getFinanceDashboard = (params: UnknownRecord) => apiGet<FinanceDashboard>(R.dashboard, params);
export const getFinanceReport = (key: string, params: UnknownRecord) => apiGet<FinanceReport>(R.report(key), params);
export const exportFinanceReport = async (key: string, params: UnknownRecord): Promise<string> => (await axiosInstance.get(R.report_export(key), { params, responseType: "text" })).data;

export const getInvoices = (params: UnknownRecord) => apiGet<InvoiceListResponse>(R.invoices.list, params);
export const getInvoiceProposalSources = (billingProfileId: string) => apiGet<InvoiceProposalSource[]>(R.invoices.proposalSources, { billing_profile_id: billingProfileId });
export const getInvoice = (id: string) => apiGet<InvoiceDetail>(R.invoices.detail(id));
export const createInvoice = (dto: InvoiceInput) => apiPost<Invoice>(R.invoices.list, dto);
export const createInvoiceFromTime = (dto: InvoiceFromTimeInput) => apiPost<InvoiceDetail>(R.invoices.fromTime, dto);
export const addTimeToInvoice = ({ id, ...dto }: AddTimeToInvoiceInput) => apiPost<InvoiceDetail>(R.invoices.action(id, "time"), dto);
export const updateInvoice = ({ id, ...dto }: Partial<InvoiceInput> & { id: string }) => apiPatch<Invoice>(R.invoices.detail(id), dto);
export const deleteInvoice = async (id: string) => (await axiosInstance.delete(R.invoices.detail(id))).data;
export const downloadInvoicePdf = (id: string) => downloadFile(R.invoices.action(id, "pdf"), { fallbackName: "invoice.pdf" });
export const invoiceAction = ({ id, action, body }: { id: string; action: string; body?: UnknownRecord }) => apiPost<InvoiceDetail>(R.invoices.action(id, action), body);
export const invoiceCheckout = (id: string) => apiPost<{ url: string; expires_at: string | null; connection: { id: string; display_name: string } }>(R.invoices.action(id, "checkout"));

export const getCreditNotes = (params: UnknownRecord) => apiGet<Paginated<CreditNote>>(R.credit_notes.list, params);
export const createCreditNote = (dto: UnknownRecord) => apiPost<CreditNote>(R.credit_notes.list, dto);
export const creditNoteAction = ({ id, action }: { id: string; action: string }) => apiPost<CreditNote>(R.credit_notes.action(id, action));

export const getPayments = (params: UnknownRecord) => apiGet<PaymentListResponse>(R.payments.list, params);
export const getPayment = (id: string) => apiGet<PaymentDetail>(R.payments.detail(id));
export const recordPayment = (dto: UnknownRecord) => apiPost<PaymentDetail>(R.payments.list, dto);
export const refundPayment = ({ id, ...dto }: { id: string; amount: string; reason: string }) => apiPost<PaymentDetail>(R.payments.refunds(id), dto);
export const getRefunds = (params: UnknownRecord) => apiGet<(Refund & { payment: { id: string; currency: string; amount: string; billing_profile?: { legal_name: string } | null } })[]>(R.refunds.list, params);
export const refundDecision = ({ id, action, reason }: { id: string; action: "approve" | "reject"; reason?: string }) => apiPost<PaymentDetail>(R.refunds.action(id, action), reason ? { reason } : {});

export const getSubscriptions = (params: UnknownRecord) => apiGet<SubscriptionListResponse>(R.subscriptions.list, params);
export const getSubscription = (id: string) => apiGet<SubscriptionDetail>(R.subscriptions.detail(id));
export const createSubscription = (dto: UnknownRecord) => apiPost<SubscriptionDetail>(R.subscriptions.list, dto);
export const subscriptionAction = ({ id, action, body }: { id: string; action: string; body?: UnknownRecord }) => apiPost<SubscriptionDetail>(R.subscriptions.action(id, action), body);

export const getProducts = (params: UnknownRecord) => apiGet<Paginated<Product>>(R.products.list, params);
export const createProduct = (dto: UnknownRecord) => apiPost<Product>(R.products.list, dto);
export const updateProduct = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPatch<Product>(R.products.detail(id), dto);
export const archiveProduct = (id: string) => apiPost<Product>(R.products.archive(id));
export const restoreProduct = (id: string) => apiPost<Product>(R.products.restore(id));
export const addPrice = ({ productId, ...dto }: UnknownRecord & { productId: string }) => apiPost(R.products.prices(productId), dto);
export const updatePrice = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPatch(R.prices.detail(id), dto);

export const getTaxRates = (params?: UnknownRecord) => apiGet<TaxRate[]>(R.tax_rates.list, params);
export const createTaxRate = (dto: UnknownRecord) => apiPost<TaxRate>(R.tax_rates.list, dto);
export const updateTaxRate = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPatch<TaxRate>(R.tax_rates.detail(id), dto);

export const getCoupons = (params?: UnknownRecord) => apiGet<Coupon[]>(R.coupons.list, params);
export const createCoupon = (dto: UnknownRecord) => apiPost<Coupon>(R.coupons.list, dto);
export const couponAction = ({ id, action }: { id: string; action: "activate" | "deactivate" }) => apiPost<Coupon>(R.coupons.action(id, action));

export const getBillingProfiles = (params: UnknownRecord) => apiGet<Paginated<BillingProfile>>(R.billing_profiles.list, params);
export const getBillingProfile = (id: string) => apiGet<BillingProfileDetail>(R.billing_profiles.detail(id));
export const createBillingProfile = (dto: UnknownRecord) => apiPost<BillingProfile>(R.billing_profiles.list, dto);
export const suggestBillingProfile = (companyId: string) => apiGet<BillingProfileSuggestion>(R.billing_profiles.suggest, { company_id: companyId });
export const updateBillingProfile = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPatch<BillingProfile>(R.billing_profiles.detail(id), dto);

export const getProviders = () => apiGet<ProviderConnection[]>(R.providers.list);
export const getProvider = (id: string) => apiGet<ProviderConnection>(R.providers.detail(id));
export const connectProvider = (dto: UnknownRecord) => apiPost<ProviderConnection>(R.providers.list, dto);
export const updateProvider = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPatch<ProviderConnection>(R.providers.detail(id), dto);
export const providerAction = ({ id, action }: { id: string; action: "verify" | "disconnect" }) => apiPost<ProviderConnection>(R.providers.action(id, action));

export const getPaymentLinks = (params: UnknownRecord) => apiGet<Paginated<PaymentLink>>(R.payment_links.list, params);
export const createPaymentLink = (dto: UnknownRecord) => apiPost<PaymentLink>(R.payment_links.list, dto);
export const disablePaymentLink = (id: string) => apiPost<PaymentLink>(R.payment_links.disable(id));

export const getApprovals = () => apiGet<ApprovalInbox>(R.approvals);
export const getDunningPolicies = () => apiGet<{ id: string; name: string; is_default: boolean; steps: { offset_days: number; action: string }[]; _count: { billing_profiles: number } }[]>(R.dunning.list);
export const saveDunningPolicy = ({ id, ...dto }: UnknownRecord & { id?: string }) => (id ? apiPut(R.dunning.detail(id), dto) : apiPost(R.dunning.list, dto));

export const lookupCompanies = (search: string) => apiGet<CompanyLookup[]>(R.company_lookup, { search, limit: 20 });
/** Projects by name, optionally only those of one customer (CRM company). */
export const lookupProjects = async (search: string, companyId?: string | null): Promise<ProjectLookup[]> => {
    const res = await apiGet<{ data: ProjectLookup[] } | ProjectLookup[]>(R.projects, { search, include_closed: true, limit: 20, ...(companyId && { company_id: companyId }) });
    return Array.isArray(res) ? res : res.data;
};
