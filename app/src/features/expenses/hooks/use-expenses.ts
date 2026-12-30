import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { patchEntity, removeEntity, useEntityRemove, useEntityUpdate, useOptimisticMutation } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import * as s from "../services/expenses.services";
import type { FinancialPeriodStatus, LedgerApprovals, LedgerCategory, LedgerSettings, RecurringExpenseStatus } from "../interfaces/expenses.interfaces";

/**
 * 09 Income & expense hooks. Mutations refresh the whole ledger cache when they settle. No success toasts (the UI shows
 * the result); failures are toasted once by the global MutationCache with the given title.
 */
const KEY = ["expenses"] as const;
/**
 * Ledger configuration (settings, categories, payment methods): a separate root, so record / claim writes under KEY do
 * not refetch it; configuration writes refresh both roots (records show category and method names).
 */
const CONFIG = ["expenses-config"] as const;
type P = Record<string, unknown>;

function useLedgerMutation<TVars, TData = unknown>(fn: (v: TVars) => Promise<TData>, errorTitle = "Something went wrong", errorToast = true) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: fn,
        meta: { errorTitle, errorToast },
        onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
    });
}
function useLedgerConfigMutation<TVars, TData = unknown>(fn: (v: TVars) => Promise<TData>, errorTitle: string) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: fn,
        meta: { errorTitle },
        onSettled: () => {
            qc.invalidateQueries({ queryKey: CONFIG });
            qc.invalidateQueries({ queryKey: KEY });
        },
    });
}

export const useLedgerDashboard = (params: P) => useQuery({ queryKey: [...KEY, "dashboard", params], queryFn: () => s.getLedgerDashboard(params), placeholderData: keepPreviousData });
export const useRecords = (params: P) => useQuery({ queryKey: [...KEY, "records", params], queryFn: () => s.getRecords(params), placeholderData: keepPreviousData });
export const useRecord = (id: string | undefined) => useQuery({ queryKey: [...KEY, "record", id], queryFn: () => s.getRecord(id as string), enabled: !!id });
export const useLedgerApprovals = (enabled = true) => useQuery({ queryKey: [...KEY, "approvals"], queryFn: s.getLedgerApprovals, enabled });
export const useLedgerSettings = (enabled = true) => useQuery({ queryKey: [...CONFIG, "settings"], queryFn: s.getLedgerSettings, enabled, staleTime: STALE.config });
export const useCategories = (params?: P, enabled = true) => useQuery({ queryKey: [...CONFIG, "categories", params], queryFn: () => s.getCategories(params), enabled, staleTime: STALE.config });
export const usePaymentMethods = (enabled = true, includeArchived = false) =>
    useQuery({ queryKey: [...CONFIG, "payment-methods", ...(includeArchived ? ["with-archived"] : [])], queryFn: () => s.getPaymentMethods(includeArchived), enabled, staleTime: STALE.config });
export const useSuppliers = (params: P) => useQuery({ queryKey: [...KEY, "suppliers", params], queryFn: () => s.getSuppliers(params), placeholderData: keepPreviousData });
export const useSupplier = (id: string | undefined) => useQuery({ queryKey: [...KEY, "supplier", id], queryFn: () => s.getSupplier(id as string), enabled: !!id });
export const useRecurring = (params: P) => useQuery({ queryKey: [...KEY, "recurring", params], queryFn: () => s.getRecurring(params), placeholderData: keepPreviousData });
export const useRecurringOne = (id: string | undefined) => useQuery({ queryKey: [...KEY, "recurring-one", id], queryFn: () => s.getRecurringOne(id as string), enabled: !!id });
export const useUpcoming = (days = 30, enabled = true) => useQuery({ queryKey: [...KEY, "upcoming", days], queryFn: () => s.getUpcoming(days), enabled });
export const useClaims = (params: P) => useQuery({ queryKey: [...KEY, "claims", params], queryFn: () => s.getClaims(params), placeholderData: keepPreviousData });
export const useClaim = (id: string | undefined) => useQuery({ queryKey: [...KEY, "claim", id], queryFn: () => s.getClaim(id as string), enabled: !!id });
export const useBudgets = (params: P) => useQuery({ queryKey: [...KEY, "budgets", params], queryFn: () => s.getBudgets(params) });
export const useBudget = (id: string | undefined) => useQuery({ queryKey: [...KEY, "budget", id], queryFn: () => s.getBudget(id as string), enabled: !!id });
export const usePeriods = (params: P) => useQuery({ queryKey: [...KEY, "periods", params], queryFn: () => s.getPeriods(params) });
export const useProfitLoss = (params: P) => useQuery({ queryKey: [...KEY, "pnl", params], queryFn: () => s.getProfitLoss(params), placeholderData: keepPreviousData });
export const useVatReport = (params: P) => useQuery({ queryKey: [...KEY, "vat", params], queryFn: () => s.getVatReport(params), placeholderData: keepPreviousData });
export const useProfitability = (params: P) => useQuery({ queryKey: [...KEY, "profitability", params], queryFn: () => s.getProfitability(params), placeholderData: keepPreviousData });
/** Polls while files are being read (UPLOADED / PROCESSING). */
const reading = (s: string) => s === "UPLOADED" || s === "PROCESSING";
export const useImports = (params: P, enabled = true) =>
    useQuery({ queryKey: [...KEY, "imports", params], queryFn: () => s.getImports(params), enabled, placeholderData: keepPreviousData, refetchInterval: (q) => (q.state.data?.data.some((i) => reading(i.status)) ? 3000 : false) });
