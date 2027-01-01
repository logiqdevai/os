import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Archive, ArchiveRestore, Download, Lock, LockOpen, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ErrorState, PageSkeleton } from "@/components/ui/states";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { formatDateTime, personName } from "@/lib/format";
import { useDeletePoll, useExportPoll, usePoll, usePollAction } from "@/features/docs/hooks/use-docs";
import { PollCard } from "@/components/docs/poll-card";
import { PollDialog } from "@/components/docs/poll-dialog";
import { Routes } from "@/routes/routes";

/**
 * /docs/polls/:id — vote and see live results (15 §5b)
 * @perm VIEW docs.polls.read · vote docs.polls.vote · edit / close / reopen / archive: owner or docs.polls.update · delete: owner or docs.polls.delete · export docs.polls.export
 * @api GET /docs/polls/:id · PUT …/vote · PATCH · POST …/close|reopen|archive|unarchive|export · DELETE
 * @mcp docs_polls_get · docs_polls_vote · docs_polls_close
 * @audit wiki_poll.voted|vote_withdrawn|updated|closed|reopened|archived|unarchived|deleted|exported
 * @states loading · not found / no access · closed (no voting) · results hidden (AFTER_VOTE / AFTER_CLOSE)
 */
export default function PollPage() {
    const { id = "" } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const poll = usePoll(id);
    const action = usePollAction();
    const remove = useDeletePoll();
    const exportCsv = useExportPoll();
    const [editing, setEditing] = useState(false);
    const [deleting, setDeleting] = useState(false);

    if (poll.isPending) return <PageSkeleton />;
    if (poll.error) return <Page><ErrorState error={poll.error} onRetry={() => poll.refetch()} /></Page>;
    const p = poll.data;
    const open = p.status === "OPEN";
    const hasMenu = p.can_manage || p.can_delete || p.can_export;

    return (
        <Page width="narrow">
            <PageHeader
                back={{ to: Routes.docs.polls, label: "Polls" }}
                title="Poll"
                meta={p.archived_at ? <Badge variant="warning">Archived</Badge> : open ? <Badge variant="success">Open</Badge> : <Badge variant="neutral">Closed</Badge>}
                actions={
                    <>
                        {p.can_manage && !p.archived_at && (open
                            ? <Button variant="outline" loading={action.isPending} onClick={() => action.mutate({ id, action: "close" })}><Lock /> Close poll</Button>
                            : <Button variant="outline" loading={action.isPending} onClick={() => action.mutate({ id, action: "reopen" })}><LockOpen /> Reopen</Button>)}
                        {hasMenu && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    {p.can_manage && <DropdownMenuItem onSelect={() => setEditing(true)}><Pencil /> Edit</DropdownMenuItem>}
                                    {p.can_export && <DropdownMenuItem onSelect={() => exportCsv.mutate(id)}><Download /> Export results (CSV)</DropdownMenuItem>}
                                    {p.can_manage && (p.archived_at
                                        ? <DropdownMenuItem onSelect={() => action.mutate({ id, action: "unarchive" })}><ArchiveRestore /> Unarchive</DropdownMenuItem>
                                        : <DropdownMenuItem onSelect={() => action.mutate({ id, action: "archive" })}><Archive /> Archive</DropdownMenuItem>)}
                                    {p.can_delete && <><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setDeleting(true)}><Trash2 /> Delete</DropdownMenuItem></>}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </>
                }
            />
            <div className="rounded-xl border border-border bg-card p-5">
                <PollCard poll={p} />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
                {p.owner ? `Created by ${personName(p.owner.user)}` : "Created"} {formatDateTime(p.created_at)}
                {p.space && ` · Space: ${p.space.name}`}
                {p.is_anonymous && " · Votes are anonymous: no one, including the owner, sees who voted for what."}
            </p>
            <PollDialog open={editing} onOpenChange={setEditing} poll={p} />
            <ConfirmationDialog
                isOpen={deleting}
                onClose={() => setDeleting(false)}
                title="Move this poll to the trash?"
                description="The poll and its votes move to the Docs trash; messages that shared it show it as unavailable. You can restore it from the Docs trash until the trash period ends."
                confirmText="Delete poll"
                variant="destructive"
                onConfirm={() => { setDeleting(false); remove.mutate(id, { onSuccess: () => navigate(Routes.docs.polls) }); }}
            />
        </Page>
    );
}
