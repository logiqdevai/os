import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bot, Check, Crosshair, Loader2, MessageSquare, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/states";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { formatRelative, personName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BoardCommentFilterOptions } from "@/config/constants/dropdowns/boards/boards.options";
import { commentsKey, useAddComment, useBoardComments, useDeleteComment, useReactComment, useResolveComment } from "@/features/boards/hooks/use-boards";
import type { BoardComment, BoardDetail } from "@/features/boards/interfaces/boards.interfaces";

const QUICK_REACTIONS = ["👍", "❤️", "🎉", "👀"];

/**
 * Comments panel (21 §11): threads pinned to the selected layer (or the board), replies, reactions, resolve / reopen.
 * Live: other people's comments arrive through the room (`board:comments` window event → refetch).
 * @perm read boards.boards.read · write boards.comments.create + COMMENTER role
 * @api GET/POST /boards/:id/comments · POST …/resolve · POST …/reactions · DELETE …/:commentId
 * @mcp boards_comments_list · boards_comments_create · boards_comments_resolve
 */
export function CommentsPanel({ board, selectedNodeId, onFocusNode, focusThreadId }: { board: BoardDetail; selectedNodeId: string | null; onFocusNode: (id: string) => void; focusThreadId?: string | null }) {
    const qc = useQueryClient();
    const [filter, setFilter] = useState<string>("open");
    const comments = useBoardComments(board.id, filter);
    const add = useAddComment();
    const [body, setBody] = useState("");
    const canComment = board.capabilities.can_comment;

    useEffect(() => {
        const onLive = (e: Event) => { if ((e as CustomEvent).detail?.board_id === board.id) void qc.invalidateQueries({ queryKey: commentsKey(board.id) }); };
        window.addEventListener("board:comments", onLive);
        return () => window.removeEventListener("board:comments", onLive);
    }, [board.id, qc]);

    const submit = async () => {
        const text = body.trim();
        if (!text) return;
        await add.mutateAsync({ id: board.id, body: text, ...(selectedNodeId ? { node_id: selectedNodeId } : {}) });
        setBody("");
    };

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-center gap-2 border-b p-3">
                <div className="text-sm font-semibold">Comments</div>
                <Select value={filter} onValueChange={setFilter}>
                    <SelectTrigger className="ml-auto h-8 w-32" aria-label="Filter comments"><SelectValue /></SelectTrigger>
                    <SelectContent>{BoardCommentFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                {comments.isPending ? (
                    <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-lg" />)}</div>
                ) : (comments.data ?? []).length === 0 ? (
                    <EmptyState compact icon={MessageSquare} title={filter === "open" ? "No open comments" : "No comments"} description={canComment ? "Select a layer to pin a comment to it, or comment on the whole board." : undefined} />
                ) : (comments.data ?? []).map((t) => <Thread key={t.id} board={board} thread={t} highlight={t.id === focusThreadId || (!!selectedNodeId && t.node_id === selectedNodeId)} onFocusNode={onFocusNode} />)}
            </div>
            {canComment && (
                <div className="space-y-2 border-t p-3">
                    <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={selectedNodeId ? "Comment on the selected layer" : "Comment on the board"} rows={2} className="resize-none" aria-label="New comment"
                        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit(); } }} />
                    <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">{selectedNodeId ? "Pinned to the selection" : "Whole board"}</span>
                        <Button size="sm" onClick={submit} disabled={!body.trim() || add.isPending}>{add.isPending && <Loader2 className="size-4 animate-spin" />}Comment</Button>
                    </div>
                </div>
            )}
        </div>
    );
}

function Thread({ board, thread, highlight, onFocusNode }: { board: BoardDetail; thread: BoardComment; highlight: boolean; onFocusNode: (id: string) => void }) {
    const [reply, setReply] = useState("");
    const add = useAddComment();
    const resolve = useResolveComment();
    const del = useDeleteComment();
    const react = useReactComment();
    const canComment = board.capabilities.can_comment;
    const resolved = !!thread.resolved_at;
    return (
        <div className={cn("rounded-lg border bg-card p-3 text-sm", highlight && "border-primary/60 ring-1 ring-primary/30", resolved && "opacity-75")}>
            <Message board={board} c={thread} onDelete={() => del.mutate({ id: board.id, commentId: thread.id })} onReact={(emoji) => react.mutate({ id: board.id, commentId: thread.id, emoji })}
                actions={
                    <>
                        {thread.node_id && <Button variant="ghost" size="icon" className="size-7" aria-label="Show on canvas" onClick={() => onFocusNode(thread.node_id!)}><Crosshair className="size-3.5" /></Button>}
                        {canComment && <Button variant="ghost" size="icon" className="size-7" aria-label={resolved ? "Reopen" : "Resolve"} onClick={() => resolve.mutate({ id: board.id, commentId: thread.id, resolved: !resolved })}>{resolved ? <RotateCcw className="size-3.5" /> : <Check className="size-3.5" />}</Button>}
                    </>
                } />
            {(thread.replies ?? []).map((r) => (
                <div key={r.id} className="mt-3 border-l-2 pl-3">
                    <Message board={board} c={r} onDelete={() => del.mutate({ id: board.id, commentId: r.id })} onReact={(emoji) => react.mutate({ id: board.id, commentId: r.id, emoji })} />
                </div>
            ))}
            {canComment && (
                <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!reply.trim()) return; await add.mutateAsync({ id: board.id, body: reply.trim(), parent_id: thread.id }); setReply(""); }}>
                    <input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply" aria-label="Reply" className="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                    <Button size="sm" variant="secondary" type="submit" disabled={!reply.trim() || add.isPending}>Reply</Button>
                </form>
            )}
        </div>
    );
}

function Message({ board, c, actions, onDelete, onReact }: { board: BoardDetail; c: BoardComment; actions?: React.ReactNode; onDelete: () => void; onReact: (emoji: string) => void }) {
    const mine = c.author?.id && board.capabilities.can_manage;
    return (
        <div className="group">
            <div className="flex items-center gap-2">
                {c.is_agent ? <span className="flex size-6 items-center justify-center rounded-full bg-muted"><Bot className="size-3.5" /></span> : <MemberAvatar person={c.author?.user} size="sm" />}
                <span className="truncate font-medium">{c.is_agent ? "Agent" : c.author ? personName(c.author.user) : "Someone"}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatRelative(c.created_at)}</span>
                <div className="ml-auto flex items-center">
                    {actions}
                    {mine && <Button variant="ghost" size="icon" className="size-7 opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label="Delete comment" onClick={onDelete}><Trash2 className="size-3.5" /></Button>}
                </div>
            </div>
            <p className="mt-1 whitespace-pre-wrap break-words">{c.body}</p>
            <div className="mt-1 flex flex-wrap gap-1">
                {c.reactions.map((r) => (
                    <button key={r.emoji} type="button" onClick={() => onReact(r.emoji)} className={cn("rounded-full border px-1.5 text-xs", r.mine && "border-primary/50 bg-primary/10")}>{r.emoji} {r.count}</button>
                ))}
                {board.capabilities.can_comment && QUICK_REACTIONS.filter((e) => !c.reactions.some((r) => r.emoji === e)).map((e) => (
                    <button key={e} type="button" onClick={() => onReact(e)} className="rounded-full px-1 text-xs opacity-0 transition group-hover:opacity-60 hover:!opacity-100" aria-label={`React ${e}`}>{e}</button>
                ))}
            </div>
        </div>
    );
}
