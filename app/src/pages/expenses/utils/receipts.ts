import type { PreviewFile } from "@/components/ui/file-preview-dialog";
import type { ExpenseClaimDetail } from "@/features/expenses/interfaces/expenses.interfaces";

/** Claim lines that have a receipt, as preview files (id = line id). */
export const claimReceiptFiles = (claim: ExpenseClaimDetail): PreviewFile[] =>
    claim.lines.filter((l) => l.id && l.receipt).map((l) => ({ id: l.id!, name: l.receipt!.filename, mimetype: l.receipt!.mimetype, size: l.receipt!.size }));