export const useImport = (id: string | undefined) =>
    useQuery({ queryKey: [...KEY, "import", id], queryFn: () => s.getImport(id as string), enabled: !!id, refetchInterval: (q) => (q.state.data && reading(q.state.data.status) ? 2500 : false) });
export const useInsights = (params: P, enabled = true) => useQuery({ queryKey: [...KEY, "insights", params], queryFn: () => s.getInsights(params), enabled });

export const useCreateRecord = () => useLedgerMutation(s.createRecord, "Could not save the record");
/** Explicit save of a posted record (an audited amendment). */
export const useUpdateRecord = () => useLedgerMutation(s.updateRecord, "Could not update the record");
/**
 * Autosave of a draft record: failures show in the editor's <SaveStatus />, not as a toast. The saved record is written
 * into the open record's cache (no refetch of the record being edited on every autosave); other ledger views refresh.
 */
export const useAutosaveRecord = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: s.updateRecord,
        meta: { errorTitle: "Could not save the draft", errorToast: false },
        onSuccess: (saved, { id }) => patchEntity(qc, [...KEY, "record", id], id, saved as object),
        onSettled: (_d, error, { id }) =>
            qc.invalidateQueries({ queryKey: KEY, predicate: (q) => !!error || !(q.queryKey[1] === "record" && q.queryKey[2] === id) }),
    });
};
export const useDeleteRecord = () => useEntityRemove({ root: KEY, mutationFn: s.deleteRecord, meta: { errorTitle: "Could not move the record to the trash" } });
/** Post / approve / reject / void. Approving or rejecting removes the record from the approvals inbox at once. */
export const useRecordAction = () =>
    useOptimisticMutation({
        roots: [[...KEY, "approvals"]],
        alsoInvalidate: [KEY],
        meta: { errorTitle: "Could not update the record" },
        mutationFn: s.recordAction,
        apply: (qc, v) => {
            if (v.action === "approve" || v.action === "reject")
                qc.setQueriesData<LedgerApprovals>({ queryKey: [...KEY, "approvals"] }, (d) => (d ? { ...d, records: d.records.filter((r) => r.id !== v.id) } : d));
        },
    });
export const useAddSettlement = () => useLedgerMutation(s.addSettlement, "Could not record the payment");
export const useUploadRecordAttachment = () => useLedgerMutation(s.uploadRecordAttachment, "Could not upload the file");
export const useRemoveRecordAttachment = () => useLedgerMutation(s.removeRecordAttachment, "Could not remove the file");
/** Optimistic: switches and selects show the new value at once. */
export const useUpdateLedgerSettings = () =>
    useOptimisticMutation({
        roots: [[...CONFIG, "settings"]],
        alsoInvalidate: [KEY],
        meta: { errorTitle: "Could not save settings" },
        mutationFn: s.updateLedgerSettings,
        apply: (qc, dto) => qc.setQueriesData<LedgerSettings>({ queryKey: [...CONFIG, "settings"] }, (d) => (d ? ({ ...d, ...dto } as LedgerSettings) : d)),
    });
export const useUploadImport = () => useLedgerMutation(s.uploadImport, "Could not upload the file");
export const useUpdateImport = () => useLedgerMutation(s.updateImport, "Could not save the changes");
export const useApproveImport = () => useLedgerMutation(s.approveImport, "Could not create the record", false);
export const useImportAction = () => useLedgerMutation(s.importAction, "Could not update the import");
export const useDeleteImport = () => useEntityRemove({ root: [...KEY, "imports"], mutationFn: s.deleteImport, alsoInvalidate: [KEY], meta: { errorTitle: "Could not discard the import" } });
export const useCreateCategory = () => useLedgerConfigMutation(s.createCategory, "Could not create the category");
export const useUpdateCategory = () => useEntityUpdate({ root: CONFIG, alsoInvalidate: [KEY], mutationFn: s.updateCategory, meta: { errorTitle: "Could not save the category" } });
/** Archive removes the category (and its subcategories) from the tree at once; restore drops its archived state at once. */
export const useCategoryAction = () =>
    useOptimisticMutation({
        roots: [[...CONFIG, "categories"]],
        alsoInvalidate: [KEY],
        meta: { errorTitle: "Could not update the category" },
        mutationFn: s.categoryAction,
        apply: (qc, v) => {
            if (v.action === "restore") return patchEntity(qc, [...CONFIG, "categories"], v.id, { archived_at: null });
            qc.setQueriesData<LedgerCategory[]>({ queryKey: [...CONFIG, "categories"] }, (d) => d?.filter((c) => c.id !== v.id && c.parent_category_id !== v.id));
        },
    });
