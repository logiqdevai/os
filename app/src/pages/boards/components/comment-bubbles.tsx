import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bot, Check, Loader2, MessageSquare, PanelRight, RotateCcw, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PersonAvatarImage } from "@/components/ui/member-avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { commentsKey, useAddComment, useBoardComments, useResolveComment } from "@/features/boards/hooks/use-boards";
import type { BoardComment, BoardDetail, BoardMember } from "@/features/boards/interfaces/boards.interfaces";
import type { BoardLive } from "../engine/board-live";
import { useLiveVersion } from "./design/design-utils";

const nameOf = (m: BoardMember | null, agent = false) => (agent ? "Agent" : m ? m.user.display_name || [m.user.first_name, m.user.last_name].filter(Boolean).join(" ") || m.user.email : "Someone");
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

/**
 * Comment bubbles on the canvas (21 §11), as in Slack canvases: every layer with open comment threads shows a bubble
 * with the first author and the number of messages at its top-right corner; point comments show where they were
 * pinned. Clicking a bubble opens the thread right there to read, reply or resolve. Bubbles follow pan and zoom and
 * update live when others comment.
 * @perm read boards.boards.read · reply / resolve boards.comments.create + COMMENTER
 */
export function CommentBubbles({ live, board, currentPage, onOpenPanel }: { live: BoardLive; board: BoardDetail; currentPage: string; onOpenPanel: (threadId: string) => void }) {
    useLiveVersion(live);
    const qc = useQueryClient();
    const comments = useBoardComments(board.id, "open");
    useEffect(() => {
        const onLive = (e: Event) => { if ((e as CustomEvent).detail?.board_id === board.id) void qc.invalidateQueries({ queryKey: commentsKey(board.id) }); };
        window.addEventListener("board:comments", onLive);
        return () => window.removeEventListener("board:comments", onLive);
    }, [board.id, qc]);

    // One bubble per layer (all its threads) or per pinned point.
    const groups = new Map<string, { x: number; y: number; threads: BoardComment[] }>();
    for (const t of comments.data ?? []) {
        if (t.node_id) {
            if (!live.onCurrentPage(t.node_id)) continue;
            const b = live.nodeBounds(t.node_id);
            if (!b) continue;
            const p = live.canvasToScreen(b.x + b.width, b.y);
            const g = groups.get(`n:${t.node_id}`) ?? { x: p.x, y: p.y, threads: [] };
            g.threads.push(t);
            groups.set(`n:${t.node_id}`, g);
        } else if (t.x !== null && t.y !== null && (!t.page_key || t.page_key === currentPage)) {
            const p = live.canvasToScreen(t.x, t.y);
            groups.set(`p:${t.id}`, { x: p.x, y: p.y, threads: [t] });
        }
    }

    return (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-label="Comments on the canvas">
            {[...groups.entries()].map(([key, g]) => <Bubble key={key} board={board} x={g.x} y={g.y} threads={g.threads} onOpenPanel={onOpenPanel} onFocus={() => { const nid = g.threads[0].node_id; if (nid) live.select([nid]); }} />)}
        </div>
    );
}

/** Author photo (initials when there is none); agents get a bot icon. */
function Author({ member, agent, size }: { member: BoardMember | null; agent: boolean; size: "xs" | "sm" }) {
    if (agent) return <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-muted", size === "xs" ? "size-5" : "size-6")}><Bot className="size-3" /></span>;
    return <PersonAvatarImage person={member?.user ?? null} size={size} className="shrink-0" />;
}

function Bubble({ board, x, y, threads, onOpenPanel, onFocus }: { board: BoardDetail; x: number; y: number; threads: BoardComment[]; onOpenPanel: (threadId: string) => void; onFocus: () => void }) {
    const [open, setOpen] = useState(false);
    const count = threads.reduce((n, t) => n + 1 + (t.replies?.length ?? 0), 0);
    const first = threads[0];
    return (
        <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) onFocus(); }}>
            <PopoverTrigger asChild>
                <button type="button" aria-label={`${count} comment${count === 1 ? "" : "s"}`}
                    className={cn("pointer-events-auto absolute flex -translate-y-full items-center gap-1 rounded-full rounded-bl-none border bg-popover py-0.5 pl-0.5 pr-2 text-xs font-medium text-popover-foreground shadow-md transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", open && "ring-2 ring-primary")}
                    style={{ left: x + 2, top: y - 2 }}>
                    <Author member={first.author} agent={first.is_agent} size="xs" />
                    {count}
                </button>
            </PopoverTrigger>
            <PopoverContent side="right" align="start" className="w-80 p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
                <div className="max-h-[min(28rem,60dvh)] divide-y overflow-y-auto">
                    {threads.map((t) => <ThreadCard key={t.id} board={board} thread={t} onOpenPanel={() => { setOpen(false); onOpenPanel(t.id); }} />)}
                </div>
            </PopoverContent>
        </Popover>
    );
}

function ThreadCard({ board, thread, onOpenPanel }: { board: BoardDetail; thread: BoardComment; onOpenPanel: () => void }) {
    const add = useAddComment();
    const resolve = useResolveComment();
    const [reply, setReply] = useState("");
    const canComment = board.capabilities.can_comment;
    const send = async () => {
        const body = reply.trim();
        if (!body) return;
        await add.mutateAsync({ id: board.id, body, parent_id: thread.id });
        setReply("");
    };
    return (
        <div className="p-3">
            <div className="mb-2 flex items-center gap-1">
                <MessageSquare className="size-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Thread</span>
                <div className="ml-auto flex">
                    {canComment && (
                        <Button variant="ghost" size="icon" className="size-7" aria-label={thread.resolved_at ? "Reopen" : "Resolve"} disabled={resolve.isPending} onClick={() => resolve.mutate({ id: board.id, commentId: thread.id, resolved: !thread.resolved_at })}>
                            {thread.resolved_at ? <RotateCcw className="size-3.5" /> : <Check className="size-3.5" />}
                        </Button>
                    )}
                    <Button variant="ghost" size="icon" className="size-7" aria-label="Open in comments panel" onClick={onOpenPanel}><PanelRight className="size-3.5" /></Button>
                </div>
            </div>
            <ul className="space-y-2.5">
                {[thread, ...(thread.replies ?? [])].map((m) => (
                    <li key={m.id} className="flex gap-2">
                        <Author member={m.author} agent={m.is_agent} size="sm" />
                        <div className="min-w-0 flex-1">
                            <div className="flex items-baseline gap-1.5"><span className="truncate text-xs font-semibold">{nameOf(m.author, m.is_agent)}</span><span className="shrink-0 text-[10px] text-muted-foreground">{when(m.created_at)}</span></div>
                            <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>
                        </div>
                    </li>
                ))}
            </ul>
            {canComment && (
                <div className="mt-2 flex items-end gap-1">
                    <Textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={1} placeholder="Reply…" className="min-h-8 resize-none text-sm" aria-label="Reply"
                        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } e.stopPropagation(); }} />
                    <Button size="icon" className="size-8 shrink-0" aria-label="Send reply" disabled={!reply.trim() || add.isPending} onClick={() => void send()}>
                        {add.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <SendHorizontal className="size-3.5" />}
                    </Button>
                </div>
            )}
        </div>
    );
}
