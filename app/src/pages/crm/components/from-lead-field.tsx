import { useState } from "react";
import { Label } from "@/components/ui/label";
import { usePermission } from "@/hooks/use-permission";
import { useUpdateLead } from "@/features/crm/leads/hooks/use-leads";
import type { Lead } from "@/features/crm/leads/interfaces/leads.interfaces";
import { LeadPicker } from "@/components/crm/crm-pickers";

/** First / last name from a lead's free-text contact name ("Maria Papadopoulou" → Maria + Papadopoulou). */
export const splitContactName = (name: string | null | undefined) => {
    const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
    return { first_name: parts[0] ?? "", last_name: parts.slice(1).join(" ") };
};

/**
 * "Start from a lead" for the New contact / New company dialogs: the picked lead prefills the form, and after the
 * record is created the lead is linked to it (lead.contact_id / lead.company_id, when still empty).
 * Shown only with crm.leads.read; linking needs crm.leads.update (skipped otherwise).
 * @api GET /crm/leads?search= · PATCH /crm/leads/:id { contact_id | company_id }
 */
export function useFromLead(open: boolean) {
    const canRead = usePermission("crm.leads.read");
    const canLink = usePermission("crm.leads.update");
    const updateLead = useUpdateLead({ errorTitle: "Could not link the lead" });
    const [lead, setLead] = useState<Lead | null>(null);
    const [shownFor, setShownFor] = useState(open);
    // Reset whenever the dialog opens again.
    if (open !== shownFor) { setShownFor(open); if (open) setLead(null); }
    return {
        lead,
        canRead,
        setLead,
        /** Link the lead to the new record (only fills an empty link, never moves an existing one). */
        link: (field: "contact_id" | "company_id", id: string) => {
            if (!lead || !canLink || lead[field]) return;
            updateLead.mutate(field === "contact_id" ? { id: lead.id, contact_id: id } : { id: lead.id, company_id: id });
        },
    };
}

export function FromLeadField({ lead, onPick, description }: { lead: Lead | null; onPick: (lead: Lead | null) => void; description: string }) {
    return (
        <div className="space-y-1.5 rounded-md border border-dashed border-border p-3">
            <Label className="text-[13px]">Start from a lead <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <LeadPicker value={lead?.id} valueLabel={lead?.name} onChange={() => undefined} onPick={onPick} placeholder="Search leads…" />
            <p className="text-xs text-muted-foreground">{description}</p>
        </div>
    );
}
