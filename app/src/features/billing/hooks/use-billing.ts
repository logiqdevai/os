import { getApiErrorStatus } from "@/lib/api-error";
import { keepPreviousData, useMutation, useQuery, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { patchEntity, removeEntity, useEntityUpdate, useOptimisticMutation } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import { crmKeys } from "@/features/crm/common/hooks/use-crm-invalidate";
import { projectKeys } from "@/features/projects/hooks/query-keys";
import { TIME_KEY } from "@/features/time/settings/hooks/use-time-settings";
import * as s from "../services/billing.services";
import type { ApprovalInbox } from "../interfaces/billing.interfaces";
import { BILLING_KEY } from "./query-keys";
import type { UnknownRecord } from "@/interfaces/api/unknown-record.interface";
import { useRefreshMutation } from "@/lib/query/use-refresh-mutation";

/**
 * 08 Billing query + mutation hooks. No success toasts (the UI shows the result); failures are toasted once by the
 * global MutationCache with the given title.
 *
 * Record writes (invoices, payments, refunds, subscriptions, profiles, links) refresh the billing records, the ledger
 * (which mirrors them) and the other modules that show billed amounts (CRM company / deal, project budgets). Setup
 * writes (products, tax rates, coupons, providers, dunning) refresh the whole billing area.
 */
const KEY = BILLING_KEY;
const LEDGER = ["expenses"] as const;
const RECORDS: QueryKey[] = [
    "dashboard", "report", "invoices", "invoice", "credit-notes", "payments", "payment", "refunds", "subscriptions", "subscription",
    "profiles", "profile", "links", "approvals",
].map((p) => [...KEY, p]);
/** Invoicing billable time marks those entries billed, so Time refreshes too. */
const LINKED: QueryKey[] = [...RECORDS, LEDGER, TIME_KEY, crmKeys.companies, crmKeys.deals, crmKeys.dashboard, ...projectKeys.records];
const ALL: QueryKey[] = [KEY, LEDGER];

function useBillingMutation<TVars, TData = unknown>(fn: (v: TVars) => Promise<TData>, errorTitle = "Something went wrong", errorToast = true, keys: QueryKey[] = LINKED) {
    return useRefreshMutation(fn, { errorTitle, errorToast, keys });
}

/** Drop an invoice / refund from the cached approvals inbox (the approver sees it leave at once). */
function dropFromApprovals(qc: QueryClient, match: (i: ApprovalInbox["items"][number]) => boolean, invoiceId?: string) {
    qc.setQueriesData<ApprovalInbox>({ queryKey: [...KEY, "approvals"] }, (d) =>
        d ? { ...d, items: d.items.filter((i) => !match(i)), invoices_awaiting: invoiceId ? d.invoices_awaiting.filter((i) => i.id !== invoiceId) : d.invoices_awaiting } : d,
    );
}

// --- Queries -------------------------------------------------------------------------------------
export const useFinanceDashboard = (params: UnknownRecord, enabled = true) => useQuery({ queryKey: [...KEY, "dashboard", params], queryFn: () => s.getFinanceDashboard(params), enabled });
export const useFinanceReport = (key: string, params: UnknownRecord) => useQuery({ queryKey: [...KEY, "report", key, params], queryFn: () => s.getFinanceReport(key, params), placeholderData: keepPreviousData });
export const useInvoices = (params: UnknownRecord, enabled = true) => useQuery({ queryKey: [...KEY, "invoices", params], queryFn: () => s.getInvoices(params), placeholderData: keepPreviousData, enabled });
export const useInvoice = (id: string | undefined) => useQuery({ queryKey: [...KEY, "invoice", id], queryFn: () => s.getInvoice(id as string), enabled: !!id });
export const useCreditNotes = (params: UnknownRecord) => useQuery({ queryKey: [...KEY, "credit-notes", params], queryFn: () => s.getCreditNotes(params), placeholderData: keepPreviousData });
export const usePayments = (params: UnknownRecord, enabled = true) => useQuery({ queryKey: [...KEY, "payments", params], queryFn: () => s.getPayments(params), placeholderData: keepPreviousData, enabled });
export const usePayment = (id: string | undefined) => useQuery({ queryKey: [...KEY, "payment", id], queryFn: () => s.getPayment(id as string), enabled: !!id });
export const useRefunds = (params: UnknownRecord, enabled = true) => useQuery({ queryKey: [...KEY, "refunds", params], queryFn: () => s.getRefunds(params), enabled });
export const useSubscriptions = (params: UnknownRecord) => useQuery({ queryKey: [...KEY, "subscriptions", params], queryFn: () => s.getSubscriptions(params), placeholderData: keepPreviousData });
export const useSubscription = (id: string | undefined) => useQuery({ queryKey: [...KEY, "subscription", id], queryFn: () => s.getSubscription(id as string), enabled: !!id });
export const useProducts = (params: UnknownRecord, enabled = true) => useQuery({ queryKey: [...KEY, "products", params], queryFn: () => s.getProducts(params), placeholderData: keepPreviousData, enabled });
export const useTaxRates = (params?: UnknownRecord, enabled = true) => useQuery({ queryKey: [...KEY, "tax-rates", params], queryFn: () => s.getTaxRates(params), enabled, staleTime: STALE.config });
export const useCoupons = (params?: UnknownRecord, enabled = true) => useQuery({ queryKey: [...KEY, "coupons", params], queryFn: () => s.getCoupons(params), enabled, staleTime: STALE.config });
export const useBillingProfiles = (params: UnknownRecord, enabled = true) => useQuery({ queryKey: [...KEY, "profiles", params], queryFn: () => s.getBillingProfiles(params), placeholderData: keepPreviousData, enabled });
export const useBillingProfile = (id: string | undefined) => useQuery({ queryKey: [...KEY, "profile", id], queryFn: () => s.getBillingProfile(id as string), enabled: !!id });
/** The billing profile of a CRM company, or null when it has none (404 is an answer, not an error). */
export const useCompanyBillingProfile = (companyId: string | undefined, enabled = true) =>
    useQuery({
        queryKey: [...KEY, "profile", "company", companyId],
        queryFn: () => s.getBillingProfile(companyId as string).catch((e) => { if (getApiErrorStatus(e) === 404) return null; throw e; }),
        enabled: !!companyId && enabled,
    });
/** The customer's proposals a new invoice can be prefilled from. */
export const useInvoiceProposalSources = (billingProfileId: string | undefined, enabled = true) =>
    useQuery({ queryKey: [...KEY, "proposal-sources", billingProfileId], queryFn: () => s.getInvoiceProposalSources(billingProfileId as string), enabled: !!billingProfileId && enabled });
/** Values for a new billing profile from the CRM company. */
export const useBillingProfileSuggestion = (companyId: string | undefined, enabled = true) =>
    useQuery({ queryKey: [...KEY, "profile-suggestion", companyId], queryFn: () => s.suggestBillingProfile(companyId as string), enabled: !!companyId && enabled, staleTime: 0 });
export const useProviders = (enabled = true) => useQuery({ queryKey: [...KEY, "providers"], queryFn: s.getProviders, enabled });
export const useProvider = (id: string | undefined) => useQuery({ queryKey: [...KEY, "provider", id], queryFn: () => s.getProvider(id as string), enabled: !!id });
export const usePaymentLinks = (params: UnknownRecord) => useQuery({ queryKey: [...KEY, "links", params], queryFn: () => s.getPaymentLinks(params), placeholderData: keepPreviousData });
export const useBillingApprovals = (enabled = true) => useQuery({ queryKey: [...KEY, "approvals"], queryFn: s.getApprovals, enabled });
export const useDunningPolicies = (enabled = true) => useQuery({ queryKey: [...KEY, "dunning"], queryFn: s.getDunningPolicies, enabled });
export const useCompanyLookup = (search: string, enabled = true) => useQuery({ queryKey: [...KEY, "company-lookup", search], queryFn: () => s.lookupCompanies(search), enabled, placeholderData: keepPreviousData, staleTime: STALE.options });
export const useProjectLookup = (search: string, enabled = true, companyId?: string | null) => useQuery({ queryKey: [...KEY, "project-lookup", search, companyId ?? null], queryFn: () => s.lookupProjects(search, companyId), enabled, placeholderData: keepPreviousData, retry: false, staleTime: STALE.options });

// --- Mutations ------------------------------------------------------------------------------------
export const useCreateInvoice = () => useBillingMutation(s.createInvoice, "Could not create the invoice");
/** Bill approved time entries (18 §7); refreshes Time (LINKED) so they leave "Ready to invoice". */
export const useCreateInvoiceFromTime = () => useBillingMutation(s.createInvoiceFromTime, "Could not invoice the time");
export const useAddTimeToInvoice = () => useBillingMutation(s.addTimeToInvoice, "Could not add the time to the draft");
/** Used by the autosaving draft editor: failures show in its <SaveStatus />, not as a toast. */
export const useUpdateInvoice = () => useBillingMutation(s.updateInvoice, "Could not save the invoice", false);
export const useDeleteInvoice = () =>
    useOptimisticMutation({ roots: LINKED, meta: { errorTitle: "Could not move the draft to the trash" }, mutationFn: s.deleteInvoice, apply: (qc, id: string) => removeEntity(qc, KEY, id) });
/** The browser download is the feedback. */
export const useDownloadInvoicePdf = () => useMutation({ mutationFn: s.downloadInvoicePdf, meta: { errorTitle: "Could not create the PDF" } });
/** Lifecycle actions. Approving removes the invoice from the approvals inbox at once. */
export const useInvoiceAction = () =>
    useOptimisticMutation({
        roots: [[...KEY, "approvals"]],
        alsoInvalidate: LINKED,
        meta: { errorTitle: "Could not update the invoice" },
        mutationFn: s.invoiceAction,
        apply: (qc, v) => { if (v.action === "approve") dropFromApprovals(qc, (i) => i.invoice?.id === v.id || i.entity_id === v.id, v.id); },
    });
export const useInvoiceCheckout = () => useBillingMutation(s.invoiceCheckout, "Could not create the payment link");
export const useCreateCreditNote = () => useBillingMutation(s.createCreditNote, "Could not create the credit note");
export const useCreditNoteAction = () => useBillingMutation(s.creditNoteAction, "Could not update the credit note");
export const useRecordPayment = () => useBillingMutation(s.recordPayment, "Could not record the payment");
export const useRefundPayment = () => useBillingMutation(s.refundPayment, "Could not refund");
/** Approve / reject a refund: it leaves the approvals inbox at once. */
export const useRefundDecision = () =>
    useOptimisticMutation({
        roots: [[...KEY, "approvals"]],
        alsoInvalidate: LINKED,
        meta: { errorTitle: "Could not update the refund" },
        mutationFn: s.refundDecision,
        apply: (qc, v) => dropFromApprovals(qc, (i) => i.entity_id === v.id || i.refund?.id === v.id),
    });
export const useCreateSubscription = () => useBillingMutation(s.createSubscription, "Could not create the subscription");
export const useSubscriptionAction = () => useBillingMutation(s.subscriptionAction, "Could not update the subscription");
export const useCreateProduct = () => useBillingMutation(s.createProduct, "Could not create the product", true, ALL);
export const useUpdateProduct = () => useEntityUpdate({ root: KEY, mutationFn: s.updateProduct, alsoInvalidate: [LEDGER], meta: { errorTitle: "Could not save the product" } });
export const useArchiveProduct = () => useOptimisticMutation({ roots: [[...KEY, "products"]], alsoInvalidate: ALL, meta: { errorTitle: "Could not archive" }, mutationFn: s.archiveProduct, apply: (qc, id: string) => removeEntity(qc, [...KEY, "products"], id) });
/** Restore: the product leaves the archived list at once and is back in pickers once the lists refresh. */
export const useRestoreProduct = () => useOptimisticMutation({ roots: [[...KEY, "products"]], alsoInvalidate: ALL, meta: { errorTitle: "Could not restore" }, mutationFn: s.restoreProduct, apply: (qc, id: string) => removeEntity(qc, [...KEY, "products"], id) });
export const useAddPrice = () => useBillingMutation(s.addPrice, "Could not add the price", true, ALL);
export const useCreateTaxRate = () => useBillingMutation(s.createTaxRate, "Could not create the tax rate", true, ALL);
/** Optimistic: the rate row (and the active switch) change at once. */
export const useUpdateTaxRate = () => useEntityUpdate({ root: KEY, mutationFn: s.updateTaxRate, alsoInvalidate: [LEDGER], meta: { errorTitle: "Could not save the tax rate" } });
export const useCreateCoupon = () => useBillingMutation(s.createCoupon, "Could not create the coupon", true, ALL);
/** Optimistic activate / deactivate. */
export const useCouponAction = () =>
    useOptimisticMutation({
        roots: [KEY],
        meta: { errorTitle: "Could not update the coupon" },
        mutationFn: s.couponAction,
        apply: (qc, v) => patchEntity(qc, KEY, v.id, { is_active: v.action === "activate" }),
    });
export const useCreateBillingProfile = () => useBillingMutation(s.createBillingProfile, "Could not create the profile");
/** Autosaved edit form: failures show in its <SaveStatus />. */
export const useUpdateBillingProfile = () => useOptimisticMutation<unknown, Parameters<typeof s.updateBillingProfile>[0] & { optimistic?: UnknownRecord }>({
        roots: RECORDS, meta: { errorTitle: "Could not save the profile", errorToast: false },
        mutationFn: ({ optimistic: _o, ...body }) => s.updateBillingProfile(body as Parameters<typeof s.updateBillingProfile>[0]),
        apply: (qc, { id, optimistic, ...body }) => patchEntity(qc, KEY, id, { ...body, ...(optimistic ?? {}) }),
    });
export const useConnectProvider = () => useBillingMutation(s.connectProvider, "Could not connect the provider", false, ALL);
export const useUpdateProvider = () => useEntityUpdate({ root: KEY, mutationFn: s.updateProvider, meta: { errorTitle: "Could not save the connection" } });
/** Verify / disconnect: the card shows the new status and last error (no toast). Disconnect is optimistic. */
export const useProviderAction = () =>
    useOptimisticMutation({
        roots: [[...KEY, "providers"]],
        meta: { errorTitle: "Could not update the connection" },
        mutationFn: s.providerAction,
        apply: (qc, v) => { if (v.action === "disconnect") patchEntity(qc, [...KEY, "providers"], v.id, { status: "DISCONNECTED" }); },
    });
export const useCreatePaymentLink = () => useBillingMutation(s.createPaymentLink, "Could not create the link");
/** Optimistic: the link shows Disabled at once. */
export const useDisablePaymentLink = () =>
    useOptimisticMutation({
        roots: [[...KEY, "links"]],
        meta: { errorTitle: "Could not disable the link" },
        mutationFn: s.disablePaymentLink,
        apply: (qc, id) => patchEntity(qc, [...KEY, "links"], id, { status: "DISABLED" }),
    });
export const useSaveDunningPolicy = () => useBillingMutation(s.saveDunningPolicy, "Could not save the policy", true, [[...KEY, "dunning"]]);
