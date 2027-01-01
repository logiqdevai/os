import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ListFilter, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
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
import { cn } from "@/lib/utils";

/** A filter value; `icon` is an optional glyph shown before the label (status dot, avatar, …). */
export type FilterOption = DropdownOption<string> & { icon?: ReactNode };

/**
 * One filter of a list: a sub-menu of options. `empty` is the value that means "not filtered".
 * `multiple` filters are checklists whose value is the chosen ids joined with commas (`""` = not filtered).
 */
export interface FilterDef {
    key: string;
    label: string;
    icon?: LucideIcon;
    options: FilterOption[];
    empty?: string;
    multiple?: boolean;
    /** Long or server-side lists (customers, people): a search box at the top of the sub-menu calls this as the person types. */
    onSearch?: (query: string) => void;
    /** Placeholder of that search box. */
    searchPlaceholder?: string;
}

const emptyOf = (f: FilterDef) => f.empty ?? (f.multiple ? "" : "all");
const valueOf = (f: FilterDef, values: Record<string, string | undefined>) => values[f.key] ?? emptyOf(f);
const isActive = (f: FilterDef, values: Record<string, string | undefined>) => valueOf(f, values) !== emptyOf(f);
const idsOf = (f: FilterDef, values: Record<string, string | undefined>) => (f.multiple ? valueOf(f, values).split(",").filter(Boolean) : [valueOf(f, values)]);
/** Display text of a filter's current value ("Urgent, High"). Unknown ids show as they are. */
const valueLabel = (f: FilterDef, values: Record<string, string | undefined>) => idsOf(f, values).map((id) => f.options.find((o) => o.id === id)?.label ?? id).join(", ");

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
                    const ids = idsOf(f, values);
                    return (
                        <DropdownMenuSub key={f.key}>
                            <DropdownMenuSubTrigger>
                                {f.icon && <f.icon className="text-muted-foreground" />}
                                <span>{f.label}</span>
                                {isActive(f, values) && <span className="ml-auto max-w-24 truncate text-xs text-primary">{f.multiple && ids.length > 1 ? ids.length : valueLabel(f, values)}</span>}
                            </DropdownMenuSubTrigger>
                            <DropdownMenuSubContent className="max-h-80 w-56 overflow-y-auto">
                                {f.onSearch && <FilterSearch placeholder={f.searchPlaceholder ?? `Search ${f.label.toLowerCase()}…`} onSearch={f.onSearch} />}
                                {f.options.length === 0 &&<DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Nothing to filter by</DropdownMenuLabel>}
                                {f.multiple ? (
                                    f.options.map((o) => (
                                        <DropdownMenuCheckboxItem
                                            key={o.id}
                                            checked={ids.includes(o.id)}
                                            onSelect={(e) => e.preventDefault()}
                                            onCheckedChange={() => onChange(f.key, (ids.includes(o.id) ? ids.filter((x) => x !== o.id) : [...ids, o.id]).join(","))}
                                        >
                                            <span className="flex min-w-0 items-center gap-2">{o.icon}<span className="truncate">{o.label}</span></span>
                                        </DropdownMenuCheckboxItem>
                                    ))
                                ) : (
                                    <DropdownMenuRadioGroup value={valueOf(f, values)} onValueChange={(v) => onChange(f.key, v)}>
                                        {f.options.map((o) => (
                                            <DropdownMenuRadioItem key={o.id} value={o.id}>
                                                <span className="flex min-w-0 items-center gap-2">{o.icon}<span className="truncate">{o.label}</span></span>
                                            </DropdownMenuRadioItem>
                                        ))}
                                    </DropdownMenuRadioGroup>
                                )}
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

/** Search box inside a filter sub-menu: keys stay in the box (the menu's type-ahead and arrow keys would take them otherwise). */
function FilterSearch({ placeholder, onSearch }: { placeholder: string; onSearch: (query: string) => void }) {
    return (
        <div className="p-1 pb-1.5">
            <Input
                type="search"
                autoFocus
                placeholder={placeholder}
                aria-label={placeholder}
                onChange={(e) => onSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key !== "Escape" && e.key !== "ArrowDown" && e.key !== "Tab") e.stopPropagation(); }}
                className="h-8 text-[13px]"
            />
        </div>
    );
}

/** The applied filters as "Label: value ×" chips, plus "Clear all"; renders nothing when no filter is applied. */
export function ActiveFilters({ filters, values, onRemove, onClear, className }: { filters: FilterDef[]; values: Record<string, string | undefined>; onRemove: (key: string, emptyValue: string) => void; onClear?: () => void; className?: string }) {
    const active = filters.filter((f) => isActive(f, values));
    if (!active.length) return null;
    return (
        <div className={cn("mb-3 flex flex-wrap items-center gap-1.5", className)} aria-label="Active filters">
            {active.map((f) => (
                <span key={f.key} className="inline-flex h-7 items-center gap-1 rounded-full border border-border bg-secondary pl-2.5 pr-1 text-[12.5px] text-foreground">
                    <span className="text-muted-foreground">{f.label}:</span>
                    <span className="max-w-48 truncate font-medium">{valueLabel(f, values)}</span>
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
