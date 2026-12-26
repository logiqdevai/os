import { useMemo, useState, type ReactNode } from "react";
import { Check, CheckCheck, Plus, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface MultiPickerItem {
    id: string;
    label: string;
    /** Secondary line (email, location, count …). */
    hint?: ReactNode;
    /** Extra text matched by the search box. */
    keywords?: string;
    /** Leading visual (a person's avatar, see `memberPickerItem`), shown in the list and on the chip. */
    icon?: ReactNode;
    disabled?: boolean;
    /** Group heading. Grouped items get an "All <group>" row that picks (or clears) the whole group. */
    group?: string;
}

interface MultiPickerProps {
    items: MultiPickerItem[];
    value: string[];
    onChange: (ids: string[]) => void;
    /** Trigger button text. */
    placeholder?: string;
    searchPlaceholder?: string;
    emptyText?: string;
    loading?: boolean;
    disabled?: boolean;
    /** Names for selected ids that are not in `items` (edit mode). */
    known?: Record<string, string>;
    ariaLabel?: string;
    /** Width class of the dropdown (default w-72). */
    contentClassName?: string;
    /** Show a "Select all" row that selects every item matching the search (or clears them when all are picked). */
    selectAll?: boolean;
    /** Chips shown before collapsing the rest behind "+N more". */
    maxChips?: number;
}

/** Every search word must appear in the label, keywords or id (case-insensitive). */
function matches(item: MultiPickerItem, words: string[]) {
    if (!words.length) return true;
    const text = `${item.label} ${item.keywords ?? ""} ${item.id} ${item.group ?? ""}`.toLowerCase();
    return words.every((w) => text.includes(w));
}

/** Searchable multi-select (Popover + Command, shadcn combobox pattern) with removable chips. Never a plain <select>. */
export function MultiPicker({ items, value, onChange, placeholder = "Add", searchPlaceholder = "Search…", emptyText = "Nothing found", loading, disabled, known = {}, ariaLabel, selectAll, maxChips = 12, contentClassName }: MultiPickerProps) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [expanded, setExpanded] = useState(false);
    const labelOf = (id: string) => items.find((i) => i.id === id)?.label ?? known[id] ?? "Unknown";
    const iconOf = (id: string) => items.find((i) => i.id === id)?.icon;
    const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

    // Filtering is ours (not cmdk's fuzzy match) so "Select all" acts on exactly the rows on screen.
    const visible = useMemo(() => {
        const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
        return items.filter((i) => matches(i, words));
    }, [items, search]);
    const selectable = visible.filter((i) => !i.disabled).map((i) => i.id);
    const allPicked = selectable.length > 0 && selectable.every((id) => value.includes(id));
    const toggleAll = () => onChange(allPicked ? value.filter((id) => !selectable.includes(id)) : [...new Set([...value, ...selectable])]);

    // Groups keep the order of first appearance; ungrouped items share one headless group.
    const groups = useMemo(() => {
        const map = new Map<string, MultiPickerItem[]>();
        for (const i of visible) {
            const key = i.group ?? "";
            if (!map.has(key)) map.set(key, []);
            map.get(key)!.push(i);
        }
        return [...map.entries()];
    }, [visible]);
    const toggleGroup = (ids: string[], picked: boolean) => onChange(picked ? value.filter((id) => !ids.includes(id)) : [...new Set([...value, ...ids])]);

    const chips = expanded ? value : value.slice(0, maxChips);
    const hidden = value.length - chips.length;

    return (
        <div className="space-y-2" data-leave-guard-value={value.join(",")}>
            {value.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {chips.map((id) => (
                        <Badge key={id} variant="secondary" className={cn("h-6 max-w-full gap-1 pr-0.5", iconOf(id) && "pl-0.5")}>
                            {iconOf(id)}
                            <span className="truncate">{labelOf(id)}</span>
                            <button type="button" disabled={disabled} className="rounded-xs p-0.5 hover:bg-accent" onClick={() => toggle(id)} aria-label={`Remove ${labelOf(id)}`}>
                                <X className="size-3" />
                            </button>
                        </Badge>
                    ))}
                    {hidden > 0 && (
                        <button type="button" className="h-6 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => setExpanded(true)}>+{hidden} more</button>
                    )}
                    {expanded && value.length > maxChips && (
                        <button type="button" className="h-6 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => setExpanded(false)}>Show less</button>
                    )}
                    {value.length > 1 && !disabled && (
                        <button type="button" className="h-6 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => onChange([])}>Clear all</button>
                    )}
                </div>
            )}
            <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setSearch(""); }}>
                <PopoverTrigger asChild disabled={disabled}>
                    <Button type="button" variant="outline" size="sm" aria-label={ariaLabel ?? placeholder} disabled={disabled}><Plus /> {placeholder}</Button>
                </PopoverTrigger>
                <PopoverContent className={cn("w-72 max-w-[calc(100vw-2rem)] p-0", contentClassName)} align="start">
                    <Command shouldFilter={false}>
                        <CommandInput placeholder={searchPlaceholder} value={search} onValueChange={setSearch} />
                        <CommandList>
                            <CommandEmpty>{loading ? "Loading…" : emptyText}</CommandEmpty>
                            {selectAll && selectable.length > 0 && (
                                <>
                                    <CommandGroup>
                                        <CommandItem value="__select_all" onSelect={toggleAll}>
                                            <CheckCheck className={cn("size-4 shrink-0", allPicked ? "opacity-100" : "opacity-50")} />
                                            <span className="text-[13px] font-medium">
                                                {allPicked ? "Clear selection" : search.trim() ? `Select all ${selectable.length} matching` : `Select all (${selectable.length})`}
                                            </span>
                                        </CommandItem>
                                    </CommandGroup>
                                    <CommandSeparator />
                                </>
                            )}
                            {groups.map(([group, list]) => {
                                const ids = list.filter((i) => !i.disabled).map((i) => i.id);
                                const groupPicked = ids.length > 0 && ids.every((id) => value.includes(id));
                                return (
                                    <CommandGroup key={group || "_"} heading={group || undefined}>
                                        {group && ids.length > 1 && (
                                            <CommandItem value={`__group_${group}`} onSelect={() => toggleGroup(ids, groupPicked)}>
                                                <CheckCheck className={cn("size-4 shrink-0", groupPicked ? "opacity-100" : "opacity-50")} />
                                                <span className="truncate text-[13px] font-medium">{groupPicked ? `Clear ${group}` : `All ${group} (${ids.length})`}</span>
                                            </CommandItem>
                                        )}
                                        {list.map((i) => (
                                            <CommandItem key={i.id} value={i.id} disabled={i.disabled} onSelect={() => toggle(i.id)}>
                                                <Check className={cn("size-4 shrink-0", value.includes(i.id) ? "opacity-100" : "opacity-0")} />
                                                {i.icon}
                                                <div className="min-w-0">
                                                    <div className="truncate text-[13px]">{i.label}</div>
                                                    {i.hint && <div className="truncate text-xs text-muted-foreground">{i.hint}</div>}
                                                </div>
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                );
                            })}
                        </CommandList>
                    </Command>
                </PopoverContent>
            </Popover>
        </div>
    );
}
