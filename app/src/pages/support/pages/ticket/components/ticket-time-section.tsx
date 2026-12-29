import { useState } from "react";
import { Pause, Play, Plus, Square, Trash2 } from "lucide-react";
import { Section } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/use-permission";
import { isTempTimer, useCurrentTimer, useDiscardTimer, usePauseTimer, useResumeTimer, useStartTimer, useStopTimer } from "@/features/time/timers/hooks/use-timer";
import { useTimeEntries } from "@/features/time/entries/hooks/use-time-entries";
import type { TicketDetail } from "@/features/support/interfaces/support.interfaces";
import { clock, useElapsedSeconds } from "@/pages/time/components/timer-widget";
import { EntryFormDialog } from "@/pages/time/components/entry-form-dialog";
import { formatDate, formatMinutes } from "@/lib/format";

/**
 * Time spent on a support ticket (18 §8): the total logged by everyone, the caller's running timer for this ticket and
 * their own entries on it. Reuses the Time module's timer + entry hooks (one running timer per member; stopping saves a
 * TimeEntry with ticket_id).
 * @perm total: support.tickets.read · own timer / entries time.entries.read_own · start / log time.entries.create_own
 * @api GET /support/tickets/:ref (time_spent) · /time/timers · GET /time/entries?ticket_id=
 */
export function TicketTimeSection({ t }: { t: TicketDetail }) {
    const p = usePermissions();
    const canRead = p.can("time.entries.read_own");
    const canStart = p.can("time.entries.create_own") && !t.merged_into;
    const q = useCurrentTimer(canRead);
    const entries = useTimeEntries({ ticket_id: t.id, scope: "mine", limit: 5 }, canRead);
    const start = useStartTimer();
    const stop = useStopTimer();
    const pause = usePauseTimer();
    const resume = useResumeTimer();
    const discard = useDiscardTimer();
    const [logging, setLogging] = useState(false);
    const timer = q.data?.timer ?? null;
    const mine = !!timer && timer.ticket_id === t.id;
    const elapsed = useElapsedSeconds(mine ? timer : null);
    const spent = t.time_spent;
    const busy = !!timer && isTempTimer(timer);
    const startHere = (stopCurrent: boolean) =>
        start.mutate({
            project_id: t.project?.id ?? null, ticket_id: t.id, stop_current: stopCurrent || undefined,
            optimistic: { ticket: { id: t.id, reference: t.reference, subject: t.subject }, project: t.project ? { id: t.project.id, name: t.project.name, code: t.project.code, color: null } : null },
        });

    return (
        <Section
            title="Time spent"
            description={spent.entries ? `${formatMinutes(spent.total_minutes)} in ${spent.entries} ${spent.entries === 1 ? "entry" : "entries"}${spent.billable_minutes ? ` · ${formatMinutes(spent.billable_minutes)} billable` : ""}` : "No time logged yet"}
            actions={canStart ? <Button variant="ghost" size="sm" onClick={() => setLogging(true)}><Plus /> Log time</Button> : undefined}
        >
            {canRead && (
                <div className="rounded-lg border border-border bg-card p-3">
                    {q.isLoading ? <Skeleton className="h-9 w-full" /> : mine && timer ? (
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={timer.is_paused ? "warning" : "success"} dot>{timer.is_paused ? "Paused" : "Running"}</Badge>
                            <span className="font-mono text-lg tabular text-foreground" aria-live="off">{clock(elapsed)}</span>
                            <div className="ml-auto flex items-center gap-1.5">
                                {timer.is_paused
                                    ? <Button size="icon" variant="outline" aria-label="Resume" disabled={busy} onClick={() => resume.mutate(timer.id)}><Play /></Button>
                                    : <Button size="icon" variant="outline" aria-label="Pause" disabled={busy} onClick={() => pause.mutate({ id: timer.id, elapsed_seconds: elapsed })}><Pause /></Button>}
                                <Button size="sm" variant="destructive" disabled={busy} onClick={() => stop.mutate(timer.id)}><Square /> Stop</Button>
                                <Button size="icon" variant="ghost" aria-label="Discard timer" disabled={busy} onClick={() => discard.mutate(timer.id)}><Trash2 /></Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">
                                {timer ? `Timer running on ${timer.ticket?.reference ?? timer.task?.title ?? timer.project?.name ?? "another item"}` : "No timer running"}
                            </span>
                            {canStart && <Button size="sm" disabled={busy} onClick={() => startHere(!!timer)}><Play /> {timer ? "Switch to this ticket" : "Start timer"}</Button>}
                        </div>
                    )}
                    {!!entries.data?.data.length && (
                        <ul className="mt-3 divide-y divide-border-soft border-t border-border-soft pt-1">
                            {entries.data.data.map((e) => (
                                <li key={e.id} className="flex items-center gap-2 py-1.5 text-[13px]">
                                    <span className="w-14 shrink-0 text-xs text-muted-foreground tabular">{formatDate(e.date, "d MMM")}</span>
                                    <span className="min-w-0 flex-1 truncate text-foreground">{e.description ?? e.activity_type?.name ?? "Time entry"}</span>
                                    <span className="shrink-0 font-medium tabular text-foreground">{formatMinutes(e.duration_minutes)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
            <EntryFormDialog open={logging} onOpenChange={setLogging} defaults={{ project_id: t.project?.id ?? null, ticket_id: t.id }} />
        </Section>
    );
}
