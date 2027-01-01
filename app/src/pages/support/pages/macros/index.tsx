import { useState } from "react";
import { MessageSquareText, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useListParams } from "@/hooks/use-list-params";
import { usePermission } from "@/hooks/use-permission";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { useSessionData } from "@/features/session/hooks/use-session";
import { CannedScopeFilterOptions, CannedScopeOptions } from "@/config/constants/dropdowns/support/support.options";
import { useCannedResponses, useDeleteCannedResponse } from "@/features/support/hooks/use-support";
import type { CannedResponse } from "@/features/support/interfaces/support.interfaces";
import { CannedResponseDialog } from "@/pages/support/components/canned-response-dialog";

/**
 * Saved replies — /support/macros (mockup 13-support `macros`).
 * @perm VIEW + personal support.conversations.reply · shared (organization/team) support.canned_responses.manage
 */
export default function MacrosPage() {
    const { params, setPage, search, setSearch, filters, setFilter } = useListParams();
    const list = useCannedResponses(params);
    const remove = useDeleteCannedResponse();
    const session = useSessionData();
    const canManageShared = usePermission("support.canned_responses.manage");
    const canReply = usePermission("support.conversations.reply");
    const [editing, setEditing] = useState<CannedResponse | null>(null);
    const [open, setOpen] = useState(false);
    const [deleting, setDeleting] = useState<CannedResponse | null>(null);
    const me = session?.active_organization?.membership_id;
    const canEdit = (c: CannedResponse) => (c.scope === "PERSONAL" ? c.owner_membership_id === me : canManageShared);

    const columns: DataTableColumn<CannedResponse>[] = [
        {
            key: "name",
            header: "Reply",
            cell: (c) => (
                <div className="min-w-0">
                    <div className="flex items-center gap-2"><span className="truncate font-medium text-foreground">{c.name}</span>{c.shortcut && <code className="text-xs text-muted-foreground">{c.shortcut}</code>}</div>
                    <div className="truncate text-xs text-muted-foreground">{c.body}</div>
                </div>
            ),
        },
        { key: "scope", header: "Shared with", cell: (c) => <Badge variant={c.scope === "PERSONAL" ? "neutral" : "info"}>{c.scope === "TEAM" && c.team ? c.team.name : getDropdownOptionLabel(CannedScopeOptions, c.scope)}</Badge>, hideBelow: "sm" },
        { key: "category", header: "Category", cell: (c) => c.category ?? <span className="text-ash">—</span>, hideBelow: "md" },
        { key: "used", header: "Used", cell: (c) => <span className="tabular">{c.usage_count}</span>, hideBelow: "lg", className: "text-right", headerClassName: "text-right" },
        {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            className: "w-10",
            cell: (c) =>
                canEdit(c) && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${c.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => { setEditing(c); setOpen(true); }}><Pencil /> Edit</DropdownMenuItem>
                            <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setDeleting(c)}><Trash2 /> Move to trash</DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                ),
        },
    ];

    return (
        <Page>
            <PageHeader
                title="Saved replies"
                description="Reusable answers with placeholders like {{customer.first_name}} and {{ticket.reference}}."
                actions={canReply && <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus /> New reply</Button>}
            />
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search saved replies…">
                <Select value={filters.scope ?? "all"} onValueChange={(v) => setFilter("scope", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-36" aria-label="Scope"><SelectValue /></SelectTrigger>
                    <SelectContent>{CannedScopeFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </TableToolbar>
            <DataTable
                columns={columns}
                data={list.data?.data}
                rowKey={(c) => c.id}
                loading={list.isFetching}
                error={list.error}
                onRetry={() => list.refetch()}
                pagination={list.data?.pagination}
                onPageChange={setPage}
                onRowClick={(c) => { if (canEdit(c)) { setEditing(c); setOpen(true); } }}
                empty={{ icon: MessageSquareText, title: search ? "No saved replies match" : "No saved replies yet", description: "Save answers you send often and insert them from the composer.", action: !search && canReply && <Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}><Plus /> New reply</Button> }}
            />
            <CannedResponseDialog open={open} onOpenChange={setOpen} canned={editing} />
            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title={`Move "${deleting?.name}" to the trash?`}
                description="It disappears from the composer for everyone it was shared with. You can restore it from the Support trash; after the trash period it is deleted permanently."
                confirmText="Move to trash"
                variant="destructive"
                onConfirm={() => { if (!deleting) return; remove.mutate(deleting.id); setDeleting(null); }}
            />
        </Page>
    );
}
