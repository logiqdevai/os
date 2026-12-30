import { Fragment, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Lock, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { cn } from "@/lib/utils";
import type { RecordShare, ShareableRecordType } from "@/features/messaging/interfaces/messaging.interfaces";
import { DocIcon } from "@/pages/docs/components/doc-icons";
import { PollById } from "@/pages/docs/components/poll-card";
import { SHARE_TYPES, recordDetailsKey, useShareableTypes, type RecordSearchRow } from "./record-share-types";

/** A record picked in the composer, with its title for the chip (the message itself stores only the reference). */
export interface PendingRecord extends RecordShare {
    title: string;
    icon?: string | null;
}

function TypeIcon({ type, icon, className }: { type: ShareableRecordType; icon?: string | null; className?: string }) {
    if (type === "WIKI_PAGE") return <DocIcon icon={icon} className={className} />;
    const Icon = SHARE_TYPES[type].icon;
    return <Icon className={className} />;
}

/** Details in the hover popover: skeleton while loading, a lock message when the reader can't open the record. */
function RecordDetails({ share, open }: { share: RecordShare; open: boolean }) {
    const t = SHARE_TYPES[share.entity_type];
    const q = useQuery({ queryKey: recordDetailsKey(share.entity_type, share.entity_id), queryFn: () => t.details(share.entity_id), enabled: open, retry: false, staleTime: 60_000 });
    if (q.isPending) {
        return (
            <div className="space-y-3" aria-busy="true">
                <div className="flex items-center gap-2"><Skeleton className="h-4 w-36" /><Skeleton className="h-4 w-12 rounded-full" /></div>
                <Skeleton className="h-3 w-full" />
                <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="flex justify-between gap-4"><Skeleton className="h-3 w-16" /><Skeleton className="h-3 w-24" /></div>)}</div>
            </div>
        );
    }
    if (q.isError || !q.data) {
        return <div className="flex items-start gap-2 text-[13px] text-muted-foreground"><Lock className="mt-0.5 size-4 shrink-0" /><span>You don&apos;t have access to this {t.label.toLowerCase()}, or it was removed.</span></div>;
    }
    const d = q.data;
    return (
        <div className="space-y-2.5">
            <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 text-[13.5px] font-medium leading-snug">{d.title}</span>
                {d.badge && <Badge variant="neutral" className="shrink-0">{d.badge}</Badge>}
            </div>
            {d.summary && <p className="line-clamp-3 text-xs text-muted-foreground">{d.summary}</p>}
            {d.fields.length > 0 && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
                    {d.fields.map((f) => <Fragment key={f.label}><dt className="text-muted-foreground">{f.label}</dt><dd className="truncate text-right">{f.value}</dd></Fragment>)}
                </dl>
            )}
            <div className="flex justify-end gap-2 border-t border-border-soft pt-2.5">
                {d.action && <Button asChild size="sm" variant="outline"><Link to={d.action.href}>{d.action.label}</Link></Button>}
                <Button asChild size="sm"><Link to={d.href ?? t.href(share.entity_id)}>Open {t.label.toLowerCase()}</Link></Button>
            </div>
        </div>
    );
}

/**
 * A shared record inside a message (12 §24). Nothing loads up front: the card shows the type and links to the record;
 * hovering opens a popover that loads its basic details (skeleton first) through the module's normal API, with the
 * reader's own permissions and scope. Once loaded, the card also shows the title (from the query cache).
 * @perm the reader's own read permission for the type; without it (or out of scope) the popover says so, without the title
 * @api on hover: GET /projects/:id · /tasks/:id · /crm/companies|contacts|deals/:id · /support/tickets/:id · /billing/invoices/:id · /proposals/:id · /contracts/:id · /docs/pages|checklists|forms/:id
 */
export function RecordShareCard({ share }: { share: RecordShare }) {
    const t = SHARE_TYPES[share.entity_type];
    const [open, setOpen] = useState(false);
    const cached = useQuery({ queryKey: recordDetailsKey(share.entity_type, share.entity_id), queryFn: () => t.details(share.entity_id), enabled: false });
    if (!t) return null;
    const d = cached.data;
    return (
        <HoverCard open={open} onOpenChange={setOpen} openDelay={250} closeDelay={120}>
            <HoverCardTrigger asChild>
                <Link to={d?.href ?? t.href(share.entity_id)} className="flex w-full max-w-sm items-center gap-3 rounded-xl border bg-card px-3 py-2 text-card-foreground transition hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <TypeIcon type={share.entity_type} icon={d?.icon} className="size-4 text-primary" />
                    </span>
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium">{d ? d.title : `Shared ${t.label.toLowerCase()}`}</span>
                        <span className="block truncate text-xs text-muted-foreground">{d?.badge ? `${t.label} · ${d.badge}` : `${t.label} · hover for details`}</span>
                    </span>
                </Link>
            </HoverCardTrigger>
            <HoverCardContent side="top" align="start" className="w-72">
                <RecordDetails share={share} open={open} />
            </HoverCardContent>
        </HoverCard>
    );
}

/**
 * A poll shared in a message (15 §5b): the full poll with voting and live results, right in the conversation.
 * @perm docs.polls.read to see it, docs.polls.vote to vote (the card hides what the reader can't do)
 * @api GET /docs/polls/:id · POST /docs/polls/:id/vote · realtime docs.poll_updated
 */
