import { useState } from "react";
import { Check, ClipboardCheck, Loader2, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/ui/states";
import { usePermission } from "@/hooks/use-permission";
import { cn } from "@/lib/utils";
import { useBoardDirectory } from "@/features/boards/hooks/use-boards";
import { useBoardReviews, useCancelReview, useCreateReview, useDecideReview } from "@/features/boards/hooks/use-board-collab";
import type { BoardReview, BoardReviewStatus } from "@/features/boards/interfaces/board-collab.interfaces";
import type { BoardDetail } from "@/features/boards/interfaces/boards.interfaces";
import type { BoardLive } from "../engine/board-live";
import { graphOf, selectedNodes, useLiveVersion } from "./design/design-utils";
import { screenOf } from "./design/prototype";

const STATUS: Record<BoardReviewStatus, { label: string; tone: string }> = {
    OPEN: { label: "Open", tone: "bg-[color:var(--chart-1)]/15 text-[color:var(--chart-1)]" },
    APPROVED: { label: "Approved", tone: "bg-[color:var(--chart-2)]/15 text-[color:var(--chart-2)]" },
    CHANGES_REQUESTED: { label: "Changes requested", tone: "bg-[color:var(--chart-4)]/15 text-[color:var(--chart-4)]" },
    CANCELLED: { label: "Cancelled", tone: "bg-muted text-muted-foreground" },
};

/**
 * Design review (21 §11): ask members to review selected frames; reviewers approve or request changes per frame, and
 * each decision records the version it was made on. Frames under review show "In review" in Inspect.
 * @perm boards.reviews.manage (+ COMMENTER to request; requested reviewers decide)
 * @api GET/POST /boards/:id/reviews · POST …/reviews/:reviewId/decisions · POST …/cancel
 * @mcp boards_reviews_list · boards_review_request · boards_review_decide
 */
export function ReviewsPanel({ board, live }: { board: BoardDetail; live: BoardLive | null }) {
    const reviews = useBoardReviews(board.id);
    const canManage = usePermission("boards.reviews.manage");
    const [creating, setCreating] = useState(false);
    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-center gap-2 border-b p-3">
                <div className="text-sm font-semibold">Design reviews</div>
                {canManage && board.capabilities.can_comment && !creating && <Button size="sm" className="ml-auto h-7 text-xs" onClick={() => setCreating(true)}><Plus className="size-3.5" />Request</Button>}
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                {creating && live && <RequestForm board={board} live={live} onDone={() => setCreating(false)} />}
                {reviews.isPending ? <Skeleton className="h-24" /> : (reviews.data ?? []).length === 0 && !creating ? (
                    <EmptyState compact icon={ClipboardCheck} title="No reviews yet" description={canManage ? "Select frames and request a review from your team." : undefined} />
                ) : (reviews.data ?? []).map((r) => <ReviewCard key={r.id} board={board} review={r} live={live} canManage={canManage} />)}
            </div>
        </div>
    );
}

function RequestForm({ board, live, onDone }: { board: BoardDetail; live: BoardLive; onDone: () => void }) {
    useLiveVersion(live);
    const create = useCreateReview();
    const [q, setQ] = useState("");
    const [title, setTitle] = useState("");
    const [message, setMessage] = useState("");
    const [reviewers, setReviewers] = useState<string[]>([]);
    const dir = useBoardDirectory(q);
    const frames = [...new Map(selectedNodes(live).map((n) => screenOf(live, n) ?? n).map((f) => [f.id, f])).values()];
    const page = (live.editor.state as unknown as { currentPageId: string }).currentPageId;
    return (
        <div className="space-y-2 rounded-md border p-2">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What to review (e.g. Checkout v2)" className="h-8 text-sm" aria-label="Review title" maxLength={200} />
            <div className="rounded bg-muted/60 p-2 text-xs">
                {frames.length ? <>{frames.length} frame{frames.length > 1 ? "s" : ""}: {frames.map((f) => f.name).join(", ")}</> : <span className="text-muted-foreground">Select the frames to review on the canvas.</span>}
            </div>
            <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Reviewers" className="h-8 pl-7 text-xs" aria-label="Search reviewers" />
            </div>
            <div className="max-h-40 overflow-y-auto rounded border">
                {(dir.data?.members ?? []).map((m) => {
                    const name = m.user.display_name || [m.user.first_name, m.user.last_name].filter(Boolean).join(" ") || m.user.email;
                    return (
                        <label key={m.id} className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-xs hover:bg-accent">
                            <Checkbox checked={reviewers.includes(m.id)} onCheckedChange={(v) => setReviewers((r) => (v ? [...r, m.id] : r.filter((x) => x !== m.id)))} />
                            <span className="truncate">{name}</span>
                        </label>
                    );
                })}
            </div>
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Message (optional)" rows={2} className="text-xs" maxLength={4000} />
            <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={onDone}>Cancel</Button>
                <Button size="sm" className="h-7 text-xs" disabled={!title.trim() || !frames.length || !reviewers.length || create.isPending}
                    onClick={async () => { await create.mutateAsync({ id: board.id, title: title.trim(), message: message.trim() || undefined, page_key: page, node_ids: frames.map((f) => f.id), reviewer_membership_ids: reviewers }); onDone(); }}>
                    {create.isPending && <Loader2 className="size-3.5 animate-spin" />}Request review
                </Button>
            </div>
        </div>
    );
}

