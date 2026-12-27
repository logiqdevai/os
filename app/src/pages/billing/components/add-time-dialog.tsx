import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { InvoiceTimeGroupOptions } from "@/config/constants/dropdowns/billing/billing.options";
import { useAddTimeToInvoice } from "@/features/billing/hooks/use-billing";
import type { InvoiceDetail, InvoiceTimeGroupBy } from "@/features/billing/interfaces/billing.interfaces";
import { useUnbilledEntries } from "@/features/time/reports/hooks/use-reports";
import type { UnbilledEntry } from "@/features/time/reports/interfaces/reports.interfaces";
import { formatMinutes, formatMoney } from "@/lib/format";
import { summarizeEntries } from "@/features/time/reports/utils/unbilled-entries.utils";
import { UnbilledEntryPicker } from "@/pages/time/components/unbilled-entry-picker";

/**
 * Draft invoice editor → "Add time entries": the customer's approved, billable, uninvoiced time (18), picked one by one
 * (grouped by project and person), appended to the draft as new lines and marked invoiced. Removing such a line or deleting
 * the draft puts the entries back in Time → Ready to invoice.
 * @perm finance.invoices.update + time.entries.read_all (TIME_TRACKING module on) · draft only
 * @api GET /time/unbilled/entries?company_id · POST /finance/invoices/:id/time
 * @mcp time_unbilled_entries_list, finance_invoices_add_time · @audit finance.invoice.time_added, time.entries.invoiced
 */
export function AddTimeToInvoiceDialog({ open, onOpenChange, invoice, onAdded }: {
    open: boolean; onOpenChange: (o: boolean) => void; invoice: InvoiceDetail; onAdded: (inv: InvoiceDetail) => void;
}) {
    const entries = useUnbilledEntries({ company_id: invoice.company_id }, open);
    const add = useAddTimeToInvoice();
    const [groupBy, setGroupBy] = useState<InvoiceTimeGroupBy>("project");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    useEffect(() => { if (open) { setGroupBy("project"); setSelected(new Set()); } }, [open]);

    const currency = invoice.currency;
    const disabledReason = (e: UnbilledEntry) => (!e.project ? "Not on a project" : e.currency && e.currency !== currency ? `Priced in ${e.currency}, the invoice is in ${currency}` : null);
    const list = entries.data ?? [];
    const sum = summarizeEntries(list, selected);
    const submit = () => {
        if (!sum.count) return;
        add.mutate({ id: invoice.id, entry_ids: sum.picked.map((e) => e.id), group_by: groupBy }, { onSuccess: (inv) => { onAdded(inv); onOpenChange(false); } });
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !add.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Add time entries</DialogTitle>
                    <DialogDescription>
                        Approved billable time of {invoice.billing_profile.legal_name} that is not on an invoice yet. {sum.count} selected · {formatMinutes(sum.minutes)}
                        {sum.amount !== undefined ? ` · ${formatMoney(sum.amount, currency)}` : ""}.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="space-y-1.5 sm:max-w-xs">
                        <Label htmlFor="add-time-group">Invoice lines</Label>
                        <Select value={groupBy} onValueChange={(v) => setGroupBy(v as InvoiceTimeGroupBy)}>
                            <SelectTrigger id="add-time-group"><SelectValue /></SelectTrigger>
                            <SelectContent>{InvoiceTimeGroupOptions.map((g) => <SelectItem key={g.id} value={g.id}>{g.label}</SelectItem>)}</SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">The lines use the billing rates saved when the time was approved. Different rates always get separate lines.</p>
                    </div>
                    {entries.isLoading ? <Skeleton className="h-40 w-full" /> : entries.error ? <ErrorState error={entries.error} onRetry={() => entries.refetch()} /> : !list.length ? (
                        <p className="text-[13px] text-muted-foreground">No approved billable time of this customer is waiting to be invoiced.</p>
                    ) : (
                        <UnbilledEntryPicker entries={list} selected={selected} onChange={setSelected} currency={currency} disabledReason={disabledReason} />
                    )}
                    {sum.missingRate > 0 && (
                        <p className="flex items-start gap-1.5 text-xs text-warning"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {sum.missingRate} selected entries have no billing rate. Their line gets a price of 0; change it after adding.</p>
                    )}
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={add.isPending}>Cancel</Button>
                    <Button onClick={submit} disabled={!sum.count} loading={add.isPending}>Add {sum.count ? `${sum.count} ` : ""}to draft</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