function SharedPollCard({ id }: { id: string }) {
    return (
        <div className="w-full max-w-md rounded-xl border bg-card px-4 py-3 text-card-foreground">
            <PollById id={id} compact showLink />
        </div>
    );
}

export function MessageRecordShares({ shares, className }: { shares: RecordShare[]; className?: string }) {
    if (!shares.length) return null;
    return (
        <div className={cn("mt-1.5 flex flex-col gap-1.5", className)}>
            {shares.map((s) => (s.entity_type === "WIKI_POLL" ? <SharedPollCard key={`${s.entity_type}:${s.entity_id}`} id={s.entity_id} /> : <RecordShareCard key={`${s.entity_type}:${s.entity_id}`} share={s} />))}
        </div>
    );
}

/** Records picked in the composer, before sending. */
export function PendingRecordShares({ records, onRemove }: { records: PendingRecord[]; onRemove: (r: PendingRecord) => void }) {
    if (!records.length) return null;
    return (
        <div className="flex flex-wrap gap-1.5 px-3 pt-2">
            {records.map((r) => {
                const t = SHARE_TYPES[r.entity_type];
                return (
                    <span key={`${r.entity_type}:${r.entity_id}`} className="inline-flex max-w-64 items-center gap-1.5 rounded-full border bg-secondary py-1 pl-2.5 pr-1 text-xs">
                        <TypeIcon type={r.entity_type} icon={r.icon} className="size-3.5 text-muted-foreground" />
                        <span className="truncate">{r.title}</span>
                        <span className="text-muted-foreground">{t.label}</span>
                        <button type="button" aria-label={`Remove ${r.title}`} onClick={() => onRemove(r)} className="flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"><X className="size-3" /></button>
                    </span>
                );
            })}
        </div>
    );
}

/**
 * Pick a record to share in the message (12 §24). Opened from the composer's Share menu on one type; tabs switch between
 * the other readable types of the same group (e.g. CRM: Customers · Contacts · Deals). Search uses each module's list API.
 * @perm each tab needs that type's read permission (see record-share-types.ts)
 */
export function ShareRecordDialog({ open, onOpenChange, initialType, selected, onPick }: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    initialType: ShareableRecordType;
    selected: PendingRecord[];
    onPick: (r: PendingRecord) => void;
}) {
    const readable = useShareableTypes();
    const [type, setType] = useState<ShareableRecordType>(initialType);
    const [lastInitial, setLastInitial] = useState(initialType);
    if (initialType !== lastInitial) { setLastInitial(initialType); setType(initialType); }
    const [search, setSearch] = useState("");
    const q = useDebouncedValue(search, 250);
    const t = SHARE_TYPES[type];
    const siblings = readable.filter((k) => SHARE_TYPES[k].group === t.group);
    const results = useQuery({ queryKey: ["messaging", "share-search", type, q], queryFn: () => t.search(q), enabled: open && readable.includes(type), staleTime: 30_000 });
    const rows: RecordSearchRow[] = results.data ?? [];
    const isPicked = (id: string) => selected.some((s) => s.entity_type === type && s.entity_id === id);

    return (
        <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setSearch(""); }}>
            <DialogContent className="gap-3 p-0 sm:max-w-lg">
                <DialogHeader className="px-5 pt-5">
                    <DialogTitle>Share {t.group === "CRM" || t.group === "Docs" ? `from ${t.group}` : `a ${t.label.toLowerCase()}`}</DialogTitle>
                    <DialogDescription>People in the conversation open it with their own access.</DialogDescription>
                </DialogHeader>
                {siblings.length > 1 && (
                    <Tabs value={type} onValueChange={(v) => setType(v as ShareableRecordType)} className="px-5">
                        <TabsList>{siblings.map((k) => <TabsTrigger key={k} value={k}>{SHARE_TYPES[k].plural}</TabsTrigger>)}</TabsList>
                    </Tabs>
                )}
                <Command shouldFilter={false} className="border-t bg-transparent">
                    <CommandInput value={search} onValueChange={setSearch} placeholder={`Search ${t.plural.toLowerCase()}…`} />
                    <CommandList className="max-h-80">
                        <CommandEmpty>{results.isFetching ? "Searching…" : results.isError ? `Could not load ${t.plural.toLowerCase()}` : search ? "Nothing matches" : `No ${t.plural.toLowerCase()} yet`}</CommandEmpty>
                        <CommandGroup>
                            {rows.map((r) => {
                                const picked = isPicked(r.id);
                                return (
                                    <CommandItem key={r.id} value={r.id} disabled={picked} onSelect={() => { onPick({ entity_type: type, entity_id: r.id, title: r.title, icon: r.icon }); onOpenChange(false); setSearch(""); }} className="gap-3 py-2">
                                        <TypeIcon type={type} icon={r.icon} className="size-4 text-muted-foreground" />
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-[13px]">{r.title}</div>
                                            {r.subtitle && <div className="truncate text-xs text-muted-foreground">{r.subtitle}</div>}
                                        </div>
                                        {picked && <span className="text-xs text-muted-foreground">Added</span>}
                                    </CommandItem>
                                );
                            })}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </DialogContent>
        </Dialog>
    );
}
