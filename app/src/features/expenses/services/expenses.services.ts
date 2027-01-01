import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type {
    Budget, BudgetDetail, ClaimList, InvoiceImportDetail, InvoiceImportList, LedgerRecordType, ExpenseClaimDetail, FinancialPeriod, LedgerApprovals, LedgerCategory, LedgerDashboard, LedgerInsight, LedgerPaymentMethod, LedgerRecord, LedgerAttachmentKind, LedgerRecordDetail, LedgerRecordInput, SignedFileUrl, LedgerRecordList, LedgerSettings, ProfitLoss, Profitability, RecurringExpense, RecurringExpenseDetail, Supplier, SupplierDetail, VatReport,
} from "../interfaces/expenses.interfaces";
import type { Paginated } from "@/interfaces/pagination/pagination.interface";
import type { UnknownRecord } from "@/interfaces/api/unknown-record.interface";
import { apiGet, apiPost, apiPatch, apiPut, apiDelete } from "@/config/api/request";

/** 09 Income & expense service functions (ledger API). */

const R = ApiRoutes.expenses;
export const getLedgerDashboard = (params: UnknownRecord) => apiGet<LedgerDashboard>(R.dashboard, params);
export const getRecords = (params: UnknownRecord) => apiGet<LedgerRecordList>(R.records.list, params);
export const exportRecords = async (params: UnknownRecord): Promise<string> => (await axiosInstance.get(R.records.export, { params, responseType: "text" })).data;
export const getRecord = (id: string) => apiGet<LedgerRecordDetail>(R.records.detail(id));
export const createRecord = (dto: LedgerRecordInput) => apiPost<LedgerRecord>(R.records.list, dto);
export const updateRecord = ({ id, ...dto }: Partial<LedgerRecordInput> & { id: string }) => apiPatch<LedgerRecord>(R.records.detail(id), dto);
export const deleteRecord = async (id: string) => (await axiosInstance.delete(R.records.detail(id))).data;
export const recordAction = ({ id, action, body }: { id: string; action: "post" | "approve" | "reject" | "void"; body?: UnknownRecord }) => apiPost<LedgerRecord>(R.records.action(id, action), body);
export const addSettlement = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPost<LedgerRecord>(R.records.settlements(id), dto);
/** Upload a receipt / invoice file and attach it to the record (multipart "file"; stored as a Document by Files). */
export const uploadRecordAttachment = async ({ id, file, kind }: { id: string; file: File; kind?: LedgerAttachmentKind }) => {
    const form = new FormData();
    form.append("file", file);
    if (kind) form.append("kind", kind);
    return (await axiosInstance.post(R.records.attachmentUpload(id), form, { headers: { "Content-Type": "multipart/form-data" } })).data;
};
export const removeRecordAttachment = ({ id, attId }: { id: string; attId: string }) => apiDelete(R.records.attachment(id, attId));
export const getRecordAttachmentUrl = ({ id, attId, disposition }: { id: string; attId: string; disposition: "inline" | "attachment" }) =>
    apiGet<SignedFileUrl>(R.records.attachmentUrl(id, attId), { disposition });

/** 09 supplier invoice imports: upload → AI reads it in the background → review → approve creates the record. */
export const getImports = (params: UnknownRecord) => apiGet<InvoiceImportList>(R.imports.list, params);
export const getImport = (id: string) => apiGet<InvoiceImportDetail>(R.imports.detail(id));
export const uploadImport = async ({ file, record_type }: { file: File; record_type?: LedgerRecordType }) => {
    const form = new FormData();
    form.append("file", file);
    if (record_type) form.append("record_type", record_type);
    return (await axiosInstance.post<InvoiceImportDetail>(R.imports.list, form, { headers: { "Content-Type": "multipart/form-data" } })).data;
};
export const updateImport = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPatch<InvoiceImportDetail>(R.imports.detail(id), dto);
export const approveImport = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPost<{ import: InvoiceImportDetail; record: LedgerRecord }>(R.imports.action(id, "approve"), dto);
export const importAction = ({ id, action, body }: { id: string; action: "reject" | "mark-duplicate" | "retry"; body?: UnknownRecord }) => apiPost<InvoiceImportDetail>(R.imports.action(id, action), body);
export const deleteImport = (id: string) => apiDelete<{ success: boolean }>(R.imports.detail(id));
export const getImportFileUrl = ({ id, disposition }: { id: string; disposition: "inline" | "attachment" }) => apiGet<SignedFileUrl>(R.imports.fileUrl(id), { disposition });
export const getLedgerApprovals = () => apiGet<LedgerApprovals>(R.approvals);

