import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Vote } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MemberCell } from "@/components/ui/member-avatar";
import { useListParams } from "@/hooks/use-list-params";
import { usePermission } from "@/hooks/use-permission";
import { formatDate } from "@/lib/format";
import { WikiPollStatusFilterOptions } from "@/config/constants/dropdowns/docs/docs.options";
import { usePolls } from "@/features/docs/hooks/use-docs";
import type { WikiPoll } from "@/features/docs/interfaces/docs.interfaces";
import { PollDialog } from "@/components/docs/poll-dialog";
import { pollMeta } from "@/components/docs/poll-card";
import { ArchivedFilterOptions } from "@/config/constants/dropdowns/shared/archived-filter.options";
import { Routes } from "@/routes/routes";

/**
 * /docs/polls?status=&archived= — polls of the organization (15 §5b): open and closed, created here or from a chat; "Archived" lists archived polls (unarchive from the poll's ⋯ menu).
 * @perm VIEW docs.polls.read · New poll docs.polls.create
 * @api GET /docs/polls?status&search&mine · POST /docs/polls
 * @mcp docs_polls_list · docs_polls_create
 * @states loading · empty (no polls yet) · error with retry
 */
export default function PollsPage() {
    const navigate = useNavigate();
    const { params, setPage, search, setSearch, filters, setFilter } = useListParams();
    const polls = usePolls(params);
    const canCreate = usePermission("docs.polls.create");
    const [open, setOpen] = useState(false);

    const columns: DataTableColumn<WikiPoll>[] = [
        { key: "question", header: "Poll", cell: (p) => <div className="min-w-0"><div className="truncate font-medium text-foreground">{p.question}</div><div className="truncate text-xs text-muted-foreground">{pollMeta(p)}</div></div> },
        { key: "status", header: "Status", cell: (p) => (p.archived_at ? <Badge variant="warning">Archived</Badge> : p.status === "OPEN" ? <Badge variant="success">Open</Badge> : <Badge variant="neutral">Closed</Badge>), hideBelow: "sm" },
        { key: "voters", header: "Voters", cell: (p) => <span className="tabular">{p.total_voters ?? "—"}</span>, hideBelow: "sm" },
        { key: "owner", header: "Created by", cell: (p) => <MemberCell person={p.owner?.user} subtitle={formatDate(p.created_at)} size="sm" emptyLabel="—" />, hideBelow: "md" },
    ];

    return (
        <Page>
            <PageHeader title="Polls" description="Quick questions for the team, with live results." actions={canCreate && <Button onClick={() => setOpen(true)}><Plus /> New poll</Button>} />
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search polls…">
                <Select value={filters.status ?? "all"} onValueChange={(v) => setFilter("status", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-36" aria-label="Filter by status"><SelectValue /></SelectTrigger>
                    <SelectContent>{WikiPollStatusFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={filters.archived === "true" ? "archived" : "active"} onValueChange={(v) => setFilter("archived", v === "archived" ? "true" : null)}>
                    <SelectTrigger className="h-8 w-full sm:w-28" aria-label="Archived"><SelectValue /></SelectTrigger>
                    <SelectContent>{ArchivedFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </TableToolbar>
            <DataTable
                columns={columns}
                data={polls.data?.data}
                rowKey={(p) => p.id}
                loading={polls.isFetching}
                error={polls.error}
                onRetry={() => polls.refetch()}
                pagination={polls.data?.pagination}
                onPageChange={setPage}
                rowHref={(p) => Routes.docs.poll(p.id)}
                empty={{ icon: Vote, title: "No polls yet", description: "Create a poll to ask the team a quick question." }}
            />
            <PollDialog open={open} onOpenChange={setOpen} onSaved={(p) => navigate(Routes.docs.poll(p.id))} />
        </Page>
    );
}