export const useCreatePaymentMethod = () => useLedgerConfigMutation(s.createPaymentMethod, "Could not create the payment method");
export const useArchivePaymentMethod = () => useEntityRemove({ root: [...CONFIG, "payment-methods"], mutationFn: s.archivePaymentMethod, alsoInvalidate: [KEY], meta: { errorTitle: "Could not archive" } });
/** Restore: the method drops its archived state at once and is offered again in pickers once lists refresh. */
export const useRestorePaymentMethod = () =>
    useOptimisticMutation({ roots: [[...CONFIG, "payment-methods"]], alsoInvalidate: [KEY], meta: { errorTitle: "Could not restore" }, mutationFn: s.restorePaymentMethod, apply: (qc, id: string) => patchEntity(qc, [...CONFIG, "payment-methods"], id, { archived_at: null }) });
/** Supplier ledger defaults autosave: failures show in the section's <SaveStatus />. */
export const useSaveSupplierProfile = () => useLedgerMutation(s.saveSupplierProfile, "Could not save", false);
export const useCreateRecurring = () => useLedgerMutation(s.createRecurring, "Could not create");
export const useUpdateRecurring = () => useEntityUpdate({ root: KEY, mutationFn: s.updateRecurring, meta: { errorTitle: "Could not save" } });
const RECURRING_STATUS: Partial<Record<string, RecurringExpenseStatus>> = { pause: "PAUSED", resume: "ACTIVE", end: "ENDED" };
/** Pause / resume / end show the new status at once; "generate now" refreshes when done. */
export const useRecurringAction = () =>
    useOptimisticMutation({
        roots: [KEY],
        meta: { errorTitle: "Could not update" },
        mutationFn: s.recurringAction,
        apply: (qc, v) => {
            const status = RECURRING_STATUS[v.action];
            if (status) patchEntity(qc, [...KEY, "recurring"], v.id, { status });
        },
    });
export const useCreateClaim = () => useLedgerMutation(s.createClaim, "Could not save the claim");
export const useUpdateClaim = () => useLedgerMutation(s.updateClaim, "Could not save the claim");
export const useUploadClaimReceipt = () => useLedgerMutation(s.uploadClaimReceipt, "Could not upload the receipt");
export const useRemoveClaimReceipt = () => useLedgerMutation(s.removeClaimReceipt, "Could not remove the receipt");
/** Submit / approve / reject / pay. Approving or rejecting removes the claim from the approvals inbox at once. */
export const useClaimAction = () =>
    useOptimisticMutation({
        roots: [[...KEY, "approvals"]],
        alsoInvalidate: [KEY],
        meta: { errorTitle: "Could not update the claim" },
        mutationFn: s.claimAction,
        apply: (qc, v) => {
            if (v.action === "approve" || v.action === "reject")
                qc.setQueriesData<LedgerApprovals>({ queryKey: [...KEY, "approvals"] }, (d) => (d ? { ...d, claims: d.claims.filter((c) => c.id !== v.id) } : d));
        },
    });
export const useCreateBudget = () => useLedgerMutation(s.createBudget, "Could not create the budget");
export const useUpdateBudget = () => useEntityUpdate({ root: KEY, mutationFn: s.updateBudget, meta: { errorTitle: "Could not save the budget" } });
export const useDeleteBudget = () => useEntityRemove({ root: KEY, mutationFn: s.deleteBudget, meta: { errorTitle: "Could not delete the budget" } });
export const useGeneratePeriods = () => useLedgerMutation(s.generatePeriods, "Could not create periods");
const PERIOD_STATUS: Record<string, FinancialPeriodStatus> = { close: "CLOSED", reopen: "OPEN", lock: "LOCKED" };
/** Close / reopen / lock show the new status at once. */
export const usePeriodAction = () =>
    useOptimisticMutation({
        roots: [[...KEY, "periods"]],
        alsoInvalidate: [KEY],
        meta: { errorTitle: "Could not update the period" },
        mutationFn: s.periodAction,
        apply: (qc, v) => patchEntity(qc, [...KEY, "periods"], v.id, { status: PERIOD_STATUS[v.action] }),
    });
export const useCreateVatReturn = () => useLedgerMutation(s.createVatReturn, "Could not prepare the VAT return");
/** "Mark paid" shows at once; filing refreshes. */
export const useVatReturnAction = () =>
    useOptimisticMutation({
        roots: [[...KEY, "vat"]],
        alsoInvalidate: [KEY],
        meta: { errorTitle: "Could not update the VAT return" },
        mutationFn: s.vatReturnAction,
        apply: (qc, v) => {
            if (v.action === "paid") patchEntity(qc, [...KEY, "vat"], v.id, { status: "PAID" });
        },
    });
export const useDetectInsights = () => useLedgerMutation(s.detectInsights, "Could not check the ledger");
/** Accept / dismiss: the insight leaves the list at once. */
export const useInsightAction = () =>
    useOptimisticMutation({
        roots: [[...KEY, "insights"]],
        alsoInvalidate: [KEY],
        meta: { errorTitle: "Could not update" },
        mutationFn: s.insightAction,
        apply: (qc, v) => removeEntity(qc, [...KEY, "insights"], v.id),
    });
