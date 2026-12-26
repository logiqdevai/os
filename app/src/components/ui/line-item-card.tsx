import * as React from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * One editable line of a quote / deal / invoice (name, numbers, options, net amount). Responsive by design: the name
 * gets the full width, the numeric fields wrap in a grid that never squeezes an input below a readable width, and
 * options + net amount sit in a footer row. Use one card per line inside a `space-y-2` list.
 *
 *   <LineItemCard
 *       title={<Input aria-label="Item name" … />}
 *       net={formatMoney(net, currency)}
 *       onRemove={() => remove(i)}
 *       options={<label>…Recurring</label>}
 *   >
 *       <LineItemField label="Qty"><Input … /></LineItemField>
 *       …
 *   </LineItemCard>
 */
export function LineItemCard({
    title, children, options, net, onRemove, removeLabel = "Remove line", className,
}: {
    /** Name input (and e.g. a group / description input below it). */
    title: React.ReactNode;
    /** `LineItemField`s (quantity, unit, price, discount, tax…). */
    children: React.ReactNode;
    /** Checkboxes / selects shown in the footer (optional, recurring, frequency…). */
    options?: React.ReactNode;
    /** Formatted net amount of the line. */
    net?: React.ReactNode;
    onRemove?: () => void;
    removeLabel?: string;
    className?: string;
}) {
    return (
        <div className={cn("space-y-3 rounded-lg border border-border bg-card p-3", className)}>
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1 space-y-1.5">{title}</div>
                {onRemove && <Button type="button" variant="ghost" size="icon-sm" className="mt-0.5 shrink-0" aria-label={removeLabel} onClick={onRemove}><Trash2 /></Button>}
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">{children}</div>
            {(options || net !== undefined) && (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-2.5">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-foreground">{options}</div>
                    {net !== undefined && (
                        <div className="ml-auto text-[13px] text-muted-foreground">
                            Net <span className="tabular font-medium text-foreground">{net}</span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

/** Labelled field inside a `LineItemCard` grid. Pass `wide` for fields that need two columns (e.g. a select). */
export function LineItemField({ label, children, wide, className }: { label: string; children: React.ReactNode; wide?: boolean; className?: string }) {
    return (
        <label className={cn("flex min-w-0 flex-col gap-1", wide && "col-span-2", className)}>
            <span className="text-xs text-muted-foreground">{label}</span>
            {children}
        </label>
    );
}
