import { useEffect, useState } from "react";
import { EyeOff, Lock, MousePointer2, Timer, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCastVote } from "@/features/boards/hooks/use-board-collab";
import type { BoardFacilitation, BoardVoteSession } from "@/features/boards/interfaces/board-collab.interfaces";
import type { BoardLive } from "../engine/board-live";
import { graphOf, useLiveVersion } from "./design/design-utils";

/** Seconds left on the shared timer (server time corrected), ticking every second. */
export function useTimerLeft(f: BoardFacilitation | undefined) {
    const [now, setNow] = useState(Date.now());
    const skew = f ? Date.parse(f.server_time) - Date.now() : 0;
    useEffect(() => {
        if (!f?.timer || f.timer.paused_left_s !== null) return;
        const t = setInterval(() => setNow(Date.now()), 500);
        return () => clearInterval(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [f?.timer?.ends_at, f?.timer?.paused_left_s]);
    if (!f?.timer) return null;
    if (f.timer.paused_left_s !== null) return f.timer.paused_left_s;
    return Math.max(0, Math.round((Date.parse(f.timer.ends_at ?? "") - (now + skew)) / 1000));
}
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * Everything facilitation shows on the canvas (21 §5): live cursors of the others (unless hidden), the shared timer,
 * the spotlight banner (everyone follows the presenter), the lock notice, private-mode covers over other people's
 * sticky notes, and vote buttons / results on stickies during a vote.
 */
export function CollabOverlays({ live, facilitation, vote, myName, boardId, canVote, onStopFollowing, following }: {
    live: BoardLive; facilitation: BoardFacilitation | undefined; vote: BoardVoteSession | undefined; myName: string; boardId: string; canVote: boolean;
    following: boolean; onStopFollowing: () => void;
}) {
    useLiveVersion(live);
    const left = useTimerLeft(facilitation);
    const page = (live.editor.state as unknown as { currentPageId: string }).currentPageId;
    const peers = live.presence().filter((p) => p.page === page && p.cursor);
    const iAmSpotlight = facilitation?.spotlight?.peer_id === live.peerId;
    const g = graphOf(live);

    // Sticky notes on this page (private mode covers others'; votes target stickies).
    const stickies = (facilitation?.private_mode || vote) ? g.getChildren(page).flatMap((n) => (n.type === "SECTION" ? g.getChildren(n.id) : [n])).filter((n) => n.type === "STICKY") : [];
    const authorOf = (id: string) => g.getChildren(id).find((c) => c.type === "TEXT" && c.name === "Author")?.text ?? "";

    return (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            {facilitation?.private_mode && stickies.filter((s) => authorOf(s.id) !== myName).map((s) => {
                const b = live.nodeBounds(s.id);
                if (!b) return null;
                const p = live.canvasToScreen(b.x, b.y);
                const z = (live.editor.state as unknown as { zoom: number }).zoom;
                return (
                    <div key={s.id} className="absolute flex items-center justify-center rounded-md border bg-muted/95 text-muted-foreground backdrop-blur" style={{ left: p.x, top: p.y, width: b.width * z, height: b.height * z }}>
                        <EyeOff className="size-4" />
                    </div>
                );
            })}
            {vote && vote.status === "OPEN" && stickies.map((s) => <VoteButton key={s.id} live={live} nodeId={s.id} vote={vote} boardId={boardId} canVote={canVote} />)}
            {vote && vote.status === "CLOSED" && vote.results.filter((r) => live.onCurrentPage(r.node_id)).map((r) => {
                const b = live.nodeBounds(r.node_id);
                if (!b) return null;
                const p = live.canvasToScreen(b.x + b.width, b.y + b.height);
                return <span key={r.node_id} className="absolute -translate-x-full -translate-y-full rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground shadow" style={{ left: p.x - 4, top: p.y - 4 }} title={r.voters.map((v) => `${v.name} ×${v.count}`).join(", ") || undefined}>{r.count}</span>;
            })}
            {!facilitation?.hide_cursors && peers.map((p) => {
                const s = live.canvasToScreen(p.cursor!.x, p.cursor!.y);
                return (
                    <div key={p.peer} className="absolute transition-[left,top] duration-200 ease-linear" style={{ left: s.x, top: s.y }}>
                        <MousePointer2 className="size-4 drop-shadow" style={{ color: p.color, fill: p.color }} />
                        <span className="ml-3 rounded px-1.5 py-0.5 text-[10px] font-medium text-white shadow" style={{ backgroundColor: p.color }}>{p.name}</span>
                    </div>
                );
            })}
            <div className="absolute left-1/2 top-2 flex -translate-x-1/2 flex-col items-center gap-1.5">
                {left !== null && (
                    <div className={cn("pointer-events-auto flex items-center gap-1.5 rounded-full border bg-popover px-3 py-1 text-sm font-semibold tabular-nums shadow-md", left === 0 && "border-destructive text-destructive", facilitation?.timer?.paused_left_s !== null && "opacity-70")} role="timer" aria-live="polite">
                        <Timer className="size-4" />{mmss(left)}{facilitation?.timer?.paused_left_s !== null && <span className="text-xs font-normal text-muted-foreground">paused</span>}
                    </div>
                )}
                {facilitation?.spotlight && !iAmSpotlight && (
                    <div className="pointer-events-auto flex items-center gap-2 rounded-full border bg-popover px-3 py-1 text-xs shadow-md">
                        <span className="size-2 rounded-full bg-primary" />
                        {following ? `Following ${facilitation.spotlight.name ?? "the presenter"}` : `${facilitation.spotlight.name ?? "Someone"} is presenting`}
                        <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={onStopFollowing}>{following ? "Stop following" : "Follow"}</Button>
                    </div>
                )}
                {facilitation?.spotlight && iAmSpotlight && <div className="flex items-center gap-2 rounded-full border bg-popover px-3 py-1 text-xs shadow-md"><span className="size-2 animate-pulse rounded-full bg-primary" />Everyone is following you</div>}
                {facilitation?.locked && <div className="flex items-center gap-1.5 rounded-full border bg-popover px-3 py-1 text-xs shadow-md"><Lock className="size-3.5" />Board locked by the facilitator</div>}
                {facilitation?.private_mode && <div className="flex items-center gap-1.5 rounded-full border bg-popover px-3 py-1 text-xs shadow-md"><EyeOff className="size-3.5" />Private mode: others' notes are hidden</div>}
                {vote?.status === "OPEN" && (
                    <div className="flex items-center gap-1.5 rounded-full border bg-popover px-3 py-1 text-xs shadow-md">
                        <Vote className="size-3.5" />{vote.title}: {vote.my_remaining} of {vote.votes_per_person} votes left
                    </div>
                )}
            </div>
        </div>
    );
}

function VoteButton({ live, nodeId, vote, boardId, canVote }: { live: BoardLive; nodeId: string; vote: BoardVoteSession; boardId: string; canVote: boolean }) {
    const cast = useCastVote();
    const b = live.nodeBounds(nodeId);
    if (!b) return null;
    const p = live.canvasToScreen(b.x + b.width, b.y + b.height);
    const mine = vote.my_votes.find((v) => v.node_id === nodeId)?.count ?? 0;
    return (
        <div className="pointer-events-auto absolute flex -translate-x-full -translate-y-full items-center gap-0.5 rounded-full border bg-popover p-0.5 shadow" style={{ left: p.x - 4, top: p.y - 4 }}>
            {mine > 0 && <Button variant="ghost" size="icon" className="size-6 rounded-full text-xs" aria-label="Take back a vote" disabled={!canVote || cast.isPending} onClick={() => cast.mutate({ id: boardId, sessionId: vote.id, node_id: nodeId, delta: -1 })}>−</Button>}
            {mine > 0 && <span className="min-w-4 text-center text-xs font-semibold tabular-nums">{mine}</span>}
            <Button variant={mine ? "default" : "ghost"} size="icon" className="size-6 rounded-full" aria-label="Vote" disabled={!canVote || cast.isPending || vote.my_remaining <= 0} onClick={() => cast.mutate({ id: boardId, sessionId: vote.id, node_id: nodeId, delta: 1 })}><Vote className="size-3.5" /></Button>
        </div>
    );
}
