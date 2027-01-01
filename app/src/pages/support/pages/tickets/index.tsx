import { Link } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Archive, CircleDot, Inbox as InboxIcon, Plus, Signal, Ticket, Timer, UserRound, Waypoints } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { ActiveFilters, FilterMenu, type FilterDef } from "@/components/ui/filter-menu";
import { Can } from "@/components/access/can";
import { useListParams } from "@/hooks/use-list-params";
import { usePermission } from "@/hooks/use-permission";
import { formatRelative } from "@/lib/format";
import {
    TicketAssigneeFilterOptions, TicketPriorityFilterOptions, TicketSlaFilterOptions, TicketSourceFilterOptions, TicketStateFilterOptions,
} from "@/config/constants/dropdowns/support/support.options";
import { useInboxes, useTicketCounts, useTickets } from "@/features/support/hooks/use-support";
import type { TicketCounts, TicketListItem } from "@/features/support/interfaces/support.interfaces";
import { PriorityBadge, SlaChip, TicketStatusBadge } from "@/components/support/support-badges";
import { ArchivedStateOptions } from "@/config/constants/dropdowns/shared/archived-filter.options";
import { Routes } from "@/routes/routes";

const VIEWS: { id: string; label: string; filters: Record<string, string | null>; count: keyof TicketCounts }[] = [
    { id: "open", label: "Open", filters: { state: "open", assignee: null, sla: null }, count: "open" },
    { id: "mine", label: "Mine", filters: { state: "open", assignee: "me", sla: null }, count: "mine" },
    { id: "unassigned", label: "Unassigned", filters: { state: "open", assignee: "unassigned", sla: null }, count: "unassigned" },
    { id: "breached", label: "SLA breached", filters: { state: "open", assignee: null, sla: "breached" }, count: "breached" },
    { id: "resolved", label: "Resolved", filters: { state: "closed", assignee: null, sla: null }, count: "resolved" },
];

/**
 * Tickets — /support/tickets (mockup 13-support `tickets`).
 * @perm VIEW support.tickets.read (scope-limited) · create support.tickets.create
 * @api GET /support/tickets (state, assignee, priority, sla, source, inbox_id, archived) · GET /support/tickets/counts · GET /support/inboxes
 * Filters: the view tabs cover the common cases; everything else (inbox included) sits in one "Filter" menu, applied ones show as chips.
 * Archived (support.tickets.archive to restore, on the ticket page): every state, no view tab selected; picking a tab leaves it.
 */
