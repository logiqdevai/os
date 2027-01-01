import { useState, type ReactNode } from "react";
import { Crosshair, EyeOff, Lock, MousePointer2, Pause, Play, Plus, Square, Timer, Users, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useCloseVote, useSetFacilitation, useStartVote } from "@/features/boards/hooks/use-board-collab";
import type { BoardFacilitation, BoardFacilitationDto, BoardVoteSession } from "@/features/boards/interfaces/board-collab.interfaces";
import { useTimerLeft } from "./collab-overlays";
import { mmss } from "@/lib/format";

const PRESETS = [60, 180, 300, 600];

/**
 * Facilitation (21 §5), for facilitators (Editor role and up): a timer everyone sees, time-boxed voting on sticky notes
 * (N votes per person, named or anonymous; results revealed at the end), spotlight ("everyone follows me"), private
 * mode (others' notes hidden until revealed), lock the board for everyone but the owner and you, and hide cursors.
 * @api PATCH /boards/:id/facilitation · POST /boards/:id/votes · POST …/votes/:sessionId/close
 * @mcp boards_facilitation_set · boards_vote_start · boards_vote_close
 */
export function FacilitationMenu({ boardId, facilitation, vote, peerId, currentPage }: { boardId: string; facilitation: BoardFacilitation; vote: BoardVoteSession | undefined; peerId: string; currentPage: string }) {
    const set = useSetFacilitation();
    const startVote = useStartVote();
    const closeVote = useCloseVote();
    const left = useTimerLeft(facilitation);
    const [minutes, setMinutes] = useState("5");
    const [votes, setVotes] = useState("3");
    const [anon, setAnon] = useState(false);
    const t = facilitation.timer;
    const patch = (dto: BoardFacilitationDto) => set.mutate({ id: boardId, ...dto });
    const active = !!t || !!facilitation.spotlight || facilitation.private_mode || facilitation.locked || facilitation.hide_cursors || vote?.status === "OPEN";

    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant={active ? "secondary" : "ghost"} size="icon" className="size-8 shrink-0" aria-label="Facilitation"><Users className="size-4" /></Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 space-y-3 p-3">
                <div>
                    <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Timer className="size-4" />Timer</div>
                    {t ? (
                        <div className="flex items-center gap-1">
                            <span className="mr-auto text-lg font-semibold tabular-nums">{mmss(left ?? 0)}</span>
                            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => patch({ timer: { action: "add", seconds: 60 } })}><Plus className="size-3" />1 min</Button>
                            {t.paused_left_s !== null
                                ? <Button variant="outline" size="icon" className="size-7" aria-label="Resume" onClick={() => patch({ timer: { action: "resume" } })}><Play className="size-3.5" /></Button>
                                : <Button variant="outline" size="icon" className="size-7" aria-label="Pause" onClick={() => patch({ timer: { action: "pause" } })}><Pause className="size-3.5" /></Button>}
                            <Button variant="outline" size="icon" className="size-7" aria-label="Stop" onClick={() => patch({ timer: { action: "stop" } })}><Square className="size-3.5" /></Button>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <div className="flex gap-1">{PRESETS.map((s) => <Button key={s} variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={() => patch({ timer: { action: "start", duration_s: s } })}>{s / 60} min</Button>)}</div>
                            <div className="flex gap-1">
                                <Input type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="h-7 text-xs" aria-label="Minutes" />
                                <Button size="sm" className="h-7 text-xs" disabled={!Number(minutes)} onClick={() => patch({ timer: { action: "start", duration_s: Math.round(Number(minutes) * 60) } })}>Start</Button>
                            </div>
                        </div>
                    )}
                </div>
                <Separator />
                <div>
                    <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Vote className="size-4" />Voting</div>
                    {vote?.status === "OPEN" ? (
                        <div className="space-y-2 text-xs">
                            <p className="text-muted-foreground">{vote.title} · {vote.voters} people voted · {vote.votes_per_person} per person{vote.anonymous ? " · anonymous" : ""}</p>
                            <Button size="sm" className="h-7 w-full text-xs" disabled={closeVote.isPending} onClick={() => closeVote.mutate({ id: boardId, sessionId: vote.id })}>End vote and show results</Button>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                <Label htmlFor="vpp" className="text-xs font-normal">Votes per person</Label>
                                <Input id="vpp" type="number" min={1} max={20} value={votes} onChange={(e) => setVotes(e.target.value)} className="ml-auto h-7 w-16 text-xs" />
                            </div>
                            <label className="flex items-center justify-between text-xs">Anonymous<Switch checked={anon} onCheckedChange={setAnon} /></label>
                            <Button size="sm" className="h-7 w-full text-xs" disabled={startVote.isPending} onClick={() => startVote.mutate({ id: boardId, title: "Vote", page_key: currentPage || undefined, votes_per_person: Math.min(20, Math.max(1, Number(votes) || 3)), anonymous: anon, duration_s: t ? left ?? undefined : undefined })}>Start a vote on sticky notes</Button>
                            {vote?.status === "CLOSED" && <p className="text-[11px] text-muted-foreground">Results of the last vote are shown on the notes.</p>}
                        </div>
                    )}
                </div>
                <Separator />
                <div className="space-y-2.5 text-sm">
                    <Toggle icon={<Crosshair className="size-4" />} label="Spotlight me" hint="Everyone follows your view" checked={facilitation.spotlight?.peer_id === peerId} onChange={(v) => patch({ spotlight: v ? { peer_id: peerId } : null })} />
                    <Toggle icon={<EyeOff className="size-4" />} label="Private mode" hint="Notes stay hidden from others until you turn it off" checked={facilitation.private_mode} onChange={(v) => patch({ private_mode: v })} />
                    <Toggle icon={<Lock className="size-4" />} label="Lock board" hint="Only the owner and you can edit" checked={facilitation.locked} onChange={(v) => patch({ locked: v })} />
                    <Toggle icon={<MousePointer2 className="size-4" />} label="Hide cursors" hint="Nobody sees the others' cursors" checked={facilitation.hide_cursors} onChange={(v) => patch({ hide_cursors: v })} />
                </div>
            </PopoverContent>
        </Popover>
    );
}

function Toggle({ icon, label, hint, checked, onChange }: { icon: ReactNode; label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
    return (
        <label className="flex items-start gap-2">
            <span className="mt-0.5 text-muted-foreground">{icon}</span>
            <span className="min-w-0 flex-1"><span className="block">{label}</span><span className="block text-xs text-muted-foreground">{hint}</span></span>
            <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
        </label>
    );
}
