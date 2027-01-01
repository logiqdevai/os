import { useMemo, useState, type ReactNode } from "react";
import { AtSign, Bookmark, Check, ChevronDown, File as FileIcon, Hash, Link2, ListFilter, Lock, MessageSquare, Pin, SmilePlus, Square, User, Users, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { cn } from "@/lib/utils";
import type { DirectoryMember, MessageSearchHas, MyChannel } from "@/features/messaging/interfaces/messaging.interfaces";
import { PersonAvatar } from "../person-avatar";
import { MessageSearchHasOptions } from "@/config/constants/dropdowns/messaging/messaging.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import type { MessageSearchFilters } from "@/pages/messages/utils/message-search";
import { todayIso } from "@/lib/datetime-input";

const DM_KINDS = ["DIRECT", "GROUP_DIRECT"];

/** A rounded filter button; `active` fills it with the primary color (Slack-style chips). */
export function FilterChip({ active, icon: Icon, children, onClick, className, ...rest }: { active?: boolean; icon?: typeof User; children: ReactNode; onClick?: () => void; className?: string } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick">) {
    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={cn(
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90" : "border-border bg-background text-foreground hover:bg-accent",
                className,
            )}
            {...rest}
        >
            {Icon && <Icon className="size-3.5" />}
            {children}
        </button>
    );
}

interface PickOption { id: string; label: string; keywords?: string; icon: ReactNode; group?: string }

