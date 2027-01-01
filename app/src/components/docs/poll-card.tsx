import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, EyeOff, Lock, Vote } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MemberAvatarStack } from "@/components/ui/member-avatar";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import { usePoll, useVotePoll } from "@/features/docs/hooks/use-docs";
import type { WikiPoll } from "@/features/docs/interfaces/docs.interfaces";
import { Routes } from "@/routes/routes";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "Anonymous · Pick up to 2 · Closes 3 Jan, 17:00" */
export function pollMeta(p: WikiPoll) {
    return [
        p.is_anonymous ? "Anonymous" : null,
        p.allow_multiple ? (p.max_choices ? `Pick up to ${p.max_choices}` : "Pick any") : "Pick one",
        p.status === "CLOSED" ? (p.closed_at || p.closes_at ? `Closed ${formatDateTime(p.closed_at ?? p.closes_at)}` : "Closed") : p.closes_at ? `Closes ${formatDateTime(p.closes_at)}` : null,
    ].filter(Boolean).join(" · ");
}

function hiddenResultsText(p: WikiPoll) {
    if (p.results_visibility === "AFTER_CLOSE") return "Results show when the poll closes.";
    return "Vote to see the results.";
}

/**
 * A poll with inline voting and live results (15 §5b). Used on the poll page and, by id, wherever a poll is shared.
 * Single choice votes on click; multiple choice ticks options and saves with Vote. Counts appear per the poll's
 * results setting; named polls show voter avatars.
 * @perm read docs.polls.read · vote docs.polls.vote (can_vote from the API)
 * @api GET /docs/polls/:id · PUT /docs/polls/:id/vote · realtime docs.poll_updated → refetch
 */
export function PollCard({ poll, compact, showLink }: { poll: WikiPoll; compact?: boolean; showLink?: boolean }) {
    const vote = useVotePoll();
    const [picked, setPicked] = useState<string[]>(poll.my_option_ids);
    const mineKey = poll.my_option_ids.join(",");
    useEffect(() => { setPicked(poll.my_option_ids); }, [poll.id, mineKey]); // eslint-disable-line react-hooks/exhaustive-deps
    const voted = poll.my_option_ids.length > 0;
    const dirty = picked.slice().sort().join(",") !== poll.my_option_ids.slice().sort().join(",");
    const atLimit = poll.allow_multiple && !!poll.max_choices && picked.length >= poll.max_choices;
    const max = Math.max(1, ...poll.options.map((o) => o.vote_count ?? 0));

    const choose = (id: string) => {
        if (!poll.can_vote || vote.isPending) return;
        if (!poll.allow_multiple) {
            const next = poll.my_option_ids[0] === id && poll.allow_vote_change ? [] : [id];
            setPicked(next);
            vote.mutate({ id: poll.id, option_ids: next });
            return;
        }
        setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : atLimit ? cur : [...cur, id]));
    };

    return (
        <div className={cn("space-y-3", compact && "space-y-2.5")}>
            <div className="space-y-1">
                <div className="flex items-start gap-2">
                    <Vote className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    <div className={cn("min-w-0 flex-1 font-medium text-foreground", compact ? "text-[13.5px]" : "text-[15px]")}>{poll.question}</div>
                    {poll.status === "CLOSED" && <Badge variant="neutral" className="shrink-0"><Lock className="size-3" /> Closed</Badge>}
                </div>
                {poll.description && !compact && <p className="text-[13px] text-muted-foreground">{poll.description}</p>}
                <div className="text-xs text-muted-foreground">{pollMeta(poll)}</div>
            </div>
            <ul className="space-y-1.5" role={poll.allow_multiple ? "group" : "radiogroup"} aria-label={poll.question}>
                {poll.options.map((o) => {
                    const on = picked.includes(o.id);
                    const pct = poll.results_visible && poll.total_voters ? Math.round(((o.vote_count ?? 0) / poll.total_voters) * 100) : 0;
                    const disabled = !poll.can_vote || vote.isPending || (poll.allow_multiple && atLimit && !on);
                    return (
                        <li key={o.id}>
                            <button
                                type="button"
                                role={poll.allow_multiple ? "checkbox" : "radio"}
                                aria-checked={on}
                                disabled={disabled}
                                onClick={() => choose(o.id)}
                                className={cn(
                                    "relative flex w-full items-center gap-2.5 overflow-hidden rounded-lg border px-3 py-2 text-left text-[13px] transition",
                                    on ? "border-primary/60 bg-primary/5" : "border-border bg-card",
                                    !disabled && "hover:border-primary/40",
                                    disabled && !poll.can_vote && "cursor-default",
                                )}
                            >
                                {poll.results_visible && <span aria-hidden className="absolute inset-y-0 left-0 bg-primary/10 transition-[width]" style={{ width: `${((o.vote_count ?? 0) / max) * 100}%` }} />}
                                <span className={cn("relative flex size-4 shrink-0 items-center justify-center border", poll.allow_multiple ? "rounded" : "rounded-full", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50")}>
                                    {on && <Check className="size-3" />}
                                </span>
                                <span className="relative min-w-0 flex-1 truncate text-foreground">{o.label}</span>
                                {o.voters && o.voters.length > 0 && !compact && <MemberAvatarStack people={o.voters} max={4} size="xs" className="relative" />}
                                {poll.results_visible && <span className="relative shrink-0 text-xs tabular text-muted-foreground">{o.vote_count} · {pct}%</span>}
                            </button>
                        </li>
                    );
                })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                    {poll.results_visible ? plural(poll.total_voters ?? 0, "voter") : <><EyeOff className="size-3.5" /> {hiddenResultsText(poll)}</>}
                    {voted && <span>· You voted{!poll.allow_vote_change && " (final)"}</span>}
                    {!poll.can_vote && poll.status === "OPEN" && !voted && <span>· You can’t vote on this poll</span>}
                </span>
                <span className="flex items-center gap-2">
                    {showLink && <Link to={Routes.docs.poll(poll.id)} className="text-info hover:underline">Open poll</Link>}
                    {poll.allow_multiple && poll.can_vote && (
                        <Button size="sm" disabled={!dirty} loading={vote.isPending} onClick={() => vote.mutate({ id: poll.id, option_ids: picked })}>
                            {voted ? (picked.length ? "Update vote" : "Take back vote") : "Vote"}
                        </Button>
                    )}
                </span>
            </div>
        </div>
    );
}

/** Loads a poll by id and renders it (shared polls, embeds). Shows a lock line when the reader can't open it. */
export function PollById({ id, compact, showLink }: { id: string; compact?: boolean; showLink?: boolean }) {
    const q = usePoll(id);
    if (q.isPending) return <div className="space-y-2" aria-busy="true"><Skeleton className="h-4 w-48" />{[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 w-full rounded-lg" />)}</div>;
    if (q.isError || !q.data) return <div className="flex items-center gap-2 text-[13px] text-muted-foreground"><Lock className="size-4" /> You don&apos;t have access to this poll, or it was deleted.</div>;
    return <PollCard poll={q.data} compact={compact} showLink={showLink} />;
}
