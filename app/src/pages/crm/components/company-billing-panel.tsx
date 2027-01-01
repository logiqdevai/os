import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KeyValueList } from "@/components/ui/page";
import { usePermissions } from "@/hooks/use-permission";
import { formatMoney } from "@/lib/format";
import { useCompanyBillingProfile } from "@/features/billing/hooks/use-billing";
import { BillingProfileDialog } from "@/components/billing/billing-profile-dialog";
import { Panel } from "@/components/crm/crm-ui";
import { Routes } from "@/routes/routes";

/**
 * Billing (08) on the CRM company page: the company's billing profile, or "Create billing profile" (filled in from the
 * CRM values). @perm VIEW finance.invoices.read · create finance.billing_profiles.manage
 */
export function CompanyBillingPanel({ company }: { company: { id: string; name: string } }) {
    const p = usePermissions();
    const canRead = p.can("finance.invoices.read");
    const canCreate = p.can("finance.billing_profiles.manage");
    const profile = useCompanyBillingProfile(company.id, canRead);
    const [open, setOpen] = useState(false);
    if (!canRead) return null;
    const bp = profile.data;
    return (
        <Panel title="Billing" actions={bp && <Button variant="ghost" size="sm" asChild><Link to={Routes.billing.customer(bp.id)}>Open</Link></Button>}>
            {profile.isPending ? (
                <p className="text-[13px] text-muted-foreground">Loading…</p>
            ) : profile.error ? (
                <p className="text-[13px] text-muted-foreground">Billing details could not be loaded.</p>
            ) : bp ? (
                <KeyValueList
                    columns={1}
                    items={[
                        { label: "Legal name", value: bp.legal_name },
                        { label: "Billing e-mail", value: bp.billing_email },
                        { label: "Terms", value: `${bp.payment_terms_days} days` },
                        { label: "Outstanding", value: <span className="tabular">{formatMoney(bp.balance.outstanding, bp.currency)}</span> },
                    ]}
                />
            ) : (
                <div className="space-y-2 text-[13px] text-muted-foreground">
                    <p className="flex items-center gap-2"><Receipt className="size-4" /> No billing profile yet. It is needed to invoice this company.</p>
                    {canCreate && <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Plus /> Create billing profile</Button>}
                </div>
            )}
            <BillingProfileDialog open={open} onOpenChange={setOpen} company={company} />
        </Panel>
    );
}