/** Multi-select filter chip: a Command list in a Popover. The chip shows the first pick and "+N". */
function PickerChip({ label, icon, options, value, onChange, searchPlaceholder }: { label: string; icon: typeof User; options: PickOption[]; value: string[]; onChange: (ids: string[]) => void; searchPlaceholder: string }) {
    const [open, setOpen] = useState(false);
    const first = options.find((o) => o.id === value[0]);
    const groups = useMemo(() => {
        const map = new Map<string, PickOption[]>();
        for (const o of options) map.set(o.group ?? "", [...(map.get(o.group ?? "") ?? []), o]);
        return [...map.entries()];
    }, [options]);
    const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <FilterChip active={value.length > 0} icon={icon} aria-label={`${label} filter`}>
                    <span className="max-w-40 truncate">{value.length ? `${label} ${first?.label ?? ""}` : label}</span>
                    {value.length > 1 && <span className="tabular">+{value.length - 1}</span>}
                    <ChevronDown className="size-3.5 opacity-70" />
                </FilterChip>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 p-0">
                <Command>
                    <CommandInput placeholder={searchPlaceholder} />
                    <CommandList className="max-h-72">
                        <CommandEmpty>Nothing found</CommandEmpty>
                        {groups.map(([group, items]) => (
                            <CommandGroup key={group} heading={group || undefined}>
                                {items.map((o) => (
                                    <CommandItem key={o.id} value={`${o.label} ${o.keywords ?? ""} ${o.id}`} onSelect={() => toggle(o.id)}>
                                        {value.includes(o.id) ? <Check className="size-4 text-primary" /> : <Square className="size-4 text-muted-foreground/50" />}
                                        {o.icon}
                                        <span className="truncate">{o.label}</span>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        ))}
                    </CommandList>
                    {value.length > 0 && (
                        <button type="button" className="w-full border-t border-border px-3 py-2 text-left text-xs text-primary hover:bg-accent" onClick={() => onChange([])}>Clear selection</button>
                    )}
                </Command>
            </PopoverContent>
        </Popover>
    );
}

const channelOptions = (channels: MyChannel[]): PickOption[] =>
    channels.map((c) => {
        const dm = DM_KINDS.includes(c.kind);
        const Icon = dm ? Users : c.kind === "PRIVATE" ? Lock : Hash;
        return { id: c.id, label: dm ? c.label : c.name ?? c.label, keywords: c.slug ?? undefined, icon: <Icon className="size-3.5 text-muted-foreground" />, group: dm ? "Direct messages" : "Channels" };
    });

const personOptions = (people: DirectoryMember[]): PickOption[] =>
    people.map((p) => ({ id: p.membership_id, label: p.is_me ? `${p.name} (you)` : p.name, keywords: `${p.email} ${p.job_title ?? ""}`, icon: <PersonAvatar size="sm" name={p.name} src={p.profile_photo_url} /> }));

/**
 * 12 §30 — the filter bar of the search page: From, In, Includes me, Has a link, Threads only, date, More (files,
 * reactions, pinned, shared records, saved, channels or DMs, mentioned people), sort and Reset.
 */
export function SearchFilterBar({ filters, onChange, people, channels, myMembershipId }: {
    filters: MessageSearchFilters;
    onChange: (next: MessageSearchFilters) => void;
    people: DirectoryMember[];
    channels: MyChannel[];
    myMembershipId?: string | null;
}) {
    const set = (patch: Partial<MessageSearchFilters>) => onChange({ ...filters, ...patch });
    const toggleHas = (h: MessageSearchHas) => set({ has: filters.has.includes(h) ? filters.has.filter((x) => x !== h) : [...filters.has, h] });
    const includesMe = !!myMembershipId && filters.mentions.length === 1 && filters.mentions[0] === myMembershipId;
    const othersMentioned = filters.mentions.filter((id) => id !== myMembershipId);
    const moreCount = (["file", "reaction", "pin", "record"] as MessageSearchHas[]).filter((h) => filters.has.includes(h)).length + (filters.saved ? 1 : 0) + (filters.type ? 1 : 0) + othersMentioned.length;
    const persons = useMemo(() => personOptions(people), [people]);
    const convs = useMemo(() => channelOptions(channels), [channels]);
    const moreHas: { key: MessageSearchHas; icon: typeof User }[] = [{ key: "file", icon: FileIcon }, { key: "reaction", icon: SmilePlus }, { key: "pin", icon: Pin }, { key: "record", icon: ListFilter }];

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <PickerChip label="From" icon={User} options={persons} value={filters.from} onChange={(from) => set({ from })} searchPlaceholder="Search people…" />
            <PickerChip label="In" icon={Hash} options={convs} value={filters.in} onChange={(ids) => set({ in: ids })} searchPlaceholder="Search conversations…" />
            <span className="mx-0.5 hidden h-5 w-px bg-border sm:block" aria-hidden />
            {myMembershipId && (
                <FilterChip active={includesMe} icon={AtSign} onClick={() => set({ mentions: includesMe ? [] : [myMembershipId] })}>Includes me</FilterChip>
            )}
            <FilterChip active={filters.has.includes("link")} icon={Link2} onClick={() => toggleHas("link")}>Has a link</FilterChip>
            <FilterChip active={filters.threads} icon={MessageSquare} onClick={() => set({ threads: !filters.threads })}>Threads only</FilterChip>
            <DateRangePicker
                value={{ from: filters.after ?? null, to: filters.before ?? null }}
                onChange={(r) => set({ after: r.from ?? undefined, before: r.to ?? undefined })}
                placeholder="Any time"
                max={todayIso()}
                ariaLabel="Date"
            />
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <FilterChip active={moreCount > 0} icon={ListFilter}>More{moreCount > 0 && <span className="tabular">· {moreCount}</span>}<ChevronDown className="size-3.5 opacity-70" /></FilterChip>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuLabel>Message has</DropdownMenuLabel>
                    {moreHas.map(({ key, icon: Icon }) => (
                        <DropdownMenuCheckboxItem key={key} checked={filters.has.includes(key)} onCheckedChange={() => toggleHas(key)} onSelect={(e) => e.preventDefault()}>
                            <Icon className="size-4" /> {getDropdownOptionLabel(MessageSearchHasOptions, key)}
                        </DropdownMenuCheckboxItem>
                    ))}
                    <DropdownMenuCheckboxItem checked={filters.saved} onCheckedChange={() => set({ saved: !filters.saved })} onSelect={(e) => e.preventDefault()}>
                        <Bookmark className="size-4" /> Saved by me
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Conversations</DropdownMenuLabel>
                    <DropdownMenuRadioGroup value={filters.type ?? "all"} onValueChange={(v) => set({ type: v === "all" ? undefined : (v as "channels" | "dms") })}>
                        <DropdownMenuRadioItem value="all">All conversations</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="channels">Channels only</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="dms">Direct messages only</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                </DropdownMenuContent>
            </DropdownMenu>
            {othersMentioned.length > 0 && (
                <FilterChip active icon={AtSign} onClick={() => set({ mentions: filters.mentions.filter((id) => id === myMembershipId) })} aria-label="Remove mentions filter">
                    Mentions {othersMentioned.map((id) => people.find((p) => p.membership_id === id)?.name ?? "someone").join(", ")} <X className="size-3.5" />
                </FilterChip>
            )}
        </div>
    );
}
