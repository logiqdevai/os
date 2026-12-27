import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useCompanyBillingProfile, useCreateInvoiceFromTime, useInvoices } from "@/features/billing/hooks/use-billing";
import type { InvoiceFromTimeInput } from "@/features/billing/interfaces/billing.interfaces";
import type { UnbilledProject } from "@/features/time/reports/interfaces/reports.interfaces";
import { usePermissions } from "@/hooks/use-permission";
import { formatMinutes, formatMoney } from "@/lib/format";

const NEW = "__new";
const GROUPS: { value: InvoiceFromTimeInput["group_by"]; label: string }[] = [
    { value: "project", label: "One line per project" },
    { value: "activity", label: "One line per project and activity" },
    { value: "entry", label: "One line per time entry" },
];

/**
 * "Create invoice" from /time/unbilled: bills the chosen projects' approved time of one customer on a new draft or on
 * one of the customer's drafts, then opens the invoice. Entries become "invoiced"; removing the line or deleting the
 * draft puts them back here.
 * @perm finance.invoices.create + time.entries.read_all (add to a draft: + finance.invoices.update)
 * @api GET /finance/billing-profiles/:companyId · GET /finance/invoices?status=DRAFT · POST /finance/invoices/from-time
 * @mcp finance_invoices_create_from_time · @audit finance.invoice.time_added, time.entries.invoiced
 */
export function CreateInvoiceFromTimeDialog({ open, onOpenChange, customer, projects, currency }: {
    open: boolean; onOpenChange: (o: boolean) => void; customer: { id: string; name: string }; projects: UnbilledProject[]; currency: string;
}) {
    const navigate = useNavigate();
    const { can } = usePermissions();
    const canAddToDraft = can("finance.invoices.update");
    const profile = useCompanyBillingProfile(customer.id, open);
    const drafts = useInvoices({ billing_profile_id: profile.data?.id, status: "DRAFT", limit: 50 }, open && canAddToDraft && !!profile.data);
    const create = useCreateInvoiceFromTime();
    const [target, setTarget] = useState(NEW);
    const [groupBy, setGroupBy] = useState<InvoiceFromTimeInput["group_by"]>("project");
    useEffect(() => { if (open) { setTarget(NEW); setGroupBy("project"); } }, [open]);

    const entryIds = projects.flatMap((p) => p.entry_ids);
    const minutes = projects.reduce((s, p) => s + p.billable_minutes, 0);
    const amount = projects.every((p) => p.amount !== undefined) ? projects.reduce((s, p) => s + (p.amount ?? 0), 0) : undefined;
    const missingRate = projects.reduce((s, p) => s + p.missing_rate, 0);
    const draftOptions = canAddToDraft && profile.data ? (drafts.data?.data ?? []) : [];

    const submit = () => {
        if (!profile.data) return;
        create.mutate(
            { entry_ids: entryIds, group_by: groupBy, ...(target === NEW ? { billing_profile_id: profile.data.id } : { invoice_id: target }) },
            { onSuccess: (inv) => { onOpenChange(false); navigate(`/billing/invoices/${inv.id}`); } },
        );
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Invoice time for {customer.name}</DialogTitle>
                    <DialogDescription>
                        {entryIds.length} entries · {formatMinutes(minutes)}{amount !== undefined ? ` · ${formatMoney(amount, currency)}` : ""} from {projects.length} project{projects.length === 1 ? "" : "s"}.
                        The lines use the billing rates saved when the time was approved.
                    </DialogDescription>
                </DialogHeader>
                {profile.isLoading ? <Skeleton className="h-24 w-full" /> : !profile.data ? (
                    <div className="rounded-md border border-border bg-warning-soft p-3 text-[13px] text-foreground">
                        {customer.name} has no billing profile yet.{" "}
                        {can("finance.billing_profiles.manage") ? <Link to="/billing/customers" className="font-medium text-primary underline-offset-2 hover:underline">Add one under Customer billing</Link> : "Ask someone in finance to add one."}
                    </div>
                ) : (
                    <div className="space-y-4">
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
                            <Select value={groupBy} onValueChange={(v) => setGroupBy(v as InvoiceFromTimeInput["group_by"])}>
                                <SelectTrigger id="time-invoice-group"><SelectValue /></SelectTrigger>
                                <SelectContent>{GROUPS.map((g) => <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>)}</SelectContent>
                            </Select>
                            <p className="text-xs text-muted-foreground">Time at different rates always goes on separate lines.</p>
                        </div>
                        {missingRate > 0 && (
                            <p className="flex items-start gap-1.5 text-xs text-warning"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {missingRate} entries have no billing rate. Their line gets a price of 0; change it on the draft.</p>
                        )}
                    </div>
                )}
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={create.isPending}>Cancel</Button>
                    <Button onClick={submit} disabled={!profile.data || !entryIds.length} loading={create.isPending}>{target === NEW ? "Create draft" : "Add to draft"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
