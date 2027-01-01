import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChevronRight, Inbox, Lock, MessagesSquare, PhoneCall } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePermission } from "@/hooks/use-permission";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { Pagination } from "@/components/ui/pagination";
import { cn } from "@/lib/utils";
import { formatRelative, personName } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { ConversationStatusFilterOptions, ConversationViewOptions, SupportChannelTypeOptions } from "@/config/constants/dropdowns/support/support.options";
import { useChannels, useConversationCounts, useConversations } from "@/features/support/hooks/use-support";
import type { ConversationCounts, ConversationListItem } from "@/features/support/interfaces/support.interfaces";
import { PriorityBadge, SlaChip } from "@/components/support/support-badges";
import { LogCallDialog } from "@/pages/support/components/log-call-dialog";
import { Routes } from "@/routes/routes";

interface ConversationListProps {
    selectedId?: string;
    /** The support socket is connected: it pushes list changes, so no polling. */
    live?: boolean;
    view: string;
    status: string;
    search: string;
    page: number;
    onView: (v: string) => void;
    onStatus: (v: string) => void;
    onSearch: (v: string) => void;
    onPage: (p: number) => void;
    hrefFor: (id: string) => string;
}

const customerLabel = (c: ConversationListItem) => c.customer_name || (c.contact ? `${c.contact.first_name} ${c.contact.last_name ?? ""}`.trim() : null) || (c.customer ? personName(c.customer) : null) || c.customer_email || "Unknown customer";

/** Who wrote: portal user, else CRM contact, else email. Null when unknown (never grouped). */
const customerKey = (c: ConversationListItem) => (c.customer ? `u:${c.customer.id}` : c.contact ? `c:${c.contact.id}` : c.customer_email ? `e:${c.customer_email.toLowerCase()}` : null);

/** Groups the page's rows by customer: the newest conversation leads, the customer's others follow it (list order kept). */
function groupByCustomer(rows: ConversationListItem[]) {
    const groups: { lead: ConversationListItem; others: ConversationListItem[] }[] = [];
    const byKey = new Map<string, (typeof groups)[number]>();
    for (const c of rows) {
        const key = customerKey(c);
        const group = key ? byKey.get(key) : undefined;
        if (group) { group.others.push(c); continue; }
        const created = { lead: c, others: [] as ConversationListItem[] };
        groups.push(created);
        if (key) byKey.set(key, created);
    }
    return groups;
}

