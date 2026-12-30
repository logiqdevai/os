import type { LucideIcon } from "lucide-react";
import { ListFilter, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

/** One filter of a list: a sub-menu of single-choice options. `empty` is the value that means "not filtered". */
export interface FilterDef {
    key: string;
    label: string;
    icon?: LucideIcon;
    options: DropdownOption<string>[];
    empty?: string;
}

const emptyOf = (f: FilterDef) => f.empty ?? "all";
const valueOf = (f: FilterDef, values: Record<string, string | undefined>) => values[f.key] ?? emptyOf(f);
const isActive = (f: FilterDef, values: Record<string, string | undefined>) => valueOf(f, values) !== emptyOf(f);

/**
 * "Filter" button: one menu with a sub-menu per filter instead of a row of dropdowns. Pair it with
 * {@link ActiveFilters}, which shows what is applied as removable chips.
 */
export function FilterMenu({ filters, values, onChange, onClear }: { filters: FilterDef[]; values: Record<string, string | undefined>; onChange: (key: string, value: string) => void; onClear?: () => void }) {
    const count = filters.filter((f) => isActive(f, values)).length;
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full sm:w-auto">
                    <ListFilter /> Filter
                    {count > 0 && <span className="ml-0.5 rounded-full bg-primary px-1.5 text-[11px] font-medium leading-4 text-primary-foreground tabular">{count}</span>}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Filter by</DropdownMenuLabel>
                {filters.map((f) => {
                    const current = f.options.find((o) => o.id === valueOf(f, values));
                    return (
                        <DropdownMenuSub key={f.key}>
                            <DropdownMenuSubTrigger>
                                {f.icon && <f.icon className="text-muted-foreground" />}
                                <span>{f.label}</span>
                                {isActive(f, values) && <span className="ml-auto max-w-24 truncate text-xs text-primary">{current?.label}</span>}
                            </DropdownMenuSubTrigger>
                            <DropdownMenuSubContent className="max-h-80 w-56 overflow-y-auto">
                                <DropdownMenuRadioGroup value={valueOf(f, values)} onValueChange={(v) => onChange(f.key, v)}>
                                    {f.options.map((o) => (
                                        <DropdownMenuRadioItem key={o.id} value={o.id} className="truncate">{o.label}</DropdownMenuRadioItem>
                                    ))}
                                </DropdownMenuRadioGroup>
                            </DropdownMenuSubContent>
                        </DropdownMenuSub>
                    );
                })}
                {count > 0 && onClear && (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={onClear} className="text-muted-foreground"><X /> Clear filters</DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

/** The applied filters as "Label: value ×" chips, plus "Clear all"; renders nothing when no filter is applied. */
export function ActiveFilters({ filters, values, onRemove, onClear }: { filters: FilterDef[]; values: Record<string, string | undefined>; onRemove: (key: string, emptyValue: string) => void; onClear?: () => void }) {
    const active = filters.filter((f) => isActive(f, values));
    if (!active.length) return null;
    return (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
            {active.map((f) => (
                <span key={f.key} className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-secondary pl-2.5 pr-1 text-[12.5px] text-foreground">
                    <span className="text-muted-foreground">{f.label}:</span>
                    <span className="max-w-40 truncate font-medium">{f.options.find((o) => o.id === valueOf(f, values))?.label ?? valueOf(f, values)}</span>
                    <button type="button" onClick={() => onRemove(f.key, emptyOf(f))} aria-label={`Remove ${f.label} filter`} className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground">
                        <X className="size-3" />
                    </button>
                </span>
            ))}
            {onClear && active.length > 1 && (
                <Button variant="ghost" size="sm" onClick={onClear}>Clear all</Button>
            )}
        </div>
    );
}
