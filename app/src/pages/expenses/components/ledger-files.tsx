import { useRef, useState } from "react";
import { Download, Eye, Paperclip, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { FilePreviewDialog, type PreviewFile } from "@/components/ui/file-preview-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/states";
import { Section } from "@/components/ui/page";
import { toast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { fileTypeGroup } from "@/lib/file-type";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { formatDate } from "@/lib/format";
import { FileIcon, formatBytes } from "@/components/files/files-ui";
import * as service from "@/features/expenses/services/expenses.services";
import { useRemoveClaimReceipt, useRemoveRecordAttachment, useUploadClaimReceipt, useUploadRecordAttachment } from "@/features/expenses/hooks/use-expenses";
import type { ExpenseClaimDetail, ExpenseClaimLine, LedgerAttachment, LedgerAttachmentKind, LedgerRecordDetail } from "@/features/expenses/interfaces/expenses.interfaces";
import { AttachmentKindOptions } from "@/config/constants/dropdowns/expenses/expenses.options";
import { claimReceiptFiles } from "../utils/receipts";
import { apiUrl } from "@/lib/api-url";

/** Receipts are photos or scans: images and PDFs first, any file the organization allows still works. */
const ACCEPT = "image/*,application/pdf,.heic,.heif";

/** Open a signed URL (download disposition) in the same tab; errors are toasted. */
async function openDownload(getUrl: () => Promise<{ url: string }>) {
    try {
        window.open(apiUrl((await getUrl()).url), "_self", "noopener");
    } catch (e) {
        toast({ variant: "destructive", title: "Could not open the file", description: getApiErrorMessage(e) });
    }
}

/**
 * Receipts, invoices and other supporting files of a ledger record (09 "Attachments & Documentation"). Files are stored by
 * Files (17) and listed with their kind; click to preview, download or remove.
 * @perm view finance.income.read / finance.expenses.read · upload / remove finance.income.update / finance.expenses.update (not on voided records)
 * @api GET /ledger/records/:id (attachments[].document) · POST /ledger/records/:id/attachments/upload (multipart "file", "kind")
 *      · GET /ledger/records/:id/attachments/:attId/url · DELETE /ledger/records/:id/attachments/:attId
 * @mcp finance_records_attachments_add · finance_records_attachments_remove · finance_records_attachment_url
 * @audit ledger.attachment.added · ledger.attachment.removed
 */
export function RecordAttachments({ record: r, canEdit }: { record: LedgerRecordDetail; canEdit: boolean }) {
    const upload = useUploadRecordAttachment();
    const remove = useRemoveRecordAttachment();
    const input = useRef<HTMLInputElement>(null);
    const [kind, setKind] = useState<LedgerAttachmentKind>(r.type === "INCOME" ? "INVOICE" : "RECEIPT");
    const [previewing, setPreviewing] = useState<number | null>(null);
    const [removing, setRemoving] = useState<LedgerAttachment | null>(null);
    const files = r.attachments.filter((a) => a.document);
    const editable = canEdit && r.status !== "VOIDED";
    const previews: PreviewFile[] = files.map((a) => ({ id: a.id, name: a.document!.filename, mimetype: a.document!.mimetype, size: a.document!.size }));
    const url = (attId: string, disposition: "inline" | "attachment") => service.getRecordAttachmentUrl({ id: r.id, attId, disposition });
    return (
        <Section
            title="Receipts & documents"
            description={r.type === "EXPENSE" ? "The receipt or supplier invoice behind this expense, and any other supporting files." : "Invoices, payment confirmations and other supporting files."}
            actions={editable && (
                <div className="flex items-center gap-2">
                    <Select value={kind} onValueChange={(v) => setKind(v as LedgerAttachmentKind)}>
                        <SelectTrigger className="h-8 w-44" aria-label="Kind of file"><SelectValue /></SelectTrigger>
                        <SelectContent>{AttachmentKindOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                    </Select>
                    <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { Array.from(e.target.files ?? []).forEach((file) => upload.mutate({ id: r.id, file, kind })); e.target.value = ""; }} />
                    <Button size="sm" variant="outline" loading={upload.isPending} onClick={() => input.current?.click()}><Upload /> Upload file</Button>
                </div>
            )}
        >
            {files.length ? (
                <ul className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                    {files.map((a, i) => (
                        <li key={a.id} className="flex items-center gap-3 px-4 py-2.5">
                            <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setPreviewing(i)} aria-label={`Preview ${a.document!.filename}`}>
                                <FileIcon type={fileTypeGroup(a.document!.mimetype, a.document!.filename)} className="size-6 shrink-0" />
                                <span className="min-w-0">
                                    <span className="block truncate text-[13px] font-medium text-foreground hover:underline">{a.title || a.document!.filename}</span>
                                    <span className="block text-xs text-muted-foreground">{formatBytes(a.document!.size)} · {formatDate(a.created_at)}</span>
                                </span>
                            </button>
                            <Badge variant="neutral">{getDropdownOptionLabel(AttachmentKindOptions, a.kind)}</Badge>
                            {a.is_original && <Badge variant="info">Original</Badge>}
                            <Button variant="ghost" size="icon-sm" aria-label={`Download ${a.document!.filename}`} onClick={() => void openDownload(() => url(a.id, "attachment"))}><Download /></Button>
                            {editable && <Button variant="ghost" size="icon-sm" aria-label={`Remove ${a.document!.filename}`} onClick={() => setRemoving(a)}><Trash2 /></Button>}
                        </li>
                    ))}
                </ul>
            ) : <EmptyState compact title="No files attached" description={editable ? "Upload a photo or PDF of the receipt or invoice." : undefined} />}
            <FilePreviewDialog
                files={previews}
                index={previewing}
                onIndexChange={setPreviewing}
                getUrl={async (f) => apiUrl((await url(f.id, "inline")).url)}
                onDownload={(f) => void openDownload(() => url(f.id, "attachment"))}
            />
            <ConfirmationDialog
                isOpen={!!removing}
                onClose={() => setRemoving(null)}
                title="Remove file?"
                description={removing ? `${removing.document?.filename ?? "The file"} is removed from this record. It stays in Files.` : ""}
                confirmText="Remove"
                variant="destructive"
                onConfirm={() => { if (removing) remove.mutate({ id: r.id, attId: removing.id }); setRemoving(null); }}
            />
        </Section>
    );
}

/**
 * Receipt cell of one expense claim line: preview / download the attached receipt, or upload one. Upload, replace and
 * remove only while the claim is a draft or rejected (the API refuses otherwise).
 * @perm view finance.expense_claims.read_own (own) | .read · upload / remove finance.expense_claims.create_own (own) | .approve
 * @api POST /ledger/claims/:id/lines/:lineId/receipt (multipart "file") · GET …/receipt/url · DELETE …/receipt
 * @mcp finance_expense_claims_receipt_set · finance_expense_claims_receipt_remove · finance_expense_claims_receipt_url
 * @audit ledger.expense_claim.receipt_attached · ledger.expense_claim.receipt_removed
 */
export function ClaimReceipt({ claim, line, canEdit, onPreview }: { claim: ExpenseClaimDetail; line: ExpenseClaimLine; canEdit: boolean; onPreview: () => void }) {
    const upload = useUploadClaimReceipt();
    const remove = useRemoveClaimReceipt();
    const input = useRef<HTMLInputElement>(null);
    const [removing, setRemoving] = useState(false);
    const lineId = line.id;
    if (!lineId) return null;
    const receipt = line.receipt;
    const picker = (
        <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => { const file = e.target.files?.[0]; if (file) upload.mutate({ id: claim.id, lineId, file }); e.target.value = ""; }} />
    );
    if (!receipt) {
        if (!canEdit) return <span className="text-xs text-muted-foreground">No receipt</span>;
        return <>{picker}<Button variant="outline" size="sm" loading={upload.isPending} onClick={() => input.current?.click()}><Paperclip /> Attach</Button></>;
    }
    return (
        <div className="flex items-center justify-end gap-1">
            <Button variant="ghost" size="sm" className="max-w-44 justify-start" onClick={onPreview} aria-label={`Preview receipt ${receipt.filename}`}>
                <Eye /><span className="truncate">{receipt.filename}</span>
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={`Download receipt ${receipt.filename}`} onClick={() => void openDownload(() => service.getClaimReceiptUrl({ id: claim.id, lineId, disposition: "attachment" }))}><Download /></Button>
            {canEdit && (
                <>
                    {picker}
                    <Button variant="ghost" size="icon-sm" aria-label={`Replace receipt ${receipt.filename}`} disabled={upload.isPending} onClick={() => input.current?.click()}><Upload /></Button>
                    <Button variant="ghost" size="icon-sm" aria-label={`Remove receipt ${receipt.filename}`} onClick={() => setRemoving(true)}><Trash2 /></Button>
                    <ConfirmationDialog
                        isOpen={removing}
                        onClose={() => setRemoving(false)}
                        title="Remove receipt?"
                        description={`${receipt.filename} is removed from this line. It stays in Files.`}
                        confirmText="Remove"
                        variant="destructive"
                        onConfirm={() => { remove.mutate({ id: claim.id, lineId }); setRemoving(false); }}
                    />
                </>
            )}
        </div>
    );
}

/** Preview of every receipt of a claim (arrows move between them). */
export function ClaimReceiptsPreview({ claim, index, onIndexChange }: { claim: ExpenseClaimDetail; index: number | null; onIndexChange: (i: number | null) => void }) {
    const files = claimReceiptFiles(claim);
    const url = (lineId: string, disposition: "inline" | "attachment") => service.getClaimReceiptUrl({ id: claim.id, lineId, disposition });
    return (
        <FilePreviewDialog
            files={files}
            index={index}
            onIndexChange={onIndexChange}
            getUrl={async (f) => apiUrl((await url(f.id, "inline")).url)}
            onDownload={(f) => void openDownload(() => url(f.id, "attachment"))}
        />
    );
}

