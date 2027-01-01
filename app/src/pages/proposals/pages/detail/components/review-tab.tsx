import { useState } from "react";
import { Check, CheckCircle2, ListPlus, Lock, MessageSquare, Pencil, RotateCcw, Send, X } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSessionData } from "@/features/session/hooks/use-session";
import { usePermissions } from "@/hooks/use-permission";
import { formatDateTime, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAddProposalComment, useDecideApproval, useEditProposalComment, useProposalComments, useResolveProposalComment } from "@/features/proposals/hooks/use-proposals";
import type { ProposalApproval, ProposalComment, ProposalDetail } from "@/features/proposals/interfaces/proposals.interfaces";
import type { TaskStatusCategory } from "@/features/tasks/interfaces/tasks.interfaces";
import { StatusIcon } from "@/components/tasks/task-badges";
import { CommentTaskDialog } from "./comment-task-dialog";
import { ApprovalDecisionBadge, MemberChip } from "@/components/proposals/proposal-badges";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { Routes } from "@/routes/routes";

type Decision = "APPROVED" | "REJECTED" | "CHANGES_REQUESTED";

/** Approval chain of the shown version (one approval binds one version) + internal / customer comments. */
export function ReviewTab({ proposal, onRequestReview }: { proposal: ProposalDetail; onRequestReview: () => void }) {
    const session = useSessionData();
    const p = usePermissions();
    const me = session?.active_organization?.membership_id;
    const v = proposal.version!;
    const decide = useDecideApproval();
    const [deciding, setDeciding] = useState<{ approval: ProposalApproval; decision: Decision } | null>(null);
    const [comment, setComment] = useState("");

    const approvals = v.approvals;
    const openStep = approvals.filter((a) => a.decision !== "APPROVED").reduce((m, a) => Math.min(m, a.step), Infinity);
    const canDecide = (a: ProposalApproval) => p.can("proposals.proposals.approve") && a.approver_membership_id === me && a.decision === "PENDING" && a.step === openStep && v.status === "IN_REVIEW";

    const submit = () => {
        if (!deciding) return;
        decide.mutate(
            { id: proposal.id, approvalId: deciding.approval.id, decision: deciding.decision, comment: comment || undefined },
            // The approval step shows the decision once recorded; failures toast globally.
            { onSuccess: () => { setDeciding(null); setComment(""); } }
        );
    };

    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <div className="h-fit rounded-lg border border-border bg-card">
                <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
                    <span className="text-[13px] font-medium text-foreground">Approvals · v{v.version_number}</span>
                    {p.can("proposals.proposals.update") && v.status === "DRAFT" && (
                        <Button size="sm" variant="ghost" className="ml-auto" onClick={onRequestReview}><Send /> Request approval</Button>
                    )}
                </div>
                {approvals.length === 0 ? (
                    <p className="px-3 py-6 text-center text-[13px] text-muted-foreground">
                        {v.status === "APPROVED" ? "Approved without steps: no approval rule matched this version." : "No approval requested for this version yet."}
                    </p>
                ) : (
                    <ul className="divide-y divide-border">
                        {approvals.map((a) => (
                            <li key={a.id} className="space-y-2 px-3 py-2.5">
                                <div className="flex flex-wrap items-center gap-2">
                                    <MemberChip member={a.approver} sub={`Step ${a.step}${a.rule_id ? " · by rule" : " · requested manually"}`} />
                                    <span className="ml-auto"><ApprovalDecisionBadge decision={a.decision} /></span>
                                </div>
                                {a.comment && <p className="rounded-md bg-secondary px-2 py-1.5 text-[13px] text-foreground">{a.comment}</p>}
                                {a.decided_at && <p className="text-xs text-muted-foreground">Decided {formatDateTime(a.decided_at)}</p>}
                                {canDecide(a) && (
                                    <div className="flex flex-wrap gap-2">
                                        <Button size="sm" onClick={() => setDeciding({ approval: a, decision: "APPROVED" })}><Check /> Approve</Button>
                                        <Button size="sm" variant="outline" onClick={() => setDeciding({ approval: a, decision: "CHANGES_REQUESTED" })}><RotateCcw /> Request changes</Button>
                                        <Button size="sm" variant="destructive" onClick={() => setDeciding({ approval: a, decision: "REJECTED" })}><X /> Reject</Button>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <CommentsPanel proposal={proposal} />

            <Dialog open={!!deciding} onOpenChange={(o) => !decide.isPending && !o && setDeciding(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{deciding?.decision === "APPROVED" ? "Approve this version?" : deciding?.decision === "REJECTED" ? "Reject this version?" : "Request changes?"}</DialogTitle>
                        <DialogDescription>
                            {proposal.number} v{v.version_number}. {deciding?.decision === "APPROVED" ? "Your approval applies to this version only." : "The version goes back to draft; the owner sees your comment."}
                        </DialogDescription>
                    </DialogHeader>
                    <Textarea aria-label="Comment" rows={4} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={deciding?.decision === "APPROVED" ? "Optional comment" : "What needs to change? (required)"} />
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setDeciding(null)} disabled={decide.isPending}>Cancel</Button>
                        <Button variant={deciding?.decision === "REJECTED" ? "destructive" : "default"} loading={decide.isPending} disabled={deciding?.decision !== "APPROVED" && !comment.trim()} onClick={submit}>
                            {deciding?.decision === "APPROVED" ? "Approve" : deciding?.decision === "REJECTED" ? "Reject" : "Request changes"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function CommentsPanel({ proposal }: { proposal: ProposalDetail }) {
    const p = usePermissions();
    const canInternal = p.can("proposals.comments.internal.read");
    const canReply = p.can("proposals.proposals.update");
    const comments = useProposalComments(proposal.id);
    const add = useAddProposalComment();
    const resolve = useResolveProposalComment();
    const edit = useEditProposalComment();
    const me = useSessionData()?.active_organization?.membership_id;
    const [editing, setEditing] = useState<string | null>(null);
    const [editBody, setEditBody] = useState("");
    const canTask = p.can("tasks.tasks.create");
    const [tasking, setTasking] = useState<ProposalComment | null>(null);
    const [body, setBody] = useState("");
    const [internal, setInternal] = useState(canInternal);
    const canWrite = (internal && canInternal) || (!internal && canReply);

    const post = () =>
        add.mutate(
            { id: proposal.id, body, is_internal: internal, version_id: proposal.version?.id },
            { onSuccess: () => setBody("") } // the comment appears in the list
        );

    return (
        <div className="h-fit rounded-lg border border-border bg-card">
            <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                <MessageSquare className="size-4 text-muted-foreground" />
                <span className="text-[13px] font-medium text-foreground">Comments</span>
                {!canInternal && <span className="ml-auto text-xs text-muted-foreground">Customer thread only</span>}
            </div>
            {comments.isPending ? (
                <div className="space-y-2 p-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
            ) : comments.error ? (
                <ErrorState error={comments.error} onRetry={() => comments.refetch()} />
            ) : !comments.data?.length ? (
                <EmptyState compact title="No comments yet" />
            ) : (
                <ul className="max-h-[420px] divide-y divide-border overflow-y-auto">
                    {comments.data.map((c) => (
                        <li key={c.id} className={cn("space-y-1 px-3 py-2.5", c.resolved_at && "opacity-60")}>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                {c.author_membership_id || c.author ? (
                                    <MemberAvatar person={c.author?.user ?? { display_name: "Former member" }} size="xs" showName />
                                ) : (
                                    // A comment the customer left on the proposal link: the name and email they gave.
                                    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
                                        <MemberAvatar person={{ display_name: c.author_name ?? "Customer", email: c.author_email }} size="xs" showName />
                                        {c.author_email && <a href={`mailto:${c.author_email}`} className="break-all hover:text-foreground hover:underline">{c.author_email}</a>}
                                    </span>
                                )}
                                {c.is_internal ? <Badge variant="warning"><Lock className="size-3" /> Internal</Badge> : <Badge variant="info">Customer thread</Badge>}
                                {c.section && <span>on {c.section.title}</span>}
                                <span>· {formatRelative(c.created_at)}{c.edited_at ? " · edited" : ""}</span>
                                <span className="ml-auto flex items-center gap-0.5">
                                    {/* Only your own staff comments are editable; customer comments never are. */}
                                    {!!me && c.author_membership_id === me && editing !== c.id && (
                                        <Button size="sm" variant="ghost" className="h-6" onClick={() => { setEditing(c.id); setEditBody(c.body); }}><Pencil /> Edit</Button>
                                    )}
                                    {canTask && (
                                        <Button size="sm" variant="ghost" className="h-6" onClick={() => setTasking(c)}><ListPlus /> Task</Button>
                                    )}
                                    {canReply && (
                                        <Button size="sm" variant="ghost" className="h-6" onClick={() => resolve.mutate({ id: proposal.id, commentId: c.id, resolved: !c.resolved_at })}>
                                            <CheckCircle2 /> {c.resolved_at ? "Reopen" : "Resolve"}
                                        </Button>
                                    )}
                                </span>
                            </div>
                            {editing === c.id ? (
                                <div className="space-y-2 pt-1">
                                    <Textarea aria-label="Edit comment" rows={3} autoFocus value={editBody} onChange={(e) => setEditBody(e.target.value)} />
                                    <div className="flex justify-end gap-2">
                                        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                                        <Button size="sm" disabled={!editBody.trim()} onClick={() => { edit.mutate({ id: proposal.id, commentId: c.id, body: editBody.trim() }); setEditing(null); }}>Save</Button>
                                    </div>
                                </div>
                            ) : (
                                <p className="whitespace-pre-wrap text-[13px] text-foreground">{c.body}</p>
                            )}
                            {c.tasks?.length > 0 && (
                                <ul className="flex flex-wrap gap-1.5 pt-1" aria-label="Tasks from this comment">
                                    {c.tasks.map((t) => (
                                        <li key={t.id}>
                                            <Link to={Routes.tasks.task(t.identifier)} className="inline-flex max-w-64 items-center gap-1.5 rounded-md border border-border bg-background px-1.5 py-0.5 text-xs text-foreground hover:bg-accent">
                                                <StatusIcon category={t.status?.category as TaskStatusCategory | undefined} color={t.status?.color} className="size-3.5" />
                                                <span className="shrink-0 whitespace-nowrap font-mono text-muted-foreground">{t.identifier}</span>
                                                <span className="truncate">{t.title}</span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {(canInternal || canReply) && (
                <div className="space-y-2 border-t border-border p-3">
                    <Textarea aria-label="New comment" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder={internal ? "Note for the team (never shown to the customer)" : "Reply visible to the customer on the proposal page"} />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        {canInternal && canReply ? (
                            <label className="flex items-center gap-2 text-[13px] text-foreground"><Switch checked={internal} onCheckedChange={setInternal} /> Internal</label>
                        ) : <span />}
                        <Button size="sm" disabled={!body.trim() || !canWrite} loading={add.isPending} onClick={post}>Comment</Button>
                    </div>
                </div>
            )}
            <CommentTaskDialog proposal={proposal} comment={tasking} onClose={() => setTasking(null)} />
        </div>
    );
}
