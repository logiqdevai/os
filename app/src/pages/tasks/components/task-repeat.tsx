import { useState } from "react";
import { Link } from "react-router-dom";
import { Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TimezoneSelect } from "@/components/ui/timezone-select";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { usePermissions } from "@/hooks/use-permission";
import { useSetTaskRecurrence, useStopTaskRecurrence, useTaskRecurrence } from "@/features/tasks/hooks/use-tasks";
import type { TaskDetail, TaskRecurrence, TaskRecurrenceFrequency, TaskRecurrenceRule } from "@/features/tasks/interfaces/tasks.interfaces";
import { TaskRepeatEndOptions, TaskRepeatFrequencyOptions, TaskRepeatWeekdayOptions } from "@/config/constants/dropdowns/tasks/task-form.options";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return ymd(d); };

/**
 * Repeat property of a task (06 §3 recurring tasks): the rule summary and next due day, or "Does not repeat".
 * A copy made by a rule shows its original; the rule is edited there.
 * @perm VIEW tasks.tasks.read · set / stop tasks.tasks.update + tasks.tasks.create
 * @api GET/PUT/DELETE /tasks/:id/recurrence · @mcp tasks_recurrence_get · tasks_recurrence_set · tasks_recurrence_stop
 * @data ScheduledJob (20 §7, module TASKS, key tasks.recurrence.<task id>) · Task.recurring_template_task_id on copies
 * @audit task.recurrence_set · task.recurrence_stopped
 * @states loading · none · active (next days) · ended (count / end date reached) · copy (link to the original)
 */
export function TaskRepeatProp({ task }: { task: TaskDetail }) {
    const p = usePermissions();
    const recurrence = useTaskRecurrence(task.id);
    const [open, setOpen] = useState(false);
    const canEdit = p.can("tasks.tasks.update") && p.can("tasks.tasks.create") && !task.archived_at;
    const r = recurrence.data;
    if (recurrence.isPending) return <span className="text-[13px] text-muted-foreground">…</span>;
    if (recurrence.error || !r) return <span className="text-[13px] text-muted-foreground">—</span>;
    const isCopy = !!r.template;
    const next = r.next_occurrences?.[0];
    return (
        <div className="min-w-0 space-y-0.5">
            {isCopy && (
                <div className="truncate text-xs text-muted-foreground">
                    Copy of <Link to={`/tasks/${r.template!.identifier}`} className="text-foreground hover:underline">{r.template!.identifier}</Link>
                </div>
            )}
            <button
                type="button"
                disabled={!canEdit || (isCopy && !r.rule)}
                onClick={() => setOpen(true)}
                aria-label="Repeat"
                className="flex min-h-8 w-full items-center gap-1.5 rounded-md px-1 text-left text-[13px] hover:bg-accent/50 disabled:cursor-default disabled:hover:bg-transparent"
            >
                <Repeat className={cn("size-3.5 shrink-0", r.rule && r.active ? "text-info" : "text-muted-foreground")} />
                <span className={cn("min-w-0 truncate", r.rule ? "text-foreground" : "text-muted-foreground")}>
                    {r.rule ? r.summary : isCopy ? "No longer repeats" : canEdit ? "Set repeat" : "Does not repeat"}
                </span>
            </button>
            {r.rule && (
                <div className="px-1 text-xs text-muted-foreground">
                    {r.active ? (next ? `Next copy ${formatDate(next, "EEE d MMM")} at ${r.rule.time}` : "No more days") : "Ended"}
                    {r.last_run_status === "FAILED" && r.last_error && <span className="block text-danger">Last run failed: {r.last_error}</span>}
                </div>
            )}
            {open && <TaskRepeatDialog taskId={r.task_id} identifier={isCopy ? r.template!.identifier : task.identifier} recurrence={r} dueDate={isCopy ? null : task.due_date} onClose={() => setOpen(false)} />}
        </div>
    );
}

type EndMode = "never" | "on" | "after";

