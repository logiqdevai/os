import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { BillingProfile } from "@/features/billing/interfaces/billing.interfaces";
import { BillingProfileForm } from "./billing-profile-form";

interface BillingProfileDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Create the profile for this CRM company (no company picker); omitted = pick the company first. */
    company?: { id: string; name: string } | null;
    onCreated?: (profile: BillingProfile) => void;
}

/**
 * "New billing profile" dialog (08), used by Billing → Customers and the CRM company page. The fields start from the
 * company's CRM values. @perm finance.billing_profiles.manage
 */
export function BillingProfileDialog({ open, onOpenChange, company, onCreated }: BillingProfileDialogProps) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>New billing profile</DialogTitle>
                    <DialogDescription>{company ? `Invoicing details for ${company.name}, filled in from the CRM.` : "Pick the CRM company; its details are filled in for you."}</DialogDescription>
                </DialogHeader>
                {open && <BillingProfileForm company={company} onDone={(p) => { onOpenChange(false); onCreated?.(p); }} onCancel={() => onOpenChange(false)} />}
            </DialogContent>
        </Dialog>
    );
}
