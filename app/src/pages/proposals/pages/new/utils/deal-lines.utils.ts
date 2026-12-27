import type { DealDetail } from "@/features/crm/deals/interfaces/deals.interfaces";

/** Same rule as the API (ProposalsService.dealLineItems): the deal's order discount is folded into each line's percent. */
export const combinedDiscount = (line: string | null, order: string | number | null | undefined) => {
    const l = Number(line ?? 0);
    const o = Number(order ?? 0);
    return o > 0 ? Math.round((100 - ((100 - l) * (100 - o)) / 100) * 100) / 100 : l;
};
export const lineNet = (qty: string, price: string, discount: number) => {
    const base = Math.round(Number(qty) * Number(price) * 100) / 100;
    return Math.round((base - (base * discount) / 100) * 100) / 100;
};

/** Whether the create request will copy the deal's line items (mirrors the API conditions). */
export const canCopyDealLines = (deal: DealDetail | null | undefined, currency: string, canFinancials: boolean) =>
    !!deal && canFinancials && !deal.financials_hidden && deal.line_items.length > 0 && deal.currency.toUpperCase() === currency.toUpperCase();
