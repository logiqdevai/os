import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Items edited by ListEditor carry a stable client id (`uid`) used as the React key; strip it before sending. */
export interface ListEditorItem {
    uid: string;
}

export const listUid = () => `li_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

interface ListEditorProps<T extends ListEditorItem> {
    items: T[];
    onChange: (items: T[]) => void;
    /** New blank item for "Add". */
    create: () => Omit<T, "uid">;
    /**
     * Inputs of one row. `update` merges a patch into the item; `autoFocus` is true only for the row just added
     * (put it on the row's first input).
     */
    renderItem: (item: T, ctx: { index: number; update: (patch: Partial<T>) => void; autoFocus: boolean }) => ReactNode;
    addLabel: string;
    emptyText?: string;
    /** Accessible name of the list ("Milestones"). */
    label: string;
    /** Name of one row for the row buttons ("milestone"). */
    itemLabel?: (item: T, index: number) => string;
    max?: number;
    disabled?: boolean;
    className?: string;
}

/**
 * Structured list input (replaces "one per line" textareas): one row of inputs per item, add, edit in place, move up /
 * down and remove. Presentational: the parent owns the array.
 */
export function ListEditor<T extends ListEditorItem>({ items, onChange, create, renderItem, addLabel, emptyText, label, itemLabel, max, disabled, className }: ListEditorProps<T>) {
    const [focusUid, setFocusUid] = useState<string | null>(null);
    const name = (item: T, i: number) => itemLabel?.(item, i) ?? `item ${i + 1}`;
    const update = (uid: string, patch: Partial<T>) => onChange(items.map((it) => (it.uid === uid ? { ...it, ...patch } : it)));
    const move = (i: number, step: number) => {
        const j = i + step;
        if (j < 0 || j >= items.length) return;
        const next = [...items];
        [next[i], next[j]] = [next[j], next[i]];
        onChange(next);
    };
    const add = () => {
        const uid = listUid();
        setFocusUid(uid);
        onChange([...items, { ...create(), uid } as T]);
    };
    const full = max !== undefined && items.length >= max;
    return (
        <div className={cn("space-y-2", className)}>
            {items.length > 0 ? (
                <ul aria-label={label} className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                    {items.map((item, i) => (
                        <li key={item.uid} className="flex items-start gap-2 p-2">
                            <span className="mt-2 w-5 shrink-0 text-right text-xs text-muted-foreground tabular" aria-hidden>{i + 1}</span>
                            <div className="min-w-0 flex-1">{renderItem(item, { index: i, update: (patch) => update(item.uid, patch), autoFocus: item.uid === focusUid })}</div>
                            {!disabled && (
                                <div className="flex shrink-0 items-center">
                                    <Button type="button" variant="ghost" size="icon-sm" className="hidden sm:inline-flex" aria-label={`Move ${name(item, i)} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                                    <Button type="button" variant="ghost" size="icon-sm" className="hidden sm:inline-flex" aria-label={`Move ${name(item, i)} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${name(item, i)}`} onClick={() => onChange(items.filter((it) => it.uid !== item.uid))}><Trash2 /></Button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            ) : emptyText ? (
                <p className="rounded-lg border border-dashed border-border px-3 py-3 text-center text-[13px] text-muted-foreground">{emptyText}</p>
            ) : null}
            {!disabled && (
                <Button type="button" variant="outline" size="sm" onClick={add} disabled={full}><Plus /> {addLabel}</Button>
            )}
        </div>
    );
}
