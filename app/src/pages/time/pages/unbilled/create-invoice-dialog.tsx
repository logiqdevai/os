import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { InvoiceTimeGroupOptions } from "@/config/constants/dropdowns/billing/billing.options";
import { useAddTimeToInvoice, useCompanyBillingProfile, useCreateInvoiceFromTime, useInvoices } from "@/features/billing/hooks/use-billing";
import type { InvoiceDetail, InvoiceTimeGroupBy } from "@/features/billing/interfaces/billing.interfaces";
import { useUnbilledEntries } from "@/features/time/reports/hooks/use-reports";
import type { UnbilledEntry } from "@/features/time/reports/interfaces/reports.interfaces";
import { usePermissions } from "@/hooks/use-permission";
import { formatMinutes, formatMoney } from "@/lib/format";
import { summarizeEntries } from "@/features/time/reports/utils/unbilled-entries.utils";
import { UnbilledEntryPicker } from "@/components/time/unbilled-entry-picker";
import { Routes } from "@/routes/routes";

const NEW = "__new";

/**
 * "Create invoice" from /time/unbilled: lists the customer's approved, billable, uninvoiced entries (the ticked projects'
 * entries preselected) so single entries can be picked, then bills them on a new draft or on one of the customer's
 * drafts and opens the invoice. Entries become "invoiced"; removing the line or deleting the draft puts them back here.
 * @perm finance.invoices.create + time.entries.read_all (add to a draft: finance.invoices.update + time.entries.read_all)
 * @api GET /time/unbilled/entries?company_id · GET /finance/billing-profiles/:companyId · GET /finance/invoices?status=DRAFT
 *      · POST /finance/invoices/from-time (new draft) · POST /finance/invoices/:id/time (existing draft)
 * @mcp time_unbilled_entries_list, finance_invoices_create_from_time, finance_invoices_add_time
 * @audit finance.invoice.time_added, time.entries.invoiced
 */
export function CreateInvoiceFromTimeDialog({ open, onOpenChange, customer, projectIds, to }: {
    open: boolean; onOpenChange: (o: boolean) => void; customer: { id: string; name: string }; projectIds: string[]; to?: string;
}) {
    const navigate = useNavigate();
    const { can } = usePermissions();
    const canAddToDraft = can("finance.invoices.update");
    const profile = useCompanyBillingProfile(customer.id, open);
    const drafts = useInvoices({ billing_profile_id: profile.data?.id, status: "DRAFT", limit: 50 }, open && canAddToDraft && !!profile.data);
    const entries = useUnbilledEntries({ company_id: customer.id, ...(to && { to }) }, open);
    const create = useCreateInvoiceFromTime();
    const addTime = useAddTimeToInvoice();
    const pending = create.isPending || addTime.isPending;
    const [target, setTarget] = useState(NEW);
    const [groupBy, setGroupBy] = useState<InvoiceTimeGroupBy>("project");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [seeded, setSeeded] = useState(false);
    useEffect(() => { if (open) { setTarget(NEW); setGroupBy("project"); setSeeded(false); } }, [open]);
    // Preselect the ticked projects' entries once the list loads.
    useEffect(() => {
        if (!open || seeded || !entries.data) return;
        setSelected(new Set(entries.data.filter((e) => e.project && projectIds.includes(e.project.id)).map((e) => e.id)));
        setSeeded(true);
    }, [open, seeded, entries.data, projectIds]);

    const draftOptions = canAddToDraft && profile.data ? (drafts.data?.data ?? []) : [];
    const draft = draftOptions.find((d) => d.id === target);
    const currency = draft?.currency ?? profile.data?.currency ?? "EUR";
    const disabledReason = (e: UnbilledEntry) => (!e.project ? "Not on a project" : e.currency && e.currency !== currency ? `Priced in ${e.currency}, the invoice is in ${currency}` : null);
    const list = entries.data ?? [];
    const valid = new Set([...selected].filter((sid) => { const e = list.find((x) => x.id === sid); return !!e && !disabledReason(e); }));
    const sum = summarizeEntries(list, valid);

    const done = (inv: InvoiceDetail) => { onOpenChange(false); navigate(Routes.billing.invoice(inv.id)); };
    const submit = () => {
        if (!profile.data || !sum.count) return;
        const entry_ids = sum.picked.map((e) => e.id);
        if (target === NEW) create.mutate({ billing_profile_id: profile.data.id, entry_ids, group_by: groupBy }, { onSuccess: done });
        else addTime.mutate({ id: target, entry_ids, group_by: groupBy }, { onSuccess: done });
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Invoice time for {customer.name}</DialogTitle>
                    <DialogDescription>
                        {sum.count} entries selected · {formatMinutes(sum.minutes)}{sum.amount !== undefined ? ` · ${formatMoney(sum.amount, currency)}` : ""}.
                        The lines use the billing rates saved when the time was approved.
                    </DialogDescription>
                </DialogHeader>
                {profile.isLoading ? <Skeleton className="h-24 w-full" /> : !profile.data ? (
                    <div className="rounded-md border border-border bg-warning-soft p-3 text-[13px] text-foreground">
                        {customer.name} has no billing profile yet.{" "}
                        {can("finance.billing_profiles.manage") ? <Link to={Routes.billing.customers} className="font-medium text-primary underline-offset-2 hover:underline">Add one under Customer billing</Link> : "Ask someone in finance to add one."}
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="time-invoice-target">Put the time on</Label>
                                <Select value={target} onValueChange={setTarget}>
                                    <SelectTrigger id="time-invoice-target"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value={NEW}>A new draft invoice</SelectItem>
                                        {draftOptions.map((d) => <SelectItem key={d.id} value={d.id}>Draft {d.number} ({formatMoney(d.total, d.currency)})</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="time-invoice-group">Invoice lines</Label>
                                <Select value={groupBy} onValueChange={(v) => setGroupBy(v as InvoiceTimeGroupBy)}>
                                    <SelectTrigger id="time-invoice-group"><SelectValue /></SelectTrigger>
                                    <SelectContent>{InvoiceTimeGroupOptions.map((g) => <SelectItem key={g.id} value={g.id}>{g.label}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        </div>
                        <p className="text-xs text-muted-foreground">Time at different rates always goes on separate lines.</p>
                        {entries.isLoading ? <Skeleton className="h-40 w-full" /> : entries.error ? <ErrorState error={entries.error} onRetry={() => entries.refetch()} /> : !list.length ? (
                            <p className="text-[13px] text-muted-foreground">{customer.name} has no approved billable time left to invoice.</p>
                        ) : (
                            <UnbilledEntryPicker entries={list} selected={selected} onChange={setSelected} currency={currency} disabledReason={disabledReason} />
                        )}
                        {sum.missingRate > 0 && (
                            <p className="flex items-start gap-1.5 text-xs text-warning"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {sum.missingRate} selected entries have no billing rate. Their line gets a price of 0; change it on the draft.</p>
                        )}
                    </div>
                )}
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
                    <Button onClick={submit} disabled={!profile.data || !sum.count} loading={pending}>{target === NEW ? "Create draft" : "Add to draft"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
