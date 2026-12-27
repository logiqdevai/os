import { useState } from "react";
import { AlertTriangle, Receipt } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { useListParams } from "@/hooks/use-list-params";
import { usePermissions } from "@/hooks/use-permission";
import { useUnbilled } from "@/features/time/reports/hooks/use-reports";
import type { UnbilledProject, UnbilledReport } from "@/features/time/reports/interfaces/reports.interfaces";
import { formatDate, formatMinutes, formatMoney } from "@/lib/format";
import { Panel } from "@/pages/people/components/person";
import { CreateInvoiceFromTimeDialog } from "./create-invoice-dialog";

type Group = UnbilledReport["groups"][number];
const projectKey = (p: UnbilledProject) => p.project?.id ?? "none";

/**
 * /time/unbilled — approved, billable, uninvoiced time grouped by customer and project. Tick projects of a customer and
 * "Create invoice": the dialog lists their entries one by one (ticked projects preselected) to bill on a new draft or a
 * customer draft in Billing; Time Tracking itself never creates invoices.
 * @perm time.entries.read_all · "Create invoice": finance.invoices.create (existing draft: finance.invoices.update)
 * @api GET /time/unbilled · GET /time/unbilled/entries · POST /finance/invoices/from-time · POST /finance/invoices/:id/time
 * @mcp time_unbilled_list, time_unbilled_entries_list, finance_invoices_create_from_time, finance_invoices_add_time
 */
export default function UnbilledPage() {
    const { filters, setFilter } = useListParams();
    const { can, moduleEnabled } = usePermissions();
    const canInvoice = can("finance.invoices.create") && moduleEnabled("FINANCE");
    const q = useUnbilled({ ...(filters.to && { to: filters.to }) });
    const d = q.data;
    const currency = d?.totals.currency ?? "EUR";
    return (
        <Page>
            <PageHeader
                title="Ready to invoice"
                description={canInvoice ? "Approved billable time that is not on an invoice yet. Choose projects or single entries and create an invoice." : "Approved billable time that is not on an invoice yet."}
                actions={<Input type="date" value={filters.to ?? ""} onChange={(e) => setFilter("to", e.target.value)} className="h-8 w-full sm:w-44" aria-label="Up to date" />}
            />
            {q.isLoading ? <ListSkeleton /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !d?.groups.length ? (
                <EmptyState card icon={Receipt} title="Nothing to invoice" description="All approved billable time is invoiced." />
            ) : (
                <div className="space-y-4">
                    <StatGrid>
                        <StatCard label="Billable time" value={formatMinutes(d.totals.billable_minutes)} hint={`${d.totals.entries} entries`} />
                        {d.totals.amount !== undefined && <StatCard label="Value" value={formatMoney(d.totals.amount, currency)} tone="success" />}
                        <StatCard label="Awaiting approval" value={formatMinutes(d.awaiting_approval.billable_minutes)} hint={`${d.awaiting_approval.entries} entries`} tone="info" />
                        <StatCard label="Without a rate" value={d.totals.missing_rate} tone={d.totals.missing_rate ? "warning" : "default"} hint="entries valued at 0" />
                    </StatGrid>
                    {d.groups.map((g) => <CustomerPanel key={g.customer?.id ?? "none"} group={g} currency={currency} canInvoice={canInvoice} to={filters.to || undefined} />)}
                </div>
            )}
        </Page>
    );
}

function CustomerPanel({ group: g, currency, canInvoice, to }: { group: Group; currency: string; canInvoice: boolean; to?: string }) {
    const billable = canInvoice && !!g.customer;
    const invoiceable = g.projects.filter((p) => !!p.project);
    const [selected, setSelected] = useState<Set<string>>(() => new Set(invoiceable.map(projectKey)));
    const [open, setOpen] = useState(false);
    const chosen = invoiceable.filter((p) => selected.has(projectKey(p)));
    const toggle = (key: string, on: boolean) => setSelected((s) => { const n = new Set(s); if (on) n.add(key); else n.delete(key); return n; });
    return (
        <Panel
            title={g.customer?.name ?? "No customer"}
            actions={
                <div className="flex items-center gap-3">
                    <span className="text-xs tabular text-muted-foreground">{formatMinutes(g.billable_minutes)}{g.amount !== undefined ? ` · ${formatMoney(g.amount, currency)}` : ""}</span>
                    {billable && <Button size="sm" variant="outline" disabled={!invoiceable.length} onClick={() => setOpen(true)}><Receipt /> Create invoice</Button>}
                </div>
            }
        >
            {canInvoice && !g.customer && <p className="mb-2 text-xs text-muted-foreground">Time without a customer project cannot be invoiced. Move it to a customer project first.</p>}
            <ul className="divide-y divide-border">
                {g.projects.map((pr) => {
                    const key = projectKey(pr);
                    const selectable = billable && !!pr.project;
                    return (
                        <li key={key} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                            <div className="flex min-w-0 items-center gap-3">
                                {selectable && <Checkbox checked={selected.has(key)} onCheckedChange={(v) => toggle(key, v === true)} aria-label={`Invoice ${pr.project?.name}`} />}
                                <div className="min-w-0">
                                    <div className="truncate text-[13px] text-foreground">{pr.project?.name ?? "No project"}</div>
                                    <div className="text-xs text-muted-foreground tabular">{pr.entries} entries · {formatDate(pr.oldest_date, "d MMM")} – {formatDate(pr.newest_date, "d MMM yyyy")}</div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                {!!pr.missing_rate && <Badge variant="warning"><AlertTriangle className="size-3" /> {pr.missing_rate} without rate</Badge>}
                                <span className="tabular text-[13px] text-foreground">{formatMinutes(pr.billable_minutes)}</span>
                                {pr.amount !== undefined && <span className="w-24 text-right tabular text-[13px] font-medium text-foreground">{formatMoney(pr.amount, pr.currency ?? currency)}</span>}
                            </div>
                        </li>
                    );
                })}
            </ul>
            {billable && g.customer && <CreateInvoiceFromTimeDialog open={open} onOpenChange={setOpen} customer={g.customer} projectIds={chosen.map((p) => p.project?.id ?? "")} to={to} />}
        </Panel>
    );
}
