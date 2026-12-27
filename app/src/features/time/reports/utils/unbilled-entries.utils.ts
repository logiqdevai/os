import type { UnbilledEntry } from "../interfaces/reports.interfaces";

export const sumEntryMinutes = (list: UnbilledEntry[]) => list.reduce((s, e) => s + e.billable_minutes, 0);
/** Undefined when amounts are hidden from the caller (no time.rates.read and no invoice rights). */
export const sumEntryAmount = (list: UnbilledEntry[]) => (list.every((e) => e.amount !== undefined) ? list.reduce((s, e) => s + (e.amount ?? 0), 0) : undefined);

/** Selection summary of picked ready-to-invoice entries: count, time, value and how many have no billing rate. */
export function summarizeEntries(entries: UnbilledEntry[], selected: ReadonlySet<string>) {
    const picked = entries.filter((e) => selected.has(e.id));
    return { picked, count: picked.length, minutes: sumEntryMinutes(picked), amount: sumEntryAmount(picked), missingRate: picked.filter((e) => e.missing_rate).length };
}
