import { useEffect, useState } from "react";
import { Bomb, CalendarClock, ChevronUp, Lock, Timer, TimerOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * 12 §11 — scheduled sending and self-destructing messages: the composer's timer and schedule menus, the custom date-time
 * dialog and the countdown shown on a message. Limits match the API: self-destruct from 1 minute to 1 year, schedule up to
 * 1 year ahead (at least a minute from now).
 */

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;
export const TIMER_PRESETS = [
    { seconds: MINUTE, label: "1 minute" },
    { seconds: HOUR, label: "1 hour" },
    { seconds: DAY, label: "1 day" },
    { seconds: 7 * DAY, label: "1 week" },
    { seconds: 30 * DAY, label: "1 month" },
] as const;

/** Self-destruct choice: a time after sending, or a fixed date and time. */
export type ExpiryChoice = { after: number } | { at: string };

export const expiryFields = (e: ExpiryChoice | null) => (!e ? {} : "after" in e ? { expire_after_seconds: e.after } : { expires_at: e.at });

/** "1 hour", "3 days", "2 weeks"… for a timer length. */
export function formatDuration(seconds: number) {
    const preset = TIMER_PRESETS.find((p) => p.seconds === seconds);
    if (preset) return preset.label;
    const units: [number, string][] = [[30 * DAY, "month"], [7 * DAY, "week"], [DAY, "day"], [HOUR, "hour"], [MINUTE, "minute"]];
    for (const [size, name] of units) if (seconds >= size && seconds % size === 0) return `${seconds / size} ${name}${seconds / size === 1 ? "" : "s"}`;
    return `${Math.round(seconds / MINUTE)} minutes`;
}

export const describeExpiry = (e: ExpiryChoice) => ("after" in e ? `Disappears ${formatDuration(e.after)} after sending` : `Disappears ${formatDateTime(e.at)}`);

/** Value for `<input type="datetime-local">` (local time). */
const toLocalInput = (d: Date) => {
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Quick send-later times: in 1 hour, tomorrow 9:00, next Monday 9:00. */
export function schedulePresets(now = new Date()) {
    const inHour = new Date(now.getTime() + HOUR * 1000);
    inHour.setSeconds(0, 0);
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);
    const monday = new Date(now);
    monday.setDate(now.getDate() + (((8 - now.getDay()) % 7) || 7));
    monday.setHours(9, 0, 0, 0);
    return [
        { at: inHour, label: "In 1 hour" },
        { at: tomorrow, label: "Tomorrow at 9:00" },
        { at: monday, label: "Monday at 9:00" },
    ];
}

interface DateTimeDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    confirmText: string;
    initial?: Date;
    /** Earliest allowed time (default: a minute from now). */
    minLeadSeconds?: number;
    onConfirm: (at: Date) => void;
}

/** Pick a custom date and time (themed date-time input), checked against the allowed range. */
export function DateTimeDialog({ open, onOpenChange, title, description, confirmText, initial, minLeadSeconds = MINUTE, onConfirm }: DateTimeDialogProps) {
    const [value, setValue] = useState("");
    useEffect(() => {
        if (open) setValue(toLocalInput(initial ?? new Date(Date.now() + HOUR * 1000)));
    }, [open, initial]);
    const at = value ? new Date(value) : null;
    const now = Date.now();
    const problem = !at || Number.isNaN(at.getTime())
        ? "Pick a date and time"
        : at.getTime() < now + minLeadSeconds * 1000
            ? `Pick a time at least ${formatDuration(minLeadSeconds)} from now`
            : at.getTime() > now + 365 * DAY * 1000 ? "Pick a time within a year" : null;
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-sm" confirmClose={false}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                <div className="space-y-1.5">
                    <Label htmlFor="message-time">Date and time</Label>
                    <Input id="message-time" type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} />
                    {value && problem && <p className="text-xs text-danger">{problem}</p>}
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button disabled={!!problem} onClick={() => { if (at) { onConfirm(at); onOpenChange(false); } }}>{confirmText}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

interface SendOptionsMenuProps {
    /** Nothing to send yet: the send-later times are disabled (timer and encryption can still be set). */
    sendDisabled?: boolean;
    /** Send later (needs messaging.messages.schedule). */
    onSchedule?: (at: Date) => void;
    /** Self-destruct timer (needs messaging.messages.self_destruct). */
    expiry?: ExpiryChoice | null;
    onExpiryChange?: (v: ExpiryChoice | null) => void;
    /** Per-message encryption in a DM (12 §56); left out when it can't be toggled here. */
    encryption?: { on: boolean; onChange: (on: boolean) => void; disabledReason?: string };
}

/**
 * Composer: the arrow half of the send button. One menu for how the message is sent: later (schedule), as a
 * self-destructing message (timer) and encrypted. Each part shows only when the person may use it.
 */