export default function TicketsPage() {
    const { params, setPage, search, setSearch, filters, setFilter, setFilters } = useListParams();
    const archived = filters.archived === "true";
    const state = filters.state ?? "open";
    const tickets = useTickets({ ...params, state: archived || state === "everything" ? "all" : state });
    const counts = useTicketCounts();
    const canCreate = usePermission("support.tickets.create");
    const canReadInboxes = usePermission("support.inboxes.read");
    const inboxes = useInboxes(canReadInboxes);
    const activeView = archived ? undefined : VIEWS.find((v) => v.filters.state === state && (filters.assignee ?? null) === v.filters.assignee && (filters.sla ?? null) === v.filters.sla)?.id;

    const applyView = (id: string) => {
        const v = VIEWS.find((x) => x.id === id);
        if (!v) return;
        setFilters({ ...v.filters, state: v.filters.state === "open" ? null : v.filters.state, archived: null });
    };

    const filterDefs: FilterDef[] = [
        ...(inboxes.data && inboxes.data.length > 1 ? [{ key: "inbox_id", label: "Inbox", icon: InboxIcon, options: [{ id: "all", label: "Any inbox" }, ...inboxes.data.map((i) => ({ id: i.id, label: i.name }))] }] : []),
        ...(archived ? [] : [{ key: "state", label: "State", icon: CircleDot, options: TicketStateFilterOptions, empty: "open" }]),
        { key: "assignee", label: "Assignee", icon: UserRound, options: TicketAssigneeFilterOptions },
        { key: "priority", label: "Priority", icon: Signal, options: TicketPriorityFilterOptions },
        { key: "sla", label: "SLA", icon: Timer, options: TicketSlaFilterOptions },
        { key: "source", label: "Source", icon: Waypoints, options: TicketSourceFilterOptions },
        { key: "archived", label: "Archived", icon: Archive, options: ArchivedStateOptions },
    ];
    const changeFilter = (key: string, value: string) => setFilter(key, key === "state" && value === "open" ? null : value);
    const clearFilters = () => setFilters(Object.fromEntries(filterDefs.map((f) => [f.key, null])));
    // Chips skip what the selected tab already says (e.g. "Mine" = open + assigned to me).
    const view = VIEWS.find((v) => v.id === activeView);
    const chipDefs = view ? filterDefs.filter((f) => f.key !== "state" && !(view.filters[f.key] ?? null)) : filterDefs;

    const columns: DataTableColumn<TicketListItem>[] = [
        {
            key: "subject",
            header: "Ticket",
            cell: (t) => (
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground tabular">{t.reference}</span>
                        <span className="sm:hidden"><TicketStatusBadge status={t.status} /></span>
                    </div>
                    <Link to={Routes.support.ticket(t.reference)} className="block truncate font-medium text-foreground hover:underline">{t.subject}</Link>
                    <div className="truncate text-xs text-muted-foreground">{t.company?.name ?? t.requester_name ?? t.requester_email ?? "—"}</div>
                </div>
            ),
        },
        { key: "status", header: "Status", cell: (t) => <TicketStatusBadge status={t.status} />, hideBelow: "sm" },
        { key: "priority", header: "Priority", cell: (t) => <PriorityBadge priority={t.priority} />, hideBelow: "md" },
        { key: "sla", header: "SLA", cell: (t) => <SlaChip breached={t.sla_breached} atRisk={t.sla_at_risk} due={t.first_response_due_at ?? t.next_response_due_at ?? t.resolution_due_at} />, hideBelow: "md" },
        { key: "assignee", header: "Assignee", cell: (t) => <MemberAvatar person={t.assignee?.user} showName size="xs" />, hideBelow: "lg" },
        { key: "updated", header: "Updated", cell: (t) => <span className="text-xs text-muted-foreground">{formatRelative(t.updated_at)}</span>, hideBelow: "xl" },
    ];

    return (
        <Page>
            <PageHeader
                title="Tickets"
                description="Structured support cases with priority, SLA and ownership."
                actions={
                    <Can permission="support.tickets.create">
                        <Button asChild><Link to={Routes.support.newTicket}><Plus /> New ticket</Link></Button>
                    </Can>
                }
            />
            <Tabs value={activeView} onValueChange={applyView} className="mb-3">
                <div className="overflow-x-auto"><TabsList className="w-max">
                    {VIEWS.map((v) => (
                        <TabsTrigger key={v.id} value={v.id}>
                            {v.label}
                            {counts.data && <span className="ml-1.5 text-xs text-muted-foreground tabular">{counts.data[v.count]}</span>}
                        </TabsTrigger>
                    ))}
                </TabsList></div>
            </Tabs>
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search reference, subject, customer…">
                <FilterMenu filters={filterDefs} values={filters} onChange={changeFilter} onClear={clearFilters} />
            </TableToolbar>
            <ActiveFilters filters={chipDefs} values={filters} onRemove={(key, empty) => changeFilter(key, empty)} onClear={clearFilters} />
            <DataTable
                columns={columns}
                data={tickets.data?.data}
                rowKey={(t) => t.id}
                loading={tickets.isFetching}
                error={tickets.error}
                onRetry={() => tickets.refetch()}
                pagination={tickets.data?.pagination}
                onPageChange={setPage}
                rowHref={(t) => Routes.support.ticket(t.reference)}
                empty={{
                    icon: Ticket,
                    title: search || chipDefs.some((f) => (filters[f.key] ?? f.empty ?? "all") !== (f.empty ?? "all")) ? "No tickets match these filters" : "No tickets here",
                    description: "Tickets are created from conversations, the client portal or manually.",
                    action: canCreate && !search ? <Button size="sm" asChild><Link to={Routes.support.newTicket}><Plus /> New ticket</Link></Button> : undefined,
                }}
            />
        </Page>
    );
}