/** Edit the repeat rule: frequency, every N, weekdays / day of month, start, end (never / date / count), time and timezone. */
function TaskRepeatDialog({ taskId, identifier, recurrence, dueDate, onClose }: { taskId: string; identifier: string; recurrence: TaskRecurrence; dueDate: string | null; onClose: () => void }) {
    const set = useSetTaskRecurrence();
    const stop = useStopTaskRecurrence();
    const current = recurrence.rule;
    const [stopping, setStopping] = useState(false);
    // A new rule starts the day after the task is due (the task itself is the first one), or tomorrow.
    const defaultStart = dueDate && dueDate.slice(0, 10) >= ymd(new Date()) ? (() => { const d = new Date(`${dueDate.slice(0, 10)}T00:00:00`); d.setDate(d.getDate() + 1); return ymd(d); })() : tomorrow();
    const startDay = new Date(`${current?.starts_on ?? defaultStart}T00:00:00`);
    const [frequency, setFrequency] = useState<TaskRecurrenceFrequency>(current?.frequency ?? "WEEKLY");
    const [every, setEvery] = useState(String(current?.interval ?? 1));
    const [weekdays, setWeekdays] = useState<number[]>(current?.weekdays?.length ? current.weekdays : [startDay.getDay()]);
    const [monthDay, setMonthDay] = useState(String(current?.month_day ?? startDay.getDate()));
    const [startsOn, setStartsOn] = useState(current?.starts_on ?? defaultStart);
    const [endMode, setEndMode] = useState<EndMode>(current?.ends_on ? "on" : current?.count ? "after" : "never");
    const [endsOn, setEndsOn] = useState(current?.ends_on ?? "");
    const [count, setCount] = useState(String(current?.count ?? 10));
    const [time, setTime] = useState(current?.time ?? "08:00");
    const [timezone, setTimezone] = useState(current?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "");

    const n = Number(every);
    const unit = TaskRepeatFrequencyOptions.find((o) => o.id === frequency)!.unit;
    const errors = {
        interval: !Number.isInteger(n) || n < 1 || n > 365 ? "1 to 365" : null,
        weekdays: frequency === "WEEKLY" && !weekdays.length ? "Pick at least one day" : null,
        endsOn: endMode === "on" && (!endsOn || endsOn < startsOn) ? "Pick an end date after the start" : null,
        count: endMode === "after" && !(Number.isInteger(Number(count)) && Number(count) >= 1 && Number(count) <= 1000) ? "1 to 1000" : null,
        startsOn: !startsOn ? "Pick a start date" : null,
    };
    const invalid = Object.values(errors).some(Boolean);

    const save = () => {
        if (invalid) return;
        const rule: TaskRecurrenceRule = {
            frequency,
            interval: n,
            ...(frequency === "WEEKLY" && { weekdays }),
            ...(frequency === "MONTHLY" && { month_day: Number(monthDay) }),
            starts_on: startsOn,
            ends_on: endMode === "on" ? endsOn : null,
            count: endMode === "after" ? Number(count) : null,
            time,
            ...(timezone && { timezone }),
        };
        set.mutate({ id: taskId, rule }, { onSuccess: onClose });
    };

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Repeat {identifier}</DialogTitle>
                    <DialogDescription>A copy of this task is created on each day of the rule, due that day. Copies keep the title, description, type, priority, assignees, labels, checklist and estimate.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <div className="grid grid-cols-[6rem_1fr] items-center gap-x-3 gap-y-3">
                        <Label htmlFor="repeat-frequency" className="font-normal">Repeats</Label>
                        <Select value={frequency} onValueChange={(v) => setFrequency(v as TaskRecurrenceFrequency)}>
                            <SelectTrigger id="repeat-frequency" className="h-8"><SelectValue /></SelectTrigger>
                            <SelectContent>{TaskRepeatFrequencyOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>

                        <Label htmlFor="repeat-interval" className="font-normal">Every</Label>
                        <div className="flex items-center gap-2">
                            <Input id="repeat-interval" inputMode="numeric" className="h-8 w-20" value={every} onChange={(e) => setEvery(e.target.value)} aria-invalid={!!errors.interval} />
                            <span className="text-[13px] text-muted-foreground">{n === 1 ? unit : `${unit}s`}</span>
                            {errors.interval && <span className="text-xs text-danger">{errors.interval}</span>}
                        </div>

                        {frequency === "WEEKLY" && (
                            <>
                                <span className="text-sm">On</span>
                                <div>
                                    <div className="flex flex-wrap gap-1" role="group" aria-label="Days of the week">
                                        {TaskRepeatWeekdayOptions.map((d) => {
                                            const on = weekdays.includes(d.id);
                                            return (
                                                <button
                                                    key={d.id}
                                                    type="button"
                                                    aria-pressed={on}
                                                    aria-label={d.label}
                                                    onClick={() => setWeekdays((w) => (on ? w.filter((x) => x !== d.id) : [...w, d.id]))}
                                                    className={cn("h-7 w-8 rounded-md border text-xs transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-accent hover:text-foreground")}
                                                >
                                                    {d.short}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    {errors.weekdays && <span className="text-xs text-danger">{errors.weekdays}</span>}
                                </div>
                            </>
                        )}

                        {frequency === "MONTHLY" && (
                            <>
                                <Label htmlFor="repeat-month-day" className="font-normal">On day</Label>
                                <div className="flex items-center gap-2">
                                    <Select value={monthDay} onValueChange={setMonthDay}>
                                        <SelectTrigger id="repeat-month-day" className="h-8 w-20"><SelectValue /></SelectTrigger>
                                        <SelectContent className="max-h-64">{Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                                    </Select>
                                    {Number(monthDay) > 28 && <span className="text-xs text-muted-foreground">Last day in shorter months</span>}
                                </div>
                            </>
                        )}

                        <Label htmlFor="repeat-start" className="font-normal">Starts</Label>
                        <Input id="repeat-start" type="date" className="h-8" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} aria-invalid={!!errors.startsOn} />

                        <Label htmlFor="repeat-end" className="font-normal">Ends</Label>
                        <Select value={endMode} onValueChange={(v) => setEndMode(v as EndMode)}>
                            <SelectTrigger id="repeat-end" className="h-8"><SelectValue /></SelectTrigger>
                            <SelectContent>{TaskRepeatEndOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                        {endMode === "on" && (
                            <>
                                <span />
                                <div>
                                    <Input type="date" aria-label="End date" className="h-8" value={endsOn} min={startsOn} onChange={(e) => setEndsOn(e.target.value)} aria-invalid={!!errors.endsOn} />
                                    {errors.endsOn && <span className="text-xs text-danger">{errors.endsOn}</span>}
                                </div>
                            </>
                        )}
                        {endMode === "after" && (
                            <>
                                <span />
                                <div className="flex items-center gap-2">
                                    <Input aria-label="Number of copies" inputMode="numeric" className="h-8 w-20" value={count} onChange={(e) => setCount(e.target.value)} aria-invalid={!!errors.count} />
                                    <span className="text-[13px] text-muted-foreground">copies{recurrence.generated ? ` (${recurrence.generated} made)` : ""}</span>
                                    {errors.count && <span className="text-xs text-danger">{errors.count}</span>}
                                </div>
                            </>
                        )}

                        <Label htmlFor="repeat-time" className="font-normal">Create at</Label>
                        <Input id="repeat-time" type="time" className="h-8 w-32" value={time} onChange={(e) => setTime(e.target.value || "08:00")} />

                        <Label htmlFor="repeat-timezone" className="font-normal">Timezone</Label>
                        <TimezoneSelect id="repeat-timezone" value={timezone} onChange={setTimezone} emptyLabel="Organization default" className="h-8" />
                    </div>
                    {current && recurrence.next_occurrences && recurrence.next_occurrences.length > 0 && (
                        <p className="text-xs text-muted-foreground">Next copies: {recurrence.next_occurrences.map((d) => formatDate(d, "EEE d MMM")).join(", ")}</p>
                    )}
                    {current && recurrence.last_run_at && <p className="text-xs text-muted-foreground">Last checked {formatDateTime(recurrence.last_run_at)}</p>}
                </div>
                <DialogFooter className="gap-2 sm:justify-between">
                    {current ? <Button variant="ghost" className="text-danger hover:text-danger" onClick={() => setStopping(true)} disabled={stop.isPending}>Stop repeating</Button> : <span />}
                    <div className="flex gap-2">
                        <Button variant="ghost" onClick={onClose}>Cancel</Button>
                        <Button onClick={save} disabled={invalid} loading={set.isPending}>{current ? "Save" : "Repeat"}</Button>
                    </div>
                </DialogFooter>
                <ConfirmationDialog
                    isOpen={stopping}
                    onClose={() => setStopping(false)}
                    title={`Stop repeating ${identifier}?`}
                    description="No more copies are created. Copies already created stay."
                    confirmText="Stop repeating"
                    variant="destructive"
                    onConfirm={() => stop.mutate(taskId, { onSuccess: () => { setStopping(false); onClose(); } })}
                />
            </DialogContent>
        </Dialog>
    );
}
