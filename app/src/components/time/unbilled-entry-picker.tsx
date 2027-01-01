import { useMemo } from "react";
import { AlertTriangle } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import type { UnbilledEntry } from "@/features/time/reports/interfaces/reports.interfaces";
import { formatDate, formatMinutes, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { sumEntryAmount as amountOf, sumEntryMinutes as minutesOf } from "@/features/time/reports/utils/unbilled-entries.utils";

type Person = { key: string; name: string; entries: UnbilledEntry[] };
type ProjectGroup = { key: string; name: string; people: Person[]; entries: UnbilledEntry[] };

/**
 * Checkbox list of approved, billable, uninvoiced time entries (GET /time/unbilled/entries) grouped by project and person,
 * with totals and "select all" per project and per person. Used by Time → Ready to invoice (Create invoice) and the draft
 * invoice editor (Add time entries). `disabledReason` greys out entries that cannot go on the target invoice.
 */
export function UnbilledEntryPicker({ entries, selected, onChange, currency, disabledReason }: {
    entries: UnbilledEntry[]; selected: ReadonlySet<string>; onChange: (next: Set<string>) => void; currency: string; disabledReason?: (e: UnbilledEntry) => string | null;
}) {
    const groups = useMemo(() => {
        const projects = new Map<string, ProjectGroup>();
        for (const e of entries) {
            const pk = e.project?.id ?? "none";
            const p = projects.get(pk) ?? { key: pk, name: e.project?.name ?? "No project", people: [], entries: [] };
            const mk = e.member?.id ?? "none";
            let person = p.people.find((x) => x.key === mk);
            if (!person) { person = { key: mk, name: e.member?.name ?? "Removed member", entries: [] }; p.people.push(person); }
            person.entries.push(e);
            p.entries.push(e);
            projects.set(pk, p);
        }
        return [...projects.values()];
    }, [entries]);

    const selectable = (list: UnbilledEntry[]) => list.filter((e) => !disabledReason?.(e));
    const setMany = (list: UnbilledEntry[], on: boolean) => {
        const next = new Set(selected);
        for (const e of selectable(list)) { if (on) next.add(e.id); else next.delete(e.id); }
        onChange(next);
    };
    const allOn = (list: UnbilledEntry[]) => { const s = selectable(list); return s.length > 0 && s.every((e) => selected.has(e.id)); };
    const totals = (list: UnbilledEntry[]) => {
        const picked = list.filter((e) => selected.has(e.id));
        const amount = amountOf(picked);
        return `${picked.length} of ${list.length} · ${formatMinutes(minutesOf(picked))}${amount !== undefined ? ` · ${formatMoney(amount, currency)}` : ""}`;
    };

    return (
        <div className="max-h-[50vh] space-y-3 overflow-y-auto pr-1">
            {groups.map((p) => (
                <div key={p.key} className="rounded-md border border-border">
                    <label className="flex cursor-pointer items-center justify-between gap-3 border-b border-border bg-muted/40 px-3 py-2">
                        <span className="flex min-w-0 items-center gap-2">
                            <Checkbox checked={allOn(p.entries)} disabled={!selectable(p.entries).length} onCheckedChange={(v) => setMany(p.entries, v === true)} aria-label={`Select all time on ${p.name}`} />
                            <span className="truncate text-[13px] font-medium text-foreground">{p.name}</span>
                        </span>
                        <span className="shrink-0 text-xs tabular text-muted-foreground">{totals(p.entries)}</span>
                    </label>
                    {p.people.map((m) => (
                        <div key={m.key} className="border-b border-border last:border-b-0">
                            <label className="flex cursor-pointer items-center justify-between gap-3 px-3 py-1.5">
                                <span className="flex min-w-0 items-center gap-2">
                                    <Checkbox checked={allOn(m.entries)} disabled={!selectable(m.entries).length} onCheckedChange={(v) => setMany(m.entries, v === true)} aria-label={`Select all time of ${m.name} on ${p.name}`} />
                                    <span className="truncate text-xs font-medium text-foreground">{m.name}</span>
                                </span>
                                <span className="shrink-0 text-xs tabular text-muted-foreground">{totals(m.entries)}</span>
                            </label>
                            <ul>
                                {m.entries.map((e) => {
                                    const reason = disabledReason?.(e) ?? null;
                                    const what = e.description || (e.task ? `${e.task.key} ${e.task.title}` : null) || (e.ticket ? `${e.ticket.reference} ${e.ticket.subject}` : null) || e.activity_type?.name || "No description";
                                    return (
                                        <li key={e.id}>
                                            <label className={cn("flex items-center justify-between gap-3 py-1.5 pl-9 pr-3", reason ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-muted/40")} title={reason ?? undefined}>
                                                <span className="flex min-w-0 items-center gap-2">
                                                    <Checkbox checked={selected.has(e.id)} disabled={!!reason} onCheckedChange={(v) => setMany([e], v === true)} aria-label={`Invoice ${formatDate(e.date, "d MMM")} ${what}`} />
                                                    <span className="w-14 shrink-0 text-xs tabular text-muted-foreground">{formatDate(e.date, "d MMM")}</span>
                                                    <span className="min-w-0">
                                                        <span className="block truncate text-xs text-foreground">{what}</span>
                                                        {(reason || e.missing_rate) && (
                                                            <span className="flex items-center gap-1 text-[11px] text-warning"><AlertTriangle className="size-3" /> {reason ?? "No billing rate (priced at 0)"}</span>
                                                        )}
                                                    </span>
                                                </span>
                                                <span className="flex shrink-0 items-center gap-3 text-xs tabular">
                                                    <span className="text-foreground">{formatMinutes(e.billable_minutes)}</span>
                                                    {e.amount !== undefined && <span className="w-20 text-right text-muted-foreground">{formatMoney(e.amount, e.currency ?? currency)}</span>}
                                                </span>
                                            </label>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                </div>
            ))}
        </div>
    );
}
