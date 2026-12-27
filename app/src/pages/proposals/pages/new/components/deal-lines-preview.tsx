import { Package } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney, formatNumber } from "@/lib/format";
import type { DealDetail } from "@/features/crm/deals/interfaces/deals.interfaces";
import { combinedDiscount, lineNet } from "../utils/deal-lines.utils";

interface Props {
    deal: DealDetail;
    currency: string;
    canFinancials: boolean;
    copy: boolean;
    onCopyChange: (copy: boolean) => void;
}

/**
 * New proposal · deal pricing. Shows the deal's products that the API copies into the first version
 * (POST /proposals with deal_id + copy_deal_line_items). Copying needs crm.deals.read + crm.financials.read
 * and the deal currency; otherwise this explains why nothing is copied.
 */
export function DealLinesPreview({ deal, currency, canFinancials, copy, onCopyChange }: Props) {
    const note = (text: string) => (
        <div className="flex items-start gap-2 rounded-md border border-dashed border-border px-3 py-2.5 text-[13px] text-muted-foreground">
            <Package className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>{text}</p>
        </div>
    );
    if (!canFinancials || deal.financials_hidden) return note("The deal's line items are copied only for members who can see deal amounts. Pricing starts from the template.");
    if (!deal.line_items.length) return note("This deal has no line items. Pricing starts from the template.");
    if (deal.currency.toUpperCase() !== currency.toUpperCase()) return note(`The deal is in ${deal.currency}. Create the proposal in ${deal.currency} to copy its ${deal.line_items.length} line item${deal.line_items.length === 1 ? "" : "s"}.`);

    const rows = deal.line_items.map((li) => {
        const discount = combinedDiscount(li.discount_percent, deal.discount_percent);
        return { ...li, discount, net: lineNet(li.quantity, li.unit_price, discount) };
    });
    const total = rows.reduce((n, r) => n + r.net, 0);

    return (
        <div className="space-y-3 rounded-md border border-border p-3">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[13px] font-medium text-foreground">Line items from the deal</p>
                    <p className="text-xs text-muted-foreground">
                        {copy ? "Copied into the pricing of the first version. They replace the template's default lines; you can change them in the editor." : "Not copied. Pricing starts from the template."}
                    </p>
                </div>
                <Switch aria-label="Copy the deal's line items" checked={copy} onCheckedChange={onCopyChange} />
            </div>
            {copy && (
                <div className="overflow-x-auto rounded-md border border-border">
                    <Table>
                        <TableHeader>
                            <TableRow className="hover:bg-transparent">
                                <TableHead className="text-xs">Item</TableHead>
                                <TableHead className="text-right text-xs">Qty</TableHead>
                                <TableHead className="hidden text-right text-xs sm:table-cell">Unit price</TableHead>
                                <TableHead className="hidden text-right text-xs sm:table-cell">Discount</TableHead>
                                <TableHead className="hidden text-right text-xs sm:table-cell">Tax</TableHead>
                                <TableHead className="text-right text-xs">Net</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rows.map((r) => (
                                <TableRow key={r.id}>
                                    <TableCell className="text-[13px]">
                                        {r.name}
                                        {r.is_recurring && <span className="ml-1 text-xs text-muted-foreground">/ {r.billing_frequency ?? "monthly"}</span>}
                                        {r.description && <span className="block truncate text-xs text-muted-foreground">{r.description}</span>}
                                    </TableCell>
                                    <TableCell className="text-right text-[13px] tabular-nums">{formatNumber(r.quantity, 3)}</TableCell>
                                    <TableCell className="hidden text-right text-[13px] tabular-nums sm:table-cell">{formatMoney(r.unit_price, deal.currency)}</TableCell>
                                    <TableCell className="hidden text-right text-[13px] tabular-nums sm:table-cell">{r.discount ? `${formatNumber(r.discount, 2)}%` : "—"}</TableCell>
                                    <TableCell className="hidden text-right text-[13px] tabular-nums sm:table-cell">{r.tax_percent !== null ? `${formatNumber(r.tax_percent, 2)}%` : "—"}</TableCell>
                                    <TableCell className="text-right text-[13px] tabular-nums">{formatMoney(r.net, deal.currency)}</TableCell>
                                </TableRow>
                            ))}
                            <TableRow className="hover:bg-transparent">
                                <TableCell colSpan={2} className="text-[13px] font-medium sm:hidden">Net total</TableCell>
                                <TableCell colSpan={5} className="hidden text-[13px] font-medium sm:table-cell">Net total</TableCell>
                                <TableCell className="text-right text-[13px] font-medium tabular-nums">{formatMoney(total, deal.currency)}</TableCell>
                            </TableRow>
                        </TableBody>
                    </Table>
                </div>
            )}
        </div>
    );
}
