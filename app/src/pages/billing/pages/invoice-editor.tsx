import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Clock, Plus } from "lucide-react";
import { Page, PageHeader, Section } from "@/components/ui/page";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LineItemCard } from "@/components/ui/line-item-card";
import { ErrorState, PageSkeleton } from "@/components/ui/states";
import { SaveStatus } from "@/components/ui/save-status";
import { useFormAutosave } from "@/hooks/use-autosave";
import { useBillingProfile, useCoupons, useCreateInvoice, useInvoice, useUpdateInvoice } from "@/features/billing/hooks/use-billing";
import { invoiceFormSchema, type InvoiceFormValues } from "@/features/billing/validation-schemas/billing.schema";
import type { Coupon, InvoiceDetail, InvoiceInput, InvoiceProposalSource, Product, TaxRate } from "@/features/billing/interfaces/billing.interfaces";
import { usePermissions } from "@/hooks/use-permission";
import { formatMoney } from "@/lib/format";
import { BillingProfilePicker, ProjectPicker } from "@/components/billing/billing-pickers";
import { CatalogItemPicker, TaxRateSelect } from "@/components/billing/line-item-pickers";
import { catalogLinePrefill, useCanPickCatalog, useLineItemTaxRates } from "@/features/billing/hooks/use-line-item-options";
import { ProposalSourceSelect } from "../components/proposal-source-select";
import { AddTimeToInvoiceDialog } from "../components/add-time-dialog";
import { Routes } from "@/routes/routes";
import { todayIso } from "@/lib/datetime-input";

const NONE = "__none";
const NO_COUPONS: Coupon[] = [];
const emptyLine = { product_id: null, price_id: null, description: "", quantity: "1", unit_amount: "0", discount_amount: "", tax_rate_id: null };

/** Client preview of the totals (the API recomputes them with Decimal math and is authoritative). */
function lineTotals(line: InvoiceFormValues["lines"][number], rates: TaxRate[]) {
    const base = Math.round((Number(line.quantity || 0) * Number(line.unit_amount || 0) - Number(line.discount_amount || 0) + Number(line.adjustment_amount || 0)) * 100) / 100;
    const rate = rates.find((r) => r.id === line.tax_rate_id);
    const pct = rate ? Number(rate.percentage) : 0;
    if (rate?.behavior === "INCLUSIVE") {
        const net = Math.round((base / (1 + pct / 100)) * 100) / 100;
        return { net, tax: Math.round((base - net) * 100) / 100 };
    }
    return { net: base, tax: Math.round(base * pct) / 100 };
}

/** Saved draft → form values. Lines keep their id and write-off / write-up so autosave never drops or resets them. */
const toForm = (inv: InvoiceDetail): InvoiceFormValues => ({
    billing_profile_id: inv.billing_profile_id, project_id: inv.project_id, issue_date: inv.issue_date?.slice(0, 10) ?? "", due_date: inv.due_date?.slice(0, 10) ?? "",
    coupon_id: inv.coupon_id ?? NONE, notes: inv.notes ?? "", payment_instructions: inv.payment_instructions ?? "",
    lines: inv.line_items.map((l) => ({
        id: l.id ?? null, product_id: l.product_id, price_id: l.price_id, description: l.description, quantity: String(Number(l.quantity)), unit_amount: String(l.unit_amount),
        discount_amount: Number(l.discount_amount) ? String(l.discount_amount) : "", tax_rate_id: l.tax_rate_id,
        adjustment_amount: String(l.adjustment_amount ?? "0"), adjustment_reason: l.adjustment_reason ?? null,
    })),
});

/**
 * /billing/invoices/new and /billing/invoices/:id/edit — draft editor with line items and live totals.
 * New: explicit "Create draft" (redirects to the invoice). Edit: the draft autosaves every valid change (<SaveStatus /> in
 * the header, no Save button); only DRAFT invoices are editable, issued ones are read-only.
 * @perm finance.invoices.create (new) / finance.invoices.update (edit) · only DRAFT invoices are editable
 * "Add time entries" (draft, finance.invoices.update + time.entries.read_all): append the customer's approved billable time
 * as lines (AddTimeToInvoiceDialog); the form then reloads from the saved draft.
 * @api POST /finance/invoices · PATCH /finance/invoices/:id (lines keep their id so billed time stays linked; a line's
 *      adjustment_amount / adjustment_reason are sent back unchanged) · GET /finance/invoices/proposal-sources (new: prefill
 *      from a proposal) · GET /time/unbilled/entries + POST /finance/invoices/:id/time (add time)
 * @mcp finance_invoices_add_time
 */