/** Left pane of the inbox: view (with counts), status, search and the conversation rows. */
export function ConversationList({ selectedId, live = false, view, status, search, page, onView, onStatus, onSearch, onPage, hrefFor }: ConversationListProps) {
    const counts = useConversationCounts(live);
    const list = useConversations({ view, status: status === "all" ? undefined : status, search: search || undefined, page, limit: 30 }, live);
    const count = (id: string) => counts.data?.[id as keyof ConversationCounts];
    // "Log a call" appears once a phone channel is connected (13 §1).
    const canCreate = usePermission("support.conversations.create");
    const canReadChannels = usePermission("support.inboxes.read");
    const canLogCall = canCreate && canReadChannels;
    const channels = useChannels(canLogCall);
    const hasPhone = !!channels.data?.some((c) => c.type === "PHONE" && c.is_active);
    const [callOpen, setCallOpen] = useState(false);
    const navigate = useNavigate();

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="space-y-2 border-b border-border p-3">
                <div className="flex gap-2">
                <Select value={view} onValueChange={onView}>
                    <SelectTrigger className="h-8 min-w-0 flex-1" aria-label="Inbox view">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {ConversationViewOptions.map((o) => (
                            <SelectItem key={o.id} value={o.id}>
                                {o.label}
                                {count(o.id) !== undefined && <span className="ml-1 text-muted-foreground tabular">({count(o.id)})</span>}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {hasPhone && <Button variant="outline" size="sm" className="h-8 shrink-0" onClick={() => setCallOpen(true)} title="Log a phone call"><PhoneCall /> <span className="sr-only sm:not-sr-only">Log a call</span></Button>}
                </div>
                <Tabs value={status} onValueChange={onStatus}>
                    <TabsList className="h-8 w-full">
                        {ConversationStatusFilterOptions.map((o) => <TabsTrigger key={o.id} value={o.id} className="flex-1 px-2 py-0.5 text-xs">{o.label}</TabsTrigger>)}
                    </TabsList>
                </Tabs>
                <Input value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Search conversations…" className="h-8" aria-label="Search conversations" />
            </div>
            {hasPhone && <LogCallDialog open={callOpen} onOpenChange={setCallOpen} onLogged={(id) => navigate(Routes.support.conversation(id))} />}
            <div className="min-h-0 flex-1 overflow-y-auto">
                {list.isLoading ? (
                    <ListSkeleton rows={8} />
                ) : list.error ? (
                    <ErrorState error={list.error} onRetry={() => list.refetch()} />
                ) : !list.data?.data.length ? (
                    <EmptyState compact icon={Inbox} title={search ? "No conversations match" : "Inbox zero"} description={search ? "Try another search." : "Nothing waiting in this view."} />
                ) : (
                    <ul className={cn(list.isFetching && "opacity-80")}>
                        {groupByCustomer(list.data.data).map((g) => (
                            <li key={g.lead.id} className="border-b border-border-soft">
                                <ConversationRow c={g.lead} selected={selectedId === g.lead.id} href={hrefFor(g.lead.id)} />
                                {g.others.length > 0 && <CustomerOthers lead={g.lead} others={g.others} selectedId={selectedId} hrefFor={hrefFor} />}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            {list.data && list.data.pagination.total_pages > 1 && (
                <div className="border-t border-border px-2 py-1.5">
                    <Pagination currentPage={page} totalPages={list.data.pagination.total_pages} onPageChange={onPage} />
                </div>
            )}
        </div>
    );
}

/** One conversation row. `nested`: compact row inside a customer's group. */
function ConversationRow({ c, selected, href, nested = false }: { c: ConversationListItem; selected: boolean; href: string; nested?: boolean }) {
    return (
        <Link
            to={href}
            className={cn("block transition-colors hover:bg-secondary/60", nested ? "py-2 pl-3 pr-3" : "px-3 py-2.5", selected && "bg-secondary")}
            aria-current={selected ? "true" : undefined}
        >
            <div className="flex items-center gap-2">
                {c.unread && <span className="size-2 shrink-0 rounded-full bg-info" aria-label="Unread" />}
                {nested
                    ? <span className={cn("min-w-0 flex-1 truncate text-[12.5px] text-foreground", c.unread && "font-semibold")}>{c.subject || "No subject"}</span>
                    : <span className={cn("min-w-0 flex-1 truncate text-[13px]", c.unread ? "font-semibold text-foreground" : "font-medium text-foreground")}>{customerLabel(c)}</span>}
                <span className="shrink-0 text-[11px] text-muted-foreground">{formatRelative(c.last_message_at ?? c.created_at)}</span>
            </div>
            {!nested && <div className="mt-0.5 truncate text-[12.5px] text-foreground">{c.subject || "No subject"}</div>}
            <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                {c.last_message?.kind === "INTERNAL_NOTE" && <Lock className="size-3 shrink-0 text-warning" />}
                <span className="truncate">{c.last_message?.body ?? ""}</span>
            </div>
            <div className={cn("flex flex-wrap items-center gap-1", nested ? "mt-1" : "mt-1.5")}>
                {!nested && <Badge variant="outline">{getDropdownOptionLabel(SupportChannelTypeOptions, c.channel_type)}</Badge>}
                {c.priority !== "NORMAL" && <PriorityBadge priority={c.priority} />}
                {c.primary_tickets[0] && <Badge variant="neutral">{c.primary_tickets[0].reference}</Badge>}
                {c.primary_tickets.some((t) => t.sla_breached || t.sla_at_risk) && <SlaChip compact breached={c.primary_tickets.some((t) => t.sla_breached)} atRisk />}
                {!nested && <span className="ml-auto"><MemberAvatar person={c.assignee?.user} size="xs" /></span>}
            </div>
        </Link>
    );
}

/**
 * The customer's other conversations on this page, under their newest one: a toggle ("2 more from Anna", unread count),
 * then compact rows on a connecting line. Opens by itself when one of them is selected.
 */
function CustomerOthers({ lead, others, selectedId, hrefFor }: { lead: ConversationListItem; others: ConversationListItem[]; selectedId?: string; hrefFor: (id: string) => string }) {
    const [open, setOpen] = useState(false);
    const expanded = open || others.some((o) => o.id === selectedId);
    const unread = others.filter((o) => o.unread).length;
    const who = customerLabel(lead).split(" ")[0];
    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(!expanded)}
                aria-expanded={expanded}
                className="flex w-full items-center gap-1.5 px-3 pb-2 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
                <ChevronRight className={cn("size-3.5 transition-transform", expanded && "rotate-90")} />
                <MessagesSquare className="size-3.5" />
                {others.length} more from {who}
                {unread > 0 && <Badge variant="info" className="ml-1">{unread} unread</Badge>}
            </button>
            {expanded && (
                <ul className="mb-2 ml-5 border-l-2 border-border">
                    {others.map((o) => <li key={o.id}><ConversationRow nested c={o} selected={selectedId === o.id} href={hrefFor(o.id)} /></li>)}
                </ul>
            )}
        </>
    );
}
