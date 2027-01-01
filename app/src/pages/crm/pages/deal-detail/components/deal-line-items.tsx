import { useEffect, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Package, Pencil, Plus } from "lucide-react";
import { LineItemCard } from "@/components/ui/line-item-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/states";
import { usePermissions } from "@/hooks/use-permission";
import { SaveStatus } from "@/components/ui/save-status";
import { useFormAutosave } from "@/hooks/use-autosave";
import { formatNumber } from "@/lib/format";
import { useReplaceLineItems } from "@/features/crm/deals/hooks/use-deals";
import { lineItemsSchema, type LineItemsValues } from "@/features/crm/deals/validation-schemas/deals.schema";
import type { DealDetail } from "@/features/crm/deals/interfaces/deals.interfaces";
import { Money } from "@/components/crm/crm-ui";
import { CatalogItemPicker, TaxPercentSelect } from "@/components/billing/line-item-pickers";
import { catalogLinePrefill, useCanPickCatalog, useLineItemTaxRates } from "@/features/billing/hooks/use-line-item-options";
import type { Product } from "@/features/billing/interfaces/billing.interfaces";

const num = (v: string | undefined) => (v ? Number(v) : 0);
/** Display-only estimate while editing; the saved amounts always come from the API. */
const lineNet = (i: LineItemsValues["items"][number]) => num(i.quantity) * num(i.unit_price) * (1 - num(i.discount_percent) / 100);

/**
 * Deal line items (mockup `deal-products`, 02 §10). Totals are computed by the API.
 * @perm view crm.financials.read · edit crm.deals.update + crm.financials.read · discount above policy crm.deals.approve_discount
 * Lines can come from the product / service catalog and take their tax from the organization's tax rates (shared
 * pickers of `components/billing/line-item-pickers`); custom lines stay possible.
 * @api PUT /crm/deals/:id/line-items · GET /finance/products · GET /finance/tax-rates
 */