function ReviewCard({ board, review, live, canManage }: { board: BoardDetail; review: BoardReview; live: BoardLive | null; canManage: boolean }) {
    const decide = useDecideReview();
    const cancel = useCancelReview();
    const [note, setNote] = useState("");
    const s = STATUS[review.status];
    const g = live ? graphOf(live) : null;
    const open = review.status !== "CANCELLED";
    return (
        <div className="space-y-2 rounded-md border p-2.5 text-xs">
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{review.title}</div>
                    <div className="text-muted-foreground">by {review.requested_by?.name ?? "someone"} · {new Date(review.created_at).toLocaleDateString()}</div>
                </div>
                <span className={cn("shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium", s.tone)}>{s.label}</span>
            </div>
            {review.message && <p className="whitespace-pre-wrap">{review.message}</p>}
            <ul className="space-y-1.5">
                {review.node_ids.map((nid) => {
                    const name = g?.getNode(nid)?.name ?? "Deleted frame";
                    return (
                        <li key={nid} className="rounded bg-muted/50 p-1.5">
                            <button type="button" className="truncate font-medium hover:underline" onClick={() => live?.selectNode(nid)}>{name}</button>
                            <div className="mt-1 flex flex-wrap gap-1">
                                {review.reviewers.map((r) => {
                                    const d = review.decisions.find((x) => x.node_id === nid && x.reviewer?.membership_id === r.membership_id);
                                    return (
                                        <span key={r.membership_id} title={d?.note ?? undefined} className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px]", d?.decision === "APPROVED" ? STATUS.APPROVED.tone : d?.decision === "CHANGES_REQUESTED" ? STATUS.CHANGES_REQUESTED.tone : "bg-background text-muted-foreground")}>
                                            {d?.decision === "APPROVED" ? <Check className="size-3" /> : d?.decision === "CHANGES_REQUESTED" ? <X className="size-3" /> : null}{r.name}
                                        </span>
                                    );
                                })}
                            </div>
                            {review.i_am_reviewer && open && canManage && (
                                <div className="mt-1.5 flex gap-1">
                                    <Button size="sm" variant="outline" className="h-6 flex-1 text-[11px]" disabled={decide.isPending} onClick={() => decide.mutate({ id: board.id, reviewId: review.id, node_id: nid, decision: "APPROVED", note: note.trim() || undefined })}><Check className="size-3" />Approve</Button>
                                    <Button size="sm" variant="outline" className="h-6 flex-1 text-[11px]" disabled={decide.isPending} onClick={() => decide.mutate({ id: board.id, reviewId: review.id, node_id: nid, decision: "CHANGES_REQUESTED", note: note.trim() || undefined })}><X className="size-3" />Changes</Button>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
            {review.i_am_reviewer && open && canManage && (
                <>
                    <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the requester (optional)" rows={2} className="text-xs" />
                    {review.node_ids.length > 1 && <Button size="sm" className="h-7 w-full text-xs" disabled={decide.isPending} onClick={() => decide.mutate({ id: board.id, reviewId: review.id, decision: "APPROVED", note: note.trim() || undefined })}>Approve all frames</Button>}
                </>
            )}
            {open && review.status === "OPEN" && (canManage && (review.requested_by?.membership_id === undefined || board.capabilities.can_manage || !review.i_am_reviewer)) && (
                <Button variant="ghost" size="sm" className="h-6 text-[11px] text-muted-foreground" disabled={cancel.isPending} onClick={() => cancel.mutate({ id: board.id, reviewId: review.id })}>Cancel review</Button>
            )}
        </div>
    );
}