export function SendOptionsMenu({ sendDisabled, onSchedule, expiry = null, onExpiryChange, encryption }: SendOptionsMenuProps) {
    const [custom, setCustom] = useState<"schedule" | "timer" | null>(null);
    const [presets, setPresets] = useState(schedulePresets);
    const item = "gap-2.5 px-2.5 py-2";
    const active = !!expiry || !!encryption?.on;
    return (
        <>
            <DropdownMenu onOpenChange={(o) => o && setPresets(schedulePresets())}>
                <DropdownMenuTrigger asChild>
                    <Button type="button" size="icon-sm" aria-label="Send options" title="Send later, self-destruct timer, encryption" className="relative h-8 w-8 rounded-l-none border-l border-primary-foreground/25">
                        <ChevronUp />
                        {active && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-primary-foreground" aria-hidden />}
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="top" sideOffset={8} className="w-80 p-1.5">
                    {onSchedule && (
                        <>
                            <DropdownMenuLabel className="px-2.5">Send later</DropdownMenuLabel>
                            {presets.map((p) => (
                                <DropdownMenuItem key={p.label} className={item} disabled={sendDisabled} onSelect={() => onSchedule(p.at)}>
                                    <CalendarClock />
                                    <span className="flex-1 whitespace-nowrap">{p.label}</span>
                                    <span className="text-xs text-muted-foreground">{formatDateTime(p.at.toISOString())}</span>
                                </DropdownMenuItem>
                            ))}
                            <DropdownMenuItem className={item} disabled={sendDisabled} onSelect={() => setCustom("schedule")}><CalendarClock /> Custom date &amp; time…</DropdownMenuItem>
                        </>
                    )}
                    {onExpiryChange && (
                        <>
                            {onSchedule && <DropdownMenuSeparator className="my-1.5" />}
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger className={cn(item, expiry && "text-warning")}>
                                    <Timer />
                                    <span className="flex-1">Self-destruct timer</span>
                                    <span className="max-w-32 truncate text-xs text-muted-foreground">{expiry ? ("after" in expiry ? formatDuration(expiry.after) : formatDateTime(expiry.at)) : "Off"}</span>
                                </DropdownMenuSubTrigger>
                                <DropdownMenuSubContent className="w-56 p-1.5">
                                    <DropdownMenuLabel className="px-2.5">Disappears after sending</DropdownMenuLabel>
                                    <DropdownMenuItem className={cn(item, !expiry && "font-semibold")} onSelect={() => onExpiryChange(null)}><TimerOff /> Off</DropdownMenuItem>
                                    {TIMER_PRESETS.map((p) => (
                                        <DropdownMenuItem key={p.seconds} onSelect={() => onExpiryChange({ after: p.seconds })} className={cn(item, expiry && "after" in expiry && expiry.after === p.seconds && "font-semibold")}>
                                            <Timer /> {p.label}
                                        </DropdownMenuItem>
                                    ))}
                                    <DropdownMenuSeparator className="my-1.5" />
                                    <DropdownMenuItem className={cn(item, expiry && "at" in expiry && "font-semibold")} onSelect={() => setCustom("timer")}><CalendarClock /> Custom date &amp; time…</DropdownMenuItem>
                                </DropdownMenuSubContent>
                            </DropdownMenuSub>
                        </>
                    )}
                    {encryption && (
                        <>
                            {(onSchedule || onExpiryChange) && <DropdownMenuSeparator className="my-1.5" />}
                            <DropdownMenuCheckboxItem
                                checked={encryption.on}
                                disabled={!!encryption.disabledReason}
                                onCheckedChange={(v) => encryption.onChange(v === true)}
                                onSelect={(e) => e.preventDefault()}
                                className="gap-2.5 py-2 pr-2.5"
                                title={encryption.disabledReason}
                            >
                                <Lock className={cn("size-4", encryption.on && "text-success")} />
                                <span className="flex-1">
                                    Encrypt this message
                                    <span className="block text-xs text-muted-foreground">{encryption.disabledReason ?? "Only the people in this conversation can read it"}</span>
                                </span>
                            </DropdownMenuCheckboxItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
            <DateTimeDialog
                open={custom === "schedule"}
                onOpenChange={(o) => !o && setCustom(null)}
                title="Schedule message"
                description="It is sent at this time, as if you posted it then."
                confirmText="Schedule"
                onConfirm={(at) => onSchedule?.(at)}
            />
            <DateTimeDialog
                open={custom === "timer"}
                onOpenChange={(o) => !o && setCustom(null)}
                title="Disappear at"
                description="The message, its files and reactions are deleted for everyone at this time."
                confirmText="Set timer"
                initial={expiry && "at" in expiry ? new Date(expiry.at) : undefined}
                minLeadSeconds={2 * MINUTE}
                onConfirm={(at) => onExpiryChange?.({ at: at.toISOString() })}
            />
        </>
    );
}

/** Seconds left until `at` (null when there is no time), updated every second. */
export function useSecondsLeft(at: string | null | undefined) {
    const target = at ? new Date(at).getTime() : null;
    const calc = () => (target === null ? null : Math.max(0, Math.ceil((target - Date.now()) / 1000)));
    const [left, setLeft] = useState(calc);
    useEffect(() => {
        if (target === null) return setLeft(null);
        setLeft(calc());
        const id = setInterval(() => setLeft(calc()), 1000);
        return () => clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target]);
    return left;
}

/** "59s", "12m", "5h", "3d" */
export function shortLeft(seconds: number) {
    if (seconds < MINUTE) return `${seconds}s`;
    if (seconds < HOUR) return `${Math.floor(seconds / MINUTE)}m ${String(seconds % MINUTE).padStart(2, "0")}s`;
    if (seconds < DAY) return `${Math.floor(seconds / HOUR)}h ${Math.floor((seconds % HOUR) / MINUTE)}m`;
    return `${Math.floor(seconds / DAY)}d ${Math.floor((seconds % DAY) / HOUR)}h`;
}

/** On a self-destructing message: time left (red with a bomb for the last 10 seconds). */
export function ExpiryBadge({ secondsLeft, expiresAt }: { secondsLeft: number; expiresAt: string }) {
    const lit = secondsLeft <= 10;
    return (
        <span
            className={cn("inline-flex items-center gap-0.5 rounded-xs px-1 text-[11px] font-medium tabular", lit ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning")}
            title={`Disappears ${formatDateTime(expiresAt)}`}
            aria-label={`Disappears in ${shortLeft(secondsLeft)}`}
        >
            {lit ? <Bomb className="size-3" /> : <Timer className="size-3" />} {shortLeft(secondsLeft)}
        </span>
    );
}