export function DealLineItems({ deal }: { deal: DealDetail }) {
    const p = usePermissions();
    const canEdit = p.can("crm.deals.update") && p.can("crm.financials.read");
    const save = useReplaceLineItems();
    const toPayload = (v: LineItemsValues) => ({
        id: deal.id,
        discount_percent: num(v.discount_percent),
        items: v.items.map((i) => ({ product_id: i.product_id ?? undefined, name: i.name, quantity: num(i.quantity), unit_price: num(i.unit_price), discount_percent: i.discount_percent ? num(i.discount_percent) : undefined, tax_percent: i.tax_percent ? num(i.tax_percent) : undefined, is_recurring: i.is_recurring, billing_frequency: i.is_recurring ? i.billing_frequency ?? "monthly" : undefined })),
    });
    const [editing, setEditing] = useState(false);
    const form = useForm<LineItemsValues>({ resolver: zodResolver(lineItemsSchema), defaultValues: { items: [], discount_percent: "" } });
    const items = useFieldArray({ control: form.control, name: "items" });
    const { defaultRate } = useLineItemTaxRates();
    const canPickCatalog = useCanPickCatalog();
    /** Catalog item → name, price in the deal currency, default tax and recurring; "Custom line" keeps what was typed. */
    const pickProduct = (i: number, p: Product | null) => {
        const opts = { shouldDirty: true, shouldValidate: true };
        form.setValue(`items.${i}.product_id`, p?.id ?? null, opts);
        if (!p) return;
        const fill = catalogLinePrefill(p, deal.currency);
        form.setValue(`items.${i}.name`, fill.name, opts);
        if (fill.unit_price !== null) form.setValue(`items.${i}.unit_price`, fill.unit_price, opts);
        if (fill.tax_percent !== null) form.setValue(`items.${i}.tax_percent`, fill.tax_percent, opts);
        form.setValue(`items.${i}.is_recurring`, fill.is_recurring, opts);
    };

    useEffect(() => {
        if (!editing) return;
        form.reset({
            discount_percent: Number(deal.discount_percent ?? 0) ? String(Number(deal.discount_percent)) : "",
            items: deal.line_items.map((li) => ({
                product_id: li.product_id,
                name: li.name,
                quantity: String(Number(li.quantity)),
                unit_price: String(Number(li.unit_price)),
                discount_percent: li.discount_percent ? String(Number(li.discount_percent)) : "",
                tax_percent: li.tax_percent ? String(Number(li.tax_percent)) : "",
                is_recurring: li.is_recurring,
                billing_frequency: li.billing_frequency ?? undefined,
            })),
        });
        // Reset only when the editor opens: refetches after each autosave must not overwrite what is being typed.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editing]);

    // Autosave: every valid change replaces the line items (invalid rows keep their inline errors and are not sent).
    const autosave = useFormAutosave(form, (v) => save.mutateAsync(toPayload(v)), { enabled: editing });
    // Done: invalid rows show their errors and keep the editor open; otherwise wait for the last save, then close.
    const [closing, setClosing] = useState(false);
    const done = async () => {
        if (!(await form.trigger())) return;
        setClosing(true);
        const ok = !form.formState.isDirty || (await autosave.flushNow());
        setClosing(false);
        if (ok) setEditing(false);
    };

    if (deal.financials_hidden) return <EmptyState compact title="Amounts are hidden" description="You need the CRM financials permission to see line items." />;


    if (editing) {
        const watched = form.watch("items");
        const preview = watched.reduce((n, i) => n + lineNet(i), 0) * (1 - num(form.watch("discount_percent")) / 100);
        return (
            <Form {...form}>
                <form onSubmit={(e) => { e.preventDefault(); autosave.flush(); }} className="space-y-2">
                    {items.fields.map((f, i) => {
                        const row = watched[i];
                        const numField = (name: "quantity" | "unit_price" | "discount_percent", label: string, placeholder?: string) => (
                            <FormField control={form.control} name={`items.${i}.${name}`} render={({ field }) => (
                                <FormItem className="min-w-0 space-y-1"><FormLabel className="text-xs font-normal text-muted-foreground">{label}</FormLabel><FormControl><Input inputMode="decimal" placeholder={placeholder} className="text-right" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                        );
                        return (
                            <LineItemCard
                                key={f.id}
                                removeLabel="Remove item"
                                onRemove={() => items.remove(i)}
                                title={
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                                        {canPickCatalog && <CatalogItemPicker className="sm:w-56 sm:shrink-0" value={row?.product_id ?? null} onPick={(p) => pickProduct(i, p)} currency={deal.currency} ariaLabel={`Catalog item of line ${i + 1}`} />}
                                        <FormField control={form.control} name={`items.${i}.name`} render={({ field }) => (
                                            <FormItem className="min-w-0 flex-1 space-y-1"><FormControl><Input aria-label="Item name" placeholder="Item, e.g. Design sprint" {...field} /></FormControl><FormMessage /></FormItem>
                                        )} />
                                    </div>
                                }
                                options={<FormField control={form.control} name={`items.${i}.is_recurring`} render={({ field }) => (
                                    <label className="flex items-center gap-2"><Checkbox checked={field.value} onCheckedChange={(c) => field.onChange(!!c)} /> Recurring (monthly)</label>
                                )} />}
                                net={<Money value={row ? lineNet(row) : 0} currency={deal.currency} />}
                            >
                                {numField("quantity", "Qty")}
                                {numField("unit_price", "Unit price")}
                                {numField("discount_percent", "Disc. %", "0")}
                                <FormField control={form.control} name={`items.${i}.tax_percent`} render={({ field }) => (
                                    <FormItem className="col-span-2 min-w-0 space-y-1"><FormLabel className="text-xs font-normal text-muted-foreground">Tax</FormLabel><TaxPercentSelect value={field.value} onChange={field.onChange} ariaLabel={`Tax of line ${i + 1}`} /><FormMessage /></FormItem>
                                )} />
                            </LineItemCard>
                        );
                    })}
                    <Button type="button" variant="outline" size="sm" onClick={() => items.append({ product_id: null, name: "", quantity: "1", unit_price: "0", discount_percent: "", tax_percent: defaultRate ? String(Number(defaultRate.percentage)) : "", is_recurring: false })}><Plus /> Add item</Button>
                    <div className="flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-end sm:justify-between">
                        <FormField control={form.control} name="discount_percent" render={({ field }) => (
                            <FormItem className="sm:w-40"><FormLabel className="text-xs">Order discount %</FormLabel><FormControl><Input inputMode="decimal" {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <div className="text-[13px] text-muted-foreground">Net total ≈ <Money value={preview} currency={deal.currency} className="font-medium text-foreground" /></div>
                    </div>
                    <div className="flex items-center justify-end gap-3">
                        <SaveStatus state={autosave} />
                        <Button type="button" variant="outline" disabled={closing} onClick={() => void done()}>Done</Button>
                    </div>
                </form>
            </Form>
        );
    }

    return (
        <div className="space-y-3">
            {!deal.line_items.length ? (
                <EmptyState compact icon={Package} title="No line items" description="Add services and products; the deal value is then calculated from them." action={canEdit ? <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Plus /> Add line items</Button> : undefined} />
            ) : (
                <>
                    <div className="overflow-x-auto rounded-md border border-border">
                        <Table>
                            <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                    <TableHead className="text-xs">Item</TableHead>
                                    <TableHead className="text-right text-xs">Qty</TableHead>
                                    <TableHead className="hidden text-right text-xs sm:table-cell">Unit</TableHead>
                                    <TableHead className="text-right text-xs">Net</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {deal.line_items.map((li) => (
                                    <TableRow key={li.id}>
                                        <TableCell className="text-[13px]">{li.name}{li.is_recurring && <span className="ml-1 text-xs text-muted-foreground">/ {li.billing_frequency ?? "month"}</span>}</TableCell>
                                        <TableCell className="text-right text-[13px] tabular">{formatNumber(li.quantity, 3)}</TableCell>
                                        <TableCell className="hidden text-right text-[13px] sm:table-cell"><Money value={li.unit_price} currency={deal.currency} /></TableCell>
                                        <TableCell className="text-right text-[13px]"><Money value={li.net_amount} currency={deal.currency} /></TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <dl className="ml-auto grid max-w-xs grid-cols-2 gap-y-1 text-[13px]">
                        <dt className="text-muted-foreground">One-time</dt><dd className="text-right"><Money value={deal.one_time_value} currency={deal.currency} /></dd>
                        <dt className="text-muted-foreground">Recurring</dt><dd className="text-right"><Money value={deal.recurring_value} currency={deal.currency} /></dd>
                        <dt className="text-muted-foreground">Discount</dt><dd className="text-right"><Money value={deal.discount_amount} currency={deal.currency} /></dd>
                        <dt className="text-muted-foreground">Tax</dt><dd className="text-right"><Money value={deal.tax_amount} currency={deal.currency} /></dd>
                        <dt className="font-medium text-foreground">Deal value</dt><dd className="text-right font-medium"><Money value={deal.value} currency={deal.currency} /></dd>
                    </dl>
                    {canEdit && <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil /> Edit line items</Button></div>}
                </>
            )}
        </div>
    );
}
