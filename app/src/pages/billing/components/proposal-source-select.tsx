import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useInvoiceProposalSources } from "@/features/billing/hooks/use-billing";
import type { InvoiceProposalSource } from "@/features/billing/interfaces/billing.interfaces";
import { ProposalStatusFormOptions } from "@/config/constants/dropdowns/proposals/proposal-status.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { formatMoney } from "@/lib/format";

const NONE = "__none";

interface ProposalSourceSelectProps {
    billingProfileId: string | undefined;
    value: string | null;
    onChange: (source: InvoiceProposalSource | null) => void;
    disabled?: boolean;
}

/**
 * "From proposal" on a new invoice (08 ← 03): the customer's accepted / sent proposals; picking one prefills the lines.
 * @api GET /finance/invoices/proposal-sources?billing_profile_id= · @perm finance.invoices.create
 */
export function ProposalSourceSelect({ billingProfileId, value, onChange, disabled }: ProposalSourceSelectProps) {
    const q = useInvoiceProposalSources(billingProfileId);
    const items = q.data ?? [];
    const placeholder = !billingProfileId ? "Pick the customer first" : q.isPending ? "Loading proposals…" : items.length ? "Start from a proposal" : "No proposals for this customer";
    return (
        <Select value={value ?? ""} onValueChange={(v) => onChange(items.find((p) => p.id === v) ?? null)} disabled={disabled || !billingProfileId || !items.length}>
            <SelectTrigger aria-label="From proposal"><SelectValue placeholder={placeholder} /></SelectTrigger>
            <SelectContent>
                <SelectItem value={NONE}>No proposal</SelectItem>
                {items.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                        {p.number} · {p.title} · {formatMoney(p.gross_total, p.currency)} · {getDropdownOptionLabel(ProposalStatusFormOptions, p.status)}{p.invoiced ? ` · ${p.invoiced} invoiced` : ""}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
