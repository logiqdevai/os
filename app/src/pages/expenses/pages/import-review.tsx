import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CheckCircle2, Copy, Download, Layers, Loader2, Plus, RotateCcw, Save, Trash2, XCircle } from "lucide-react";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { FilePreview } from "@/components/ui/file-preview-dialog";
import { CurrencySelect } from "@/components/ui/currency-select";
import { ErrorState, PageSkeleton } from "@/components/ui/states";
import { usePermission } from "@/hooks/use-permission";
import { toast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatDateTime, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { apiUrl } from "@/lib/api-url";
import { useApproveImport, useImport, useImportAction, usePaymentMethods, useUpdateImport } from "@/features/expenses/hooks/use-expenses";
import * as service from "@/features/expenses/services/expenses.services";
import type { InvoiceImportDetail, LedgerRecordType } from "@/features/expenses/interfaces/expenses.interfaces";
import { RecordTypeOptions } from "@/config/constants/dropdowns/expenses/expenses.options";
import { CategoryPicker, CompanyPicker, ProjectPicker } from "../components/ledger-ui";
import { AiNotice, Confidence, ImportStatusBadge } from "../components/import-ui";
import { Routes } from "@/routes/routes";

const NONE = "__none";
type Line = { description: string; quantity: string; unit_price: string; net_amount: string; vat_amount: string; confidence: string | null };
type Form = {
    record_type: LedgerRecordType; supplier_name: string; supplier_vat_number: string; customer_name: string; matched_company_id: string | null; invoice_number: string;
    invoice_date: string; due_date: string; description: string; currency: string; net_amount: string; vat_percent: string; vat_amount: string; gross_amount: string;
    iban: string; payment_reference: string; payment_terms: string; payment_method_text: string; category_id: string | null; project_id: string | null; payment_method_id: string;
    mark_paid: boolean; remember_supplier: boolean; post: boolean; review_notes: string; lines: Line[];
};

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
const blank = (v: string) => (v.trim() === "" ? null : v.trim());
const amt = (v: string) => (v.trim() === "" ? null : v.trim().replace(",", "."));

function toForm(i: InvoiceImportDetail): Form {
    return {
        record_type: i.record_type, supplier_name: str(i.supplier_name), supplier_vat_number: str(i.supplier_vat_number), customer_name: str(i.customer_name), matched_company_id: i.matched_company_id,
        invoice_number: str(i.invoice_number), invoice_date: str(i.invoice_date).slice(0, 10), due_date: str(i.due_date).slice(0, 10), description: str(i.description), currency: i.currency ?? "",
        net_amount: str(i.net_amount), vat_percent: str(i.vat_percent), vat_amount: str(i.vat_amount), gross_amount: str(i.gross_amount),
        iban: str(i.payment_info?.iban), payment_reference: str(i.payment_info?.reference), payment_terms: str(i.payment_info?.terms), payment_method_text: str(i.payment_info?.method),
        category_id: i.suggested_category_id, project_id: null, payment_method_id: NONE, mark_paid: false, remember_supplier: true, post: true, review_notes: str(i.review_notes),
        lines: i.lines.map((l) => ({ description: l.description, quantity: str(Number(l.quantity)), unit_price: str(l.unit_price), net_amount: str(l.net_amount), vat_amount: str(l.vat_amount), confidence: l.confidence === null ? null : String(l.confidence) })),
    };
}

/** Body shared by "Save" and "Approve": every extracted field as the reviewer left it. */
function toBody(f: Form) {
    const info = { iban: blank(f.iban), reference: blank(f.payment_reference), terms: blank(f.payment_terms), method: blank(f.payment_method_text) };
    return {
        record_type: f.record_type, supplier_name: blank(f.supplier_name), supplier_vat_number: blank(f.supplier_vat_number), customer_name: blank(f.customer_name), matched_company_id: f.matched_company_id,
        suggested_category_id: f.category_id, invoice_number: blank(f.invoice_number), invoice_date: blank(f.invoice_date), due_date: blank(f.due_date), description: blank(f.description),
        currency: blank(f.currency), net_amount: amt(f.net_amount), vat_percent: amt(f.vat_percent), vat_amount: amt(f.vat_amount), gross_amount: amt(f.gross_amount),
        payment_info: Object.values(info).some(Boolean) ? info : null, review_notes: blank(f.review_notes),
        lines: f.lines.filter((l) => l.description.trim()).map((l) => ({ description: l.description.trim(), quantity: amt(l.quantity) ?? "1", unit_price: amt(l.unit_price) ?? undefined, net_amount: amt(l.net_amount) ?? undefined, vat_amount: amt(l.vat_amount) ?? undefined })),
    };
}

const errorCode = (e: unknown) => (e as { response?: { data?: { code?: string } } })?.response?.data?.code;

/** Label with the field's AI confidence; values under 80% are highlighted for attention. */
function Field({ label, conf, children, className, htmlFor }: { label: string; conf?: number | null; children: ReactNode; className?: string; htmlFor?: string }) {
    const low = conf !== undefined && conf !== null && conf < 80;
    return (
        <div className={cn("space-y-1.5", className)}>
            <div className="flex items-center justify-between gap-2"><Label htmlFor={htmlFor}>{label}</Label>{conf !== undefined && conf !== null && <Confidence value={conf} />}</div>
            <div className={cn(low && "rounded-md ring-2 ring-warning/60")}>{children}</div>
        </div>
    );
}

/**
 * /expenses/imports/:id — review the values the AI read from a supplier invoice / receipt and create the record.
 * @perm finance.invoice_imports.review · approve also finance.expenses.create (EXPENSE) / finance.income.create (INCOME)
 * @api GET /ledger/imports/:id · GET /:id/file/url · PATCH /:id · POST /:id/approve · POST /:id/reject · POST /:id/mark-duplicate · POST /:id/retry
 * @mcp finance_invoice_imports_get · finance_invoice_imports_update · finance_invoice_imports_approve · finance_invoice_imports_reject · finance_invoice_imports_retry
 * @states loading · reading (skeleton + polling) · failed / AI not configured (manual entry) · duplicate warning · approved (read-only, link to the record)
 * @audit ledger.import.edited · ledger.import.approved · ledger.import.rejected · ledger.import.marked_duplicate · ledger.import.retried
 */
export default function ImportReviewPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const q = useImport(id);
    const save = useUpdateImport();
    const approve = useApproveImport();
    const act = useImportAction();
    const methods = usePaymentMethods();
    const i = q.data;
    const canCreate = usePermission(i?.record_type === "INCOME" ? "finance.income.create" : "finance.expenses.create");
    const [form, setForm] = useState<Form | null>(null);
    const [loadedKey, setLoadedKey] = useState<string | null>(null);
    const [dialog, setDialog] = useState<null | "reject" | "duplicate" | "confirm-duplicate">(null);
    const [notes, setNotes] = useState("");

    // (Re)load the form when the import is opened or a new extraction finished; edits survive background refetches.
    const key = i ? `${i.id}:${i.processed_at ?? ""}:${i.status === "UPLOADED" || i.status === "PROCESSING" ? "reading" : "ready"}` : null;
    useEffect(() => {
        if (i && key !== loadedKey) { setForm(toForm(i)); setLoadedKey(key); }
    }, [i, key, loadedKey]);

    const fc = (k: string) => (i?.field_confidence?.[k] ?? null) as number | null;
    const checks = useMemo(() => {
        if (!form) return { mismatch: null as number | null, linesDiff: null as number | null };
        const n = num(form.net_amount), v = num(form.vat_amount), g = num(form.gross_amount);
        const mismatch = n !== null && v !== null && g !== null && Math.abs(n + v - g) > 0.005 ? n + v - g : null;
        const lines = form.lines.filter((l) => l.description.trim() && l.net_amount.trim());
        const linesDiff = lines.length && n !== null ? lines.reduce((s, l) => s + (num(l.net_amount) ?? 0), 0) - n : null;
        return { mismatch, linesDiff: linesDiff !== null && Math.abs(linesDiff) > 0.005 ? linesDiff : null };
    }, [form]);

    if (q.isPending) return <PageSkeleton />;
    if (q.error || !i) return <Page><ErrorState error={q.error} onRetry={() => q.refetch()} /></Page>;
    const reading = i.status === "UPLOADED" || i.status === "PROCESSING";
    const open = i.status === "PENDING_REVIEW" || i.status === "FAILED" || i.status === "DUPLICATE";
    const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
    const setLine = (idx: number, patch: Partial<Line>) => setForm((f) => (f ? { ...f, lines: f.lines.map((l, j) => (j === idx ? { ...l, ...patch } : l)) } : f));
    const currency = form?.currency || undefined;

    const doApprove = (allowDuplicate = false) => {
        if (!form) return;
        approve.mutate(
            { id: i.id, ...toBody(form), category_id: form.category_id, project_id: form.project_id, payment_method_id: form.payment_method_id === NONE ? null : form.payment_method_id, mark_paid: form.mark_paid, remember_supplier: form.remember_supplier, status: form.post ? "POSTED" : "DRAFT", allow_duplicate: allowDuplicate },
            {
                onSuccess: (res) => navigate(Routes.expenses.record(res.record.id)),
                onError: (e) => {
                    if (errorCode(e) === "invoice_import_duplicate") setDialog("confirm-duplicate");
                    else toast({ variant: "destructive", title: "Could not create the record", description: getApiErrorMessage(e) });
                },
            },
        );
    };
    const fileUrl = (disposition: "inline" | "attachment") => service.getImportFileUrl({ id: i.id, disposition });

    return (
        <Page width="wide">
            <PageHeader
                back={{ to: Routes.expenses.imports, label: "Invoice imports" }}
                title={`Review · ${i.file_name ?? "File"}`}
                meta={<ImportStatusBadge status={i.status} />}
                description={i.extraction_provider
                    ? `Read ${formatDateTime(i.processed_at)} with ${i.extraction_provider.split(":")[0] === "anthropic" ? "Anthropic" : "OpenAI"} (your key) · overall confidence ${i.confidence !== null ? `${Math.round(Number(i.confidence))}%` : "—"}`
                    : reading ? "Reading the document…" : "Enter the values from the document"}
                actions={open && form && (
                    <>
                        <Button variant="outline" onClick={() => { setNotes(""); setDialog("reject"); }}><XCircle /> Reject</Button>
                        <Button variant="outline" onClick={() => { setNotes(""); setDialog("duplicate"); }}><Layers /> Mark duplicate</Button>
                        <Button variant="outline" loading={save.isPending} onClick={() => save.mutate({ id: i.id, ...toBody(form) })}><Save /> Save</Button>
                        {canCreate && <Button loading={approve.isPending} disabled={checks.mismatch !== null || checks.linesDiff !== null} onClick={() => doApprove()}><CheckCircle2 /> Approve and create record</Button>}
                    </>
                )}
            />
            <AiNotice ai={i.status === "FAILED" ? i.ai : undefined} />
            {i.status === "FAILED" && i.error && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-danger-soft px-4 py-3 text-[13px] text-danger">
                    <span>{i.error}</span>
                    {i.ai.enabled && i.ai.configured && <Button size="sm" variant="outline" loading={act.isPending} onClick={() => act.mutate({ id: i.id, action: "retry" })}><RotateCcw /> Read again</Button>}
                </div>
            )}
            {(i.duplicate_of_record || i.duplicate_of_import) && i.status !== "APPROVED" && (
                <div className="mb-4 flex items-start gap-3 rounded-lg border border-border bg-warning-soft px-4 py-3 text-[13px] text-foreground">
                    <Copy className="mt-0.5 size-4 shrink-0 text-warning" />
                    <div>
                        <div className="font-medium">This looks like a duplicate</div>
                        <div className="text-muted-foreground">
                            {i.duplicate_of_record ? <>Already booked as <Link className="text-info hover:underline" to={Routes.expenses.record(i.duplicate_of_record.id)}>{i.duplicate_of_record.number}</Link>. </> : null}
                            {i.duplicate_of_import ? <>The same {i.duplicate_of_record ? "invoice" : "file"} was uploaded before: <Link className="text-info hover:underline" to={Routes.expenses.import(i.duplicate_of_import.id)}>{i.duplicate_of_import.file_name ?? "earlier import"}</Link>. </> : null}
                            Mark it as a duplicate, or create the record anyway if it is a different invoice.
                        </div>
                    </div>
                </div>
            )}
            {i.status === "APPROVED" && i.ledger_record && (
                <div className="mb-4 rounded-lg border border-border bg-success-soft px-4 py-3 text-[13px] text-foreground">
                    Approved {formatDateTime(i.reviewed_at)} · record <Link className="text-info hover:underline" to={Routes.expenses.record(i.ledger_record.id)}>{i.ledger_record.number}</Link>
                </div>
            )}
            {i.status === "REJECTED" && <div className="mb-4 rounded-lg border border-border bg-muted px-4 py-3 text-[13px] text-foreground">Rejected{i.review_notes ? `: ${i.review_notes}` : ""}</div>}

            <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.15fr]">
                <Section title="Original document" actions={<Button size="sm" variant="ghost" onClick={() => void fileUrl("attachment").then((r) => window.open(apiUrl(r.url), "_self", "noopener")).catch((e) => toast({ variant: "destructive", title: "Could not open the file", description: getApiErrorMessage(e) }))}><Download /> Download</Button>}>
                    {i.document
                        ? <FilePreview file={{ id: i.document.id, name: i.document.filename, mimetype: i.document.mimetype, size: i.document.size }} getUrl={async () => apiUrl((await fileUrl("inline")).url)} />
                        : <p className="text-[13px] text-muted-foreground">The file was deleted in Files.</p>}
                </Section>

                {reading || !form ? (
                    <Section title="Extracted values">
                        <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card px-4 py-16 text-center">
                            <Loader2 className="size-6 animate-spin text-muted-foreground" />
                            <div className="text-[13px] text-foreground">Reading the document</div>
                            <div className="text-xs text-muted-foreground">This usually takes 10 to 60 seconds. You can leave this page.</div>
                        </div>
                    </Section>
                ) : (
                    <fieldset disabled={!open} className="min-w-0 space-y-4">
                        <Section title="Extracted values" description={open ? "Every field is editable. Fields under 80% confidence are highlighted." : undefined}>
                            <div className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-2">
                                <Field label="Type">
                                    <Select value={form.record_type} onValueChange={(v) => set("record_type", v as LedgerRecordType)} disabled={!open}>
                                        <SelectTrigger aria-label="Record type"><SelectValue /></SelectTrigger>
                                        <SelectContent>{RecordTypeOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                    </Select>
                                </Field>
                                <Field label={form.record_type === "INCOME" ? "Customer (CRM)" : "Supplier (CRM)"}>
                                    <CompanyPicker value={form.matched_company_id} onChange={(v) => set("matched_company_id", v)} placeholder={i.matched_company?.name ?? "Not matched"} />
                                </Field>
                                <Field label="Name on the document" conf={fc("supplier_name")} htmlFor="supplier_name"><Input id="supplier_name" value={form.supplier_name} onChange={(e) => set("supplier_name", e.target.value)} /></Field>
                                <Field label="VAT number" htmlFor="vat_no"><Input id="vat_no" value={form.supplier_vat_number} onChange={(e) => set("supplier_vat_number", e.target.value)} /></Field>
                                <Field label="Invoice number" conf={fc("invoice_number")} htmlFor="inv_no"><Input id="inv_no" value={form.invoice_number} onChange={(e) => set("invoice_number", e.target.value)} /></Field>
                                <Field label="Customer on the document" htmlFor="customer"><Input id="customer" value={form.customer_name} onChange={(e) => set("customer_name", e.target.value)} /></Field>
                                <Field label="Invoice date" conf={fc("invoice_date")} htmlFor="inv_date"><Input id="inv_date" type="date" value={form.invoice_date} onChange={(e) => set("invoice_date", e.target.value)} /></Field>
                                <Field label="Due date" conf={fc("due_date")} htmlFor="due_date"><Input id="due_date" type="date" value={form.due_date} onChange={(e) => set("due_date", e.target.value)} /></Field>
                                <Field label="Description" className="sm:col-span-2" htmlFor="desc"><Input id="desc" value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="What was bought" /></Field>
                                <Field label="Currency" conf={fc("currency")}><CurrencySelect value={form.currency} onChange={(v) => set("currency", v)} /></Field>
                                <Field label="VAT %" htmlFor="vat_pct"><Input id="vat_pct" inputMode="decimal" value={form.vat_percent} onChange={(e) => set("vat_percent", e.target.value)} /></Field>
                                <Field label="Net" conf={fc("net_amount")} htmlFor="net"><Input id="net" inputMode="decimal" value={form.net_amount} onChange={(e) => set("net_amount", e.target.value)} /></Field>
                                <Field label="VAT amount" conf={fc("vat_amount")} htmlFor="vat"><Input id="vat" inputMode="decimal" value={form.vat_amount} onChange={(e) => set("vat_amount", e.target.value)} /></Field>
                                <Field label="Gross" conf={fc("gross_amount")} htmlFor="gross"><Input id="gross" inputMode="decimal" value={form.gross_amount} onChange={(e) => set("gross_amount", e.target.value)} /></Field>
                                <div className="flex items-end text-xs">
                                    {checks.mismatch !== null
                                        ? <span className="text-danger">Net + VAT differs from the gross by {formatMoney(checks.mismatch, currency)}. Fix the amounts to approve.</span>
                                        : <span className="text-muted-foreground">Net + VAT = gross.</span>}
                                </div>
                                <Field label="IBAN" htmlFor="iban"><Input id="iban" value={form.iban} onChange={(e) => set("iban", e.target.value)} /></Field>
                                <Field label="Payment reference" htmlFor="pref"><Input id="pref" value={form.payment_reference} onChange={(e) => set("payment_reference", e.target.value)} /></Field>
                                <Field label="Payment terms" htmlFor="terms"><Input id="terms" value={form.payment_terms} onChange={(e) => set("payment_terms", e.target.value)} /></Field>
                                <Field label="Payment method on the document" htmlFor="pmethod"><Input id="pmethod" value={form.payment_method_text} onChange={(e) => set("payment_method_text", e.target.value)} /></Field>
                            </div>
                        </Section>

                        <Section title="Line items" actions={open && <Button size="sm" variant="outline" type="button" onClick={() => set("lines", [...form.lines, { description: "", quantity: "1", unit_price: "", net_amount: "", vat_amount: "", confidence: null }])}><Plus /> Add line</Button>}>
                            {form.lines.length ? (
                                <div className="overflow-x-auto rounded-lg border border-border bg-card">
                                    <Table>
                                        <TableHeader><TableRow><TableHead>Description</TableHead><TableHead className="w-20 text-right">Qty</TableHead><TableHead className="w-28 text-right">Unit price</TableHead><TableHead className="w-28 text-right">Net</TableHead><TableHead className="w-24 text-right">VAT</TableHead><TableHead className="w-16">Conf.</TableHead><TableHead className="w-10" /></TableRow></TableHeader>
                                        <TableBody>
                                            {form.lines.map((l, idx) => (
                                                <TableRow key={idx}>
                                                    <TableCell><Input aria-label={`Line ${idx + 1} description`} value={l.description} onChange={(e) => setLine(idx, { description: e.target.value })} /></TableCell>
                                                    <TableCell><Input aria-label={`Line ${idx + 1} quantity`} inputMode="decimal" className="text-right" value={l.quantity} onChange={(e) => setLine(idx, { quantity: e.target.value })} /></TableCell>
                                                    <TableCell><Input aria-label={`Line ${idx + 1} unit price`} inputMode="decimal" className="text-right" value={l.unit_price} onChange={(e) => setLine(idx, { unit_price: e.target.value })} /></TableCell>
                                                    <TableCell><Input aria-label={`Line ${idx + 1} net`} inputMode="decimal" className="text-right" value={l.net_amount} onChange={(e) => setLine(idx, { net_amount: e.target.value })} /></TableCell>
                                                    <TableCell><Input aria-label={`Line ${idx + 1} VAT`} inputMode="decimal" className="text-right" value={l.vat_amount} onChange={(e) => setLine(idx, { vat_amount: e.target.value })} /></TableCell>
                                                    <TableCell><Confidence value={l.confidence} /></TableCell>
                                                    <TableCell>{open && <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove line ${idx + 1}`} onClick={() => set("lines", form.lines.filter((_, j) => j !== idx))}><Trash2 /></Button>}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </div>
                            ) : <p className="text-[13px] text-muted-foreground">No line items. The record is booked with the totals above.</p>}
                            {checks.linesDiff !== null && <p className="mt-2 text-xs text-danger">The lines add up to a different net amount (difference {formatMoney(checks.linesDiff, currency)}). Fix or remove the lines to approve.</p>}
                        </Section>

                        {open && (
                            <Section title="Create the record">
                                <div className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:grid-cols-2">
                                    <Field label="Category"><CategoryPicker kind={form.record_type} value={form.category_id} onChange={(v) => set("category_id", v)} /></Field>
                                    <Field label="Project"><ProjectPicker value={form.project_id} onChange={(v) => set("project_id", v)} /></Field>
                                    <Field label="Paid with">
                                        <Select value={form.payment_method_id} onValueChange={(v) => set("payment_method_id", v)}>
                                            <SelectTrigger aria-label="Payment method"><SelectValue /></SelectTrigger>
                                            <SelectContent><SelectItem value={NONE}>Not set</SelectItem>{methods.data?.filter((m) => !m.archived_at).map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </Field>
                                    <Field label="Review notes" htmlFor="notes"><Textarea id="notes" rows={1} value={form.review_notes} onChange={(e) => set("review_notes", e.target.value)} /></Field>
                                    {[
                                        { k: "post" as const, label: "Post to the ledger", help: "Off saves the record as a draft. Records above the approval threshold wait for approval." },
                                        { k: "mark_paid" as const, label: "Already paid", help: "Records the full gross amount as paid on the invoice date." },
                                        ...(form.record_type === "EXPENSE" ? [{ k: "remember_supplier" as const, label: "Remember this supplier", help: "Saves the name and VAT number as aliases and the category as its default." }] : []),
                                    ].map((t) => (
                                        <div key={t.k} className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
                                            <div><div className="text-[13px] text-foreground">{t.label}</div><div className="text-xs text-muted-foreground">{t.help}</div></div>
                                            <Switch checked={form[t.k]} onCheckedChange={(v) => set(t.k, v)} aria-label={t.label} />
                                        </div>
                                    ))}
                                </div>
                                {!canCreate && <p className="mt-2 text-xs text-muted-foreground">You can edit and save, but creating the record needs permission to add {form.record_type === "INCOME" ? "income" : "expenses"}.</p>}
                            </Section>
                        )}
                    </fieldset>
                )}
            </div>

            <Dialog open={dialog === "reject" || dialog === "duplicate"} onOpenChange={(o) => !o && setDialog(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{dialog === "reject" ? "Reject this import?" : "Mark as duplicate?"}</DialogTitle>
                        <DialogDescription>{dialog === "reject" ? "No record is created. The file stays in Files." : "No record is created. Use this when the invoice is already booked."}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1.5">
                        <Label htmlFor="reject-notes">{dialog === "reject" ? "Reason" : "Note (optional)"}</Label>
                        <Textarea id="reject-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={dialog === "reject" ? "Personal purchase" : undefined} />
                    </div>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button>
                        <Button
                            variant={dialog === "reject" ? "destructive" : "default"}
                            loading={act.isPending}
                            disabled={dialog === "reject" && !notes.trim()}
                            onClick={() => act.mutate(
                                dialog === "reject" ? { id: i.id, action: "reject", body: { review_notes: notes.trim() } } : { id: i.id, action: "mark-duplicate", body: { review_notes: notes.trim() || null } },
                                { onSuccess: () => setDialog(null) },
                            )}
                        >{dialog === "reject" ? "Reject" : "Mark duplicate"}</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <ConfirmationDialog
                isOpen={dialog === "confirm-duplicate"}
                onClose={() => setDialog(null)}
                title="Create the record anyway?"
                description="A record with the same supplier, invoice number and amount already exists. Create a second record only if this is a different invoice."
                confirmText="Create anyway"
                isLoading={approve.isPending}
                onConfirm={() => { setDialog(null); doApprove(true); }}
            />
        </Page>
    );
}