export const getLedgerSettings = () => apiGet<LedgerSettings>(R.settings);
export const updateLedgerSettings = (dto: UnknownRecord) => apiPatch<LedgerSettings>(R.settings, dto);
export const getCategories = (params?: UnknownRecord) => apiGet<LedgerCategory[]>(R.categories.list, params);
export const createCategory = (dto: UnknownRecord) => apiPost<LedgerCategory>(R.categories.list, dto);
export const updateCategory = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPatch<LedgerCategory>(R.categories.detail(id), dto);
export const categoryAction = ({ id, action }: { id: string; action: "archive" | "restore" }) => apiPost<LedgerCategory>(R.categories.action(id, action));
/** `includeArchived`: archived methods too (setup page, to restore them). */
export const getPaymentMethods = (includeArchived = false) => apiGet<LedgerPaymentMethod[]>(R.payment_methods.list, includeArchived ? { archived: true } : undefined);
export const createPaymentMethod = (dto: UnknownRecord) => apiPost<LedgerPaymentMethod>(R.payment_methods.list, dto);
export const archivePaymentMethod = (id: string) => apiPost<LedgerPaymentMethod>(R.payment_methods.archive(id));
export const restorePaymentMethod = (id: string) => apiPost<LedgerPaymentMethod>(R.payment_methods.restore(id));

export const getSuppliers = (params: UnknownRecord) => apiGet<Paginated<Supplier>>(R.suppliers.list, params);
export const getSupplier = (id: string) => apiGet<SupplierDetail>(R.suppliers.detail(id));
export const saveSupplierProfile = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPut(R.suppliers.profile(id), dto);

export const getRecurring = (params: UnknownRecord) => apiGet<Paginated<RecurringExpense> & { monthly_total: string }>(R.recurring.list, params);
export const getRecurringOne = (id: string) => apiGet<RecurringExpenseDetail>(R.recurring.detail(id));
export const getUpcoming = (days = 30) => apiGet<{ recurring_expense_id: string; name: string; date: string; gross: string; currency: string; company?: string | null }[]>(R.recurring.upcoming, { days });
export const createRecurring = (dto: UnknownRecord) => apiPost<RecurringExpense>(R.recurring.list, dto);
export const updateRecurring = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPatch<RecurringExpense>(R.recurring.detail(id), dto);
export const recurringAction = ({ id, action }: { id: string; action: "pause" | "resume" | "end" | "generate-now" }) => apiPost(R.recurring.action(id, action));

export const getClaims = (params: UnknownRecord) => apiGet<ClaimList>(R.claims.list, params);
export const getClaim = (id: string) => apiGet<ExpenseClaimDetail>(R.claims.detail(id));
export const createClaim = (dto: UnknownRecord) => apiPost<ExpenseClaimDetail>(R.claims.list, dto);
export const updateClaim = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPatch<ExpenseClaimDetail>(R.claims.detail(id), dto);
/** Upload the receipt of a claim line (multipart "file"; replaces the line's current receipt). */
export const uploadClaimReceipt = async ({ id, lineId, file }: { id: string; lineId: string; file: File }) => {
    const form = new FormData();
    form.append("file", file);
    return (await axiosInstance.post<ExpenseClaimDetail>(R.claims.receipt(id, lineId), form, { headers: { "Content-Type": "multipart/form-data" } })).data;
};
export const removeClaimReceipt = ({ id, lineId }: { id: string; lineId: string }) => apiDelete<ExpenseClaimDetail>(R.claims.receipt(id, lineId));
export const getClaimReceiptUrl = ({ id, lineId, disposition }: { id: string; lineId: string; disposition: "inline" | "attachment" }) =>
    apiGet<SignedFileUrl>(R.claims.receiptUrl(id, lineId), { disposition });
export const claimAction = ({ id, action, body }: { id: string; action: "submit" | "approve" | "reject" | "pay"; body?: UnknownRecord }) => apiPost<ExpenseClaimDetail>(R.claims.action(id, action), body);

export const getBudgets = (params: UnknownRecord) => apiGet<Budget[]>(R.budgets.list, params);
export const getBudget = (id: string) => apiGet<BudgetDetail>(R.budgets.detail(id));
export const createBudget = (dto: UnknownRecord) => apiPost<BudgetDetail>(R.budgets.list, dto);
export const updateBudget = ({ id, ...dto }: UnknownRecord & { id: string }) => apiPatch<BudgetDetail>(R.budgets.detail(id), dto);
export const deleteBudget = async (id: string) => (await axiosInstance.delete(R.budgets.detail(id))).data;

export const getPeriods = (params: UnknownRecord) => apiGet<FinancialPeriod[]>(R.periods.list, params);
export const generatePeriods = (dto: UnknownRecord) => apiPost<{ created: number }>(R.periods.generate, dto);
export const periodAction = ({ id, action }: { id: string; action: "close" | "reopen" | "lock" }) => apiPost<FinancialPeriod>(R.periods.action(id, action));
export const createVatReturn = (dto: UnknownRecord) => apiPost(R.vat_returns.list, dto);
export const vatReturnAction = ({ id, action, body }: { id: string; action: "file" | "paid"; body?: UnknownRecord }) => apiPost(R.vat_returns.action(id, action), body);

export const getProfitLoss = (params: UnknownRecord) => apiGet<ProfitLoss>(R.reports.profit_loss, params);
export const getVatReport = (params: UnknownRecord) => apiGet<VatReport>(R.reports.vat, params);
export const getProfitability = (params: UnknownRecord) => apiGet<Profitability>(R.profitability, params);
export const getInsights = (params: UnknownRecord) => apiGet<Paginated<LedgerInsight>>(R.insights.list, params);
export const detectInsights = () => apiPost<{ created: number }>(R.insights.detect);
export const insightAction = ({ id, action }: { id: string; action: "accept" | "dismiss" }) => apiPost(R.insights.action(id, action));
