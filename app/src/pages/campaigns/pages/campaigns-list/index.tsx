import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, ArchiveRestore, Copy, Layers, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { DataTable, TableToolbar, type DataTableColumn } from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { Can } from "@/components/access/can";
import { useListParams } from "@/hooks/use-list-params";
import { usePermissions } from "@/hooks/use-permission";
import { formatDateTime, formatNumber, personName } from "@/lib/format";
import { useCampaignAction, useCampaigns, useDeleteCampaign } from "@/features/communications/hooks/use-communications";
import type { Campaign } from "@/features/communications/interfaces/communications.interfaces";
import { CampaignStatusFilterOptions } from "@/config/constants/dropdowns/communications/campaign-status-filter.options";
import { CommChannelFilterOptions } from "@/config/constants/dropdowns/communications/comm-channel-form.options";
import { CommArchivedFilterOptions } from "@/config/constants/dropdowns/communications/comm-archived-filter.options";
import { CampaignStatusBadge, ChannelBadge, pct } from "../../components/comm-badges";
import { CampaignPaths } from "../../campaign-paths";

const EDITABLE = ["DRAFT", "PENDING_APPROVAL", "APPROVED"];

/**
 * /campaigns — all campaigns.
 * @perm VIEW communications.campaigns.read · create · update · archive/restore · delete
 * @api GET /communications/campaigns?archived= · POST /:id/duplicate · POST /:id/archive|restore · DELETE /:id
 */
export default function CampaignsListPage() {
    const navigate = useNavigate();
    const { params, setPage, search, setSearch, filters, setFilter } = useListParams();
    const campaigns = useCampaigns(params);
    const archived = filters.archived === "true";
    const { can } = usePermissions();
    const action = useCampaignAction();
    const del = useDeleteCampaign();
    const [archiving, setArchiving] = useState<Campaign | null>(null);
    const [deleting, setDeleting] = useState<Campaign | null>(null);

    const duplicate = (c: Campaign) =>
        action.mutate({ id: c.id, action: "duplicate" }, { onSuccess: (copy) => navigate(CampaignPaths.edit(copy.id)) });

    const columns: DataTableColumn<Campaign>[] = [
        {
            key: "name",
            header: "Campaign",
            cell: (c) => (
                <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">{c.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{c.subject ?? c.body_text?.slice(0, 80) ?? "No content yet"}</div>
                </div>
            ),
        },
        { key: "status", header: "Status", cell: (c) => <CampaignStatusBadge status={c.status} /> },
        { key: "channel", header: "Channel", cell: (c) => <ChannelBadge channel={c.channel} />, hideBelow: "sm" },
        {
            key: "when",
            header: "Sent / scheduled",
            hideBelow: "md",
            cell: (c) => <span className="text-muted-foreground">{formatDateTime(c.completed_at ?? c.started_at ?? c.scheduled_at)}</span>,
        },
        { key: "sent", header: "Sent", cell: (c) => <span className="tabular">{formatNumber(c.sent_count)}</span>, className: "text-right", headerClassName: "text-right", hideBelow: "md" },
        { key: "open", header: "Opens", cell: (c) => <span className="tabular">{c.sent_count ? pct((c.opened_count / (c.delivered_count || c.sent_count)) * 100) : "—"}</span>, className: "text-right", headerClassName: "text-right", hideBelow: "lg" },
        { key: "owner", header: "Owner", cell: (c) => <span className="text-muted-foreground">{c.owner ? personName(c.owner.user) : "—"}</span>, hideBelow: "xl" },
        {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            className: "w-10",
            cell: (c) => (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${c.name}`}>
                            <MoreHorizontal />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        {can("communications.campaigns.update") && EDITABLE.includes(c.status) && (
                            <DropdownMenuItem onSelect={() => navigate(CampaignPaths.edit(c.id))}><Pencil /> Edit</DropdownMenuItem>
                        )}
                        {can("communications.campaigns.create") && <DropdownMenuItem onSelect={() => duplicate(c)}><Copy /> Duplicate</DropdownMenuItem>}
                        {can("communications.campaigns.archive") && (c.archived_at
                            ? <DropdownMenuItem onSelect={() => action.mutate({ id: c.id, action: "restore" })}><ArchiveRestore /> Restore</DropdownMenuItem>
                            : !["SCHEDULED", "SENDING", "PAUSED"].includes(c.status) && <DropdownMenuItem onSelect={() => setArchiving(c)}><Archive /> Archive</DropdownMenuItem>)}
                        {can("communications.campaigns.delete") && c.sent_count === 0 && !["SCHEDULED", "SENDING", "PAUSED"].includes(c.status) && (
                            <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setDeleting(c)}><Trash2 /> Delete</DropdownMenuItem>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            ),
        },
    ];

    return (
        <Page>
            <PageHeader
                title="Campaigns"
                description="Bulk email and SMS to lists and segments, with approval, scheduling and tracking."
                actions={
                    <Can permission="communications.campaigns.create">
                        <Button onClick={() => navigate(CampaignPaths.new)}><Plus /> New campaign</Button>
                    </Can>
                }
            />
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search campaigns…">
                <Select value={filters.status ?? "all"} onValueChange={(v) => setFilter("status", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-44" aria-label="Filter by status"><SelectValue /></SelectTrigger>
                    <SelectContent>{CampaignStatusFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={filters.channel ?? "all"} onValueChange={(v) => setFilter("channel", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-36" aria-label="Filter by channel"><SelectValue /></SelectTrigger>
                    <SelectContent>{CommChannelFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={archived ? "true" : "all"} onValueChange={(v) => setFilter("archived", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-32" aria-label="Active or archived"><SelectValue /></SelectTrigger>
                    <SelectContent>{CommArchivedFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </TableToolbar>
            <DataTable
                columns={columns}
                data={campaigns.data?.data}
                rowKey={(c) => c.id}
                loading={campaigns.isFetching}
                error={campaigns.error}
                onRetry={() => campaigns.refetch()}
                pagination={campaigns.data?.pagination}
                onPageChange={setPage}
                rowHref={(c) => CampaignPaths.detail(c.id)}
                empty={{
                    icon: Layers,
                    title: search || filters.status || filters.channel ? "No campaigns match your filters" : archived ? "No archived campaigns" : "No campaigns yet",
                    description: "Create a campaign, pick a list or segment, write the message and send or schedule it.",
                    action: can("communications.campaigns.create") && !search && !archived ? <Button size="sm" onClick={() => navigate(CampaignPaths.new)}><Plus /> New campaign</Button> : undefined,
                }}
            />
            <ConfirmationDialog
                isOpen={!!archiving}
                onClose={() => setArchiving(null)}
                title={`Archive ${archiving?.name}?`}
                description="Archived campaigns are hidden from the list. Their history and statistics are kept; restore them from the Archived filter."
                confirmText="Archive"
                onConfirm={() => { if (!archiving) return; action.mutate({ id: archiving.id, action: "archive" }); setArchiving(null); }}
            />
            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title={`Move ${deleting?.name} to the trash?`}
                description="You can restore the campaign from the Campaigns trash. After the trash period it is deleted permanently."
                confirmText="Move to trash"
                variant="destructive"
                onConfirm={() => { if (!deleting) return; del.mutate(deleting.id); setDeleting(null); }}
            />
        </Page>
    );
}