export default function InvoiceEditorPage() {
    const { id } = useParams();
    const [sp] = useSearchParams();
    const navigate = useNavigate();
    const existing = useInvoice(id);
    const { rates, defaultRate } = useLineItemTaxRates();
    const canPickCatalog = useCanPickCatalog();
    const coupons = useCoupons().data ?? NO_COUPONS;
    const create = useCreateInvoice();
    const update = useUpdateInvoice();
    const form = useForm<InvoiceFormValues>({
        resolver: zodResolver(invoiceFormSchema),
        defaultValues: { billing_profile_id: sp.get("customer") ?? "", project_id: sp.get("project"), issue_date: todayIso(), due_date: "", coupon_id: NONE, notes: "", payment_instructions: "", lines: [{ ...emptyLine, tax_rate_id: null }] },
    });
    const lines = useFieldArray({ control: form.control, name: "lines" });
    const watched = useWatch({ control: form.control });
    const profileId = watched.billing_profile_id;
    const profile = useBillingProfile(profileId || undefined);
    /** New invoice started from a proposal (03): its lines prefill the form and the invoice keeps the link. */
    const [source, setSource] = useState<InvoiceProposalSource | null>(null);
    const currency = existing.data?.currency ?? source?.currency ?? profile.data?.currency ?? "EUR";
    const pickSource = (p: InvoiceProposalSource | null) => {
        setSource(p);
        if (!p) return;
        if (p.project_id && !form.getValues("project_id")) form.setValue("project_id", p.project_id);
        if (p.lines.length) {
            form.setValue("lines", p.lines.map((l) => ({
                product_id: l.product_id ?? null, price_id: null, description: l.description, quantity: String(Number(l.quantity)), unit_amount: String(l.unit_amount),
                discount_amount: Number(l.discount_amount) ? String(l.discount_amount) : "", tax_rate_id: l.tax_rate_id ?? null,
            })), { shouldValidate: true });
        }
    };

    // Default tax rate on the first empty line once rates load.
    useEffect(() => {
        if (!id && defaultRate && form.getValues("lines.0.tax_rate_id") === null) form.setValue("lines.0.tax_rate_id", defaultRate.id);
    }, [defaultRate, id, form]);

    // Load the draft into the form once per invoice: refetches after an autosave must not overwrite what is being typed.
    const loadedId = useRef<string | null>(null);
    useEffect(() => {
        const inv = existing.data;
        if (!inv || loadedId.current === inv.id) return;
        loadedId.current = inv.id;
        form.reset(toForm(inv));
    }, [existing.data, form]);

    /** Saved lines that bill time entries (18 §7): removing one puts its entries back in Time → Ready to invoice. */
    const timeEntries = useMemo(() => new Map((existing.data?.line_items ?? []).filter((l) => l.id && l._count?.time_entries).map((l) => [l.id as string, l._count?.time_entries ?? 0])), [existing.data]);

    const totals = useMemo(() => {
        const per = (watched.lines ?? []).map((l) => lineTotals(l as InvoiceFormValues["lines"][number], rates));
        const subtotal = per.reduce((a, x) => a + x.net, 0);
        const coupon = coupons.find((c) => c.id === watched.coupon_id);
        const discount = coupon ? (coupon.type === "PERCENTAGE" ? (subtotal * Number(coupon.value)) / 100 : Math.min(Number(coupon.value), subtotal)) : 0;
        const factor = subtotal ? 1 - discount / subtotal : 1;
        const tax = per.reduce((a, x) => a + x.tax * factor, 0);
        return { per, subtotal, discount, tax, total: subtotal - discount + tax };
    }, [watched.lines, watched.coupon_id, rates, coupons]);

    /** Catalog item → description, price in the invoice currency and default tax; "Custom line" keeps what was typed. */
    const pickProduct = (index: number, p: Product | null) => {
        const opts = { shouldDirty: true, shouldValidate: true };
        form.setValue(`lines.${index}.product_id`, p?.id ?? null, opts);
        if (!p) { form.setValue(`lines.${index}.price_id`, null, opts); return; }
        const fill = catalogLinePrefill(p, currency);
        form.setValue(`lines.${index}.description`, fill.name, opts);
        form.setValue(`lines.${index}.price_id`, fill.price_id, opts);
        if (fill.unit_price !== null) form.setValue(`lines.${index}.unit_amount`, fill.unit_price, opts);
        if (fill.tax_rate_id) form.setValue(`lines.${index}.tax_rate_id`, fill.tax_rate_id, opts);
    };

    const toDto = (v: InvoiceFormValues): InvoiceInput => ({
            billing_profile_id: v.billing_profile_id, project_id: v.project_id || null,
            ...(!id && source && { proposal_id: source.id, proposal_version_id: source.version_id, currency: source.currency }), issue_date: v.issue_date || null, due_date: v.due_date || null,
            coupon_id: v.coupon_id && v.coupon_id !== NONE ? v.coupon_id : null, notes: v.notes || null, payment_instructions: v.payment_instructions || null,
            lines: v.lines.map((l) => ({
                ...(l.id && { id: l.id, adjustment_amount: l.adjustment_amount || "0", adjustment_reason: l.adjustment_reason ?? null }),
                product_id: l.product_id || null, price_id: l.price_id || null, description: l.description, quantity: l.quantity, unit_amount: l.unit_amount, discount_amount: l.discount_amount || "0", tax_rate_id: l.tax_rate_id || null, tax_percent: l.tax_rate_id ? null : "0",
            })),
    });
    // Edit mode: autosave the draft (the customer cannot change once the draft exists).
    const editable = !!id && existing.data?.status === "DRAFT";
    const autosave = useFormAutosave(form, (v) => {
        const { billing_profile_id: _b, ...rest } = toDto(v);
        return update.mutateAsync({ id: id as string, ...rest });
    }, { enabled: editable });
    // Add time entries (18 §7): save pending edits first, then reload the form from the draft the API returns so the next
    // autosave includes the new lines (and does not remove them again).
    const perms = usePermissions();
    const canAddTime = editable && perms.can("finance.invoices.update") && perms.can("time.entries.read_all") && perms.moduleEnabled("TIME_TRACKING");
    const [addTimeOpen, setAddTimeOpen] = useState(false);
    const openAddTime = async () => { if (await autosave.flushNow()) setAddTimeOpen(true); };
    const timeAdded = (inv: InvoiceDetail) => form.reset(toForm(inv));

    const submit = form.handleSubmit((v) => {
        if (id) { autosave.flush(); navigate(Routes.billing.invoice(id)); return; }
        create.mutate(toDto(v), { onSuccess: (inv) => navigate(Routes.billing.invoice(inv.id)) });
    });

    if (id && existing.isPending) return <PageSkeleton />;
    if (id && existing.error) return <Page><ErrorState error={existing.error} onRetry={() => existing.refetch()} /></Page>;
    if (existing.data && existing.data.status !== "DRAFT") {
        return <Page><ErrorState error={new Error("Only draft invoices can be edited. Issue a credit note or duplicate the invoice instead.")} /></Page>;
    }

    return (
        <Page width="wide">
            <PageHeader title={id ? "Edit draft invoice" : "New invoice"} back={{ to: id ? Routes.billing.invoice(id) : Routes.billing.invoices, label: id ? "Invoice" : "Invoices" }} description={id ? "Changes save automatically. Drafts get their number when they are approved or sent." : "Drafts get their number when they are approved or sent."} meta={id ? <SaveStatus state={autosave} /> : undefined} />
            <Form {...form}>
                <form onSubmit={submit} className="space-y-6">
                    <Section title="Customer">
                        <div className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
                            <FormField control={form.control} name="billing_profile_id" render={({ field }) => (
                                <FormItem className="sm:col-span-2">
                                    <FormLabel>Customer</FormLabel>
                                    <BillingProfilePicker value={field.value} onChange={(v) => { field.onChange(v ?? ""); setSource(null); if (v !== field.value) form.setValue("project_id", null); }} disabled={!!id} />
                                    <FormMessage />
                                </FormItem>
                            )} />
                            {!id && (
                                <div className="space-y-2 sm:col-span-2 lg:col-span-4">
                                    <Label>From proposal</Label>
                                    <ProposalSourceSelect billingProfileId={profileId || undefined} value={source?.id ?? null} onChange={pickSource} />
                                    {source && (
                                        <p className="text-xs text-muted-foreground">
                                            Lines filled from {source.number}. Edit them freely; the invoice stays linked to the proposal.
                                            {source.invoiced > 0 && <span className="text-warning"> This proposal already has {source.invoiced} invoice{source.invoiced > 1 ? "s" : ""}.</span>}
                                            {source.lines.some((l) => l.is_recurring) && " Recurring items are better billed with a subscription."}
                                        </p>
                                    )}
                                </div>
                            )}
                            <FormField control={form.control} name="project_id" render={({ field }) => (
                                <FormItem className="sm:col-span-2">
                                    <FormLabel>Project</FormLabel>
                                    <ProjectPicker value={field.value} onChange={field.onChange} companyId={profile.data?.company_id} />
                                    {profile.data && <p className="text-xs text-muted-foreground">Projects of {profile.data.company?.name ?? profile.data.legal_name}</p>}
                                </FormItem>
                            )} />
                            <FormField control={form.control} name="issue_date" render={({ field }) => (
                                <FormItem><FormLabel>Issue date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="due_date" render={({ field }) => (
                                <FormItem><FormLabel>Due date</FormLabel><FormControl><Input type="date" {...field} placeholder="From payment terms" /></FormControl>
                                    <p className="text-xs text-muted-foreground">Empty = issue date + {profile.data?.payment_terms_days ?? 14} days</p><FormMessage /></FormItem>
                            )} />
                            <div>
                                <div className="text-xs text-muted-foreground">Currency</div>
                                <div className="mt-2 text-[13px] text-foreground">{currency}</div>
                            </div>
                            <FormField control={form.control} name="coupon_id" render={({ field }) => (
                                <FormItem><FormLabel>Discount</FormLabel>
                                    <Select value={field.value ?? NONE} onValueChange={field.onChange}>
                                        <FormControl><SelectTrigger aria-label="Discount"><SelectValue /></SelectTrigger></FormControl>
                                        <SelectContent>
                                            <SelectItem value={NONE}>No discount</SelectItem>
                                            {coupons.map((c) => <SelectItem key={c.id} value={c.id}>{c.name} ({c.type === "PERCENTAGE" ? `${Number(c.value)}%` : formatMoney(c.value, c.currency ?? currency)})</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </FormItem>
                            )} />
                            {profile.data?.reverse_charge && <p className="text-xs text-warning sm:col-span-4">Reverse charge customer: lines are invoiced without VAT.</p>}
                        </div>
                    </Section>

                    <Section title="Line items" actions={
                        <div className="flex items-center gap-2">
                            {canAddTime && <Button type="button" variant="outline" size="sm" onClick={() => void openAddTime()}><Clock /> Add time entries</Button>}
                            <Button type="button" variant="outline" size="sm" onClick={() => lines.append({ ...emptyLine, tax_rate_id: defaultRate?.id ?? null })}><Plus /> Add line</Button>
                        </div>
                    }>
                        <div className="space-y-2">
                            {lines.fields.map((f, i) => {
                                const row = watched.lines?.[i];
                                const billed = timeEntries.get(row?.id ?? "");
                                const adjustment = Number(row?.adjustment_amount || 0);
                                const numField = (name: "quantity" | "unit_amount" | "discount_amount", label: string, placeholder?: string) => (
                                    <FormField control={form.control} name={`lines.${i}.${name}`} render={({ field }) => (
                                        <FormItem className="min-w-0 space-y-1"><FormLabel className="text-xs font-normal text-muted-foreground">{label}</FormLabel><FormControl><Input inputMode="decimal" placeholder={placeholder} className="text-right" {...field} /></FormControl><FormMessage /></FormItem>
                                    )} />
                                );
                                return (
                                    <LineItemCard
                                        key={f.id}
                                        removeLabel={`Remove line ${i + 1}`}
                                        onRemove={lines.fields.length > 1 ? () => lines.remove(i) : undefined}
                                        net={formatMoney(totals.per[i]?.net ?? 0, currency)}
                                        title={
                                            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                                                {canPickCatalog && <CatalogItemPicker className="sm:w-56 sm:shrink-0" value={row?.product_id ?? null} onPick={(p) => pickProduct(i, p)} currency={currency} ariaLabel={`Catalog item of line ${i + 1}`} />}
                                                <FormField control={form.control} name={`lines.${i}.description`} render={({ field }) => (
                                                    <FormItem className="min-w-0 flex-1 space-y-1"><FormControl><Input aria-label={`Description of line ${i + 1}`} placeholder="What is billed" {...field} /></FormControl>
                                                        {!!billed && <p className="text-xs text-muted-foreground">Bills {billed} time entries. Removing the line puts them back in Ready to invoice.</p>}
                                                        {!!adjustment && <p className="text-xs text-muted-foreground">{adjustment < 0 ? "Write-off" : "Write-up"} {formatMoney(adjustment, currency)} included in the net{row?.adjustment_reason ? `: ${row.adjustment_reason}` : ""}.</p>}
                                                        <FormMessage /></FormItem>
                                                )} />
                                            </div>
                                        }
                                    >
                                        {numField("quantity", "Qty")}
                                        {numField("unit_amount", "Unit price")}
                                        {numField("discount_amount", "Discount", "0")}
                                        <FormField control={form.control} name={`lines.${i}.tax_rate_id`} render={({ field }) => (
                                            <FormItem className="col-span-2 min-w-0 space-y-1"><FormLabel className="text-xs font-normal text-muted-foreground">Tax</FormLabel><TaxRateSelect value={field.value} onChange={field.onChange} ariaLabel={`Tax of line ${i + 1}`} /></FormItem>
                                        )} />
                                    </LineItemCard>
                                );
                            })}
                            {form.formState.errors.lines?.root && <p className="text-xs text-danger">{form.formState.errors.lines.root.message}</p>}
                        </div>
                        <div className="ml-auto w-full max-w-xs space-y-1 rounded-lg border border-border bg-card p-4 text-[13px]">
                            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="tabular">{formatMoney(totals.subtotal, currency)}</span></div>
                            {totals.discount > 0 && <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span className="tabular">−{formatMoney(totals.discount, currency)}</span></div>}
                            <div className="flex justify-between"><span className="text-muted-foreground">Tax</span><span className="tabular">{formatMoney(totals.tax, currency)}</span></div>
                            <div className="flex justify-between border-t border-border pt-2 font-medium text-foreground"><span>Total</span><span className="tabular">{formatMoney(totals.total, currency)}</span></div>
                        </div>
                    </Section>

                    <Section title="Notes">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField control={form.control} name="notes" render={({ field }) => (
                                <FormItem><FormLabel>Notes to the customer</FormLabel><FormControl><Textarea rows={3} {...field} /></FormControl></FormItem>
                            )} />
                            <FormField control={form.control} name="payment_instructions" render={({ field }) => (
                                <FormItem><FormLabel>Payment instructions</FormLabel><FormControl><Textarea rows={3} placeholder="IBAN, reference to quote…" {...field} /></FormControl></FormItem>
                            )} />
                        </div>
                    </Section>
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        {id ? (
                            <Button type="submit" variant="outline">Done</Button>
                        ) : (
                            <>
                                <Button type="button" variant="ghost" onClick={() => navigate(-1)} disabled={create.isPending}>Cancel</Button>
                                <Button type="submit" loading={create.isPending}>Create draft</Button>
                            </>
                        )}
                    </div>
                </form>
            </Form>
            {canAddTime && existing.data && <AddTimeToInvoiceDialog open={addTimeOpen} onOpenChange={setAddTimeOpen} invoice={existing.data} onAdded={timeAdded} />}
        </Page>
    );
}
