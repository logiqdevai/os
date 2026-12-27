import { useEffect, useState, type CSSProperties } from "react";
import { Bomb, CalendarClock, ChevronUp, Timer, TimerOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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

/** Composer: self-destruct timer (Off, quick lengths, custom date and time). */
export function TimerMenu({ value, onChange }: { value: ExpiryChoice | null; onChange: (v: ExpiryChoice | null) => void }) {
    const [custom, setCustom] = useState(false);
    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={value ? describeExpiry(value) : "Self-destruct timer"} title={value ? describeExpiry(value) : "Self-destruct timer"} className={cn(value && "text-warning hover:text-warning")}>
                        <Timer />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" side="top" className="w-56">
                    <DropdownMenuLabel>Disappears after sending</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => onChange(null)}><TimerOff /> Off</DropdownMenuItem>
                    {TIMER_PRESETS.map((p) => (
                        <DropdownMenuItem key={p.seconds} onSelect={() => onChange({ after: p.seconds })} className={cn(value && "after" in value && value.after === p.seconds && "font-semibold")}>
                            <Timer /> {p.label}
                        </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => setCustom(true)}><CalendarClock /> Custom date &amp; time…</DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <DateTimeDialog
                open={custom}
                onOpenChange={setCustom}
                title="Disappear at"
                description="The message, its files and reactions are deleted for everyone at this time."
                confirmText="Set timer"
                initial={value && "at" in value ? new Date(value.at) : undefined}
                minLeadSeconds={2 * MINUTE}
                onConfirm={(at) => onChange({ at: at.toISOString() })}
            />
        </>
    );
}

/** Composer: send-later menu next to the send button. */
export function ScheduleMenu({ disabled, onSchedule }: { disabled?: boolean; onSchedule: (at: Date) => void }) {
    const [custom, setCustom] = useState(false);
    const [presets, setPresets] = useState(schedulePresets);
    return (
        <>
            <DropdownMenu onOpenChange={(o) => o && setPresets(schedulePresets())}>
                <DropdownMenuTrigger asChild>
                    <Button type="button" size="icon-sm" disabled={disabled} aria-label="Schedule message" title="Send later" className="w-6 rounded-l-none border-l border-primary-foreground/25">
                        <ChevronUp />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="top" className="w-80">
                    <DropdownMenuLabel>Send later</DropdownMenuLabel>
                    {presets.map((p) => (
                        <DropdownMenuItem key={p.label} onSelect={() => onSchedule(p.at)}>
                            <CalendarClock />
                            <span className="flex-1 whitespace-nowrap">{p.label}</span>
                            <span className="text-xs text-muted-foreground">{formatDateTime(p.at.toISOString())}</span>
                        </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => setCustom(true)}><CalendarClock /> Custom date &amp; time…</DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <DateTimeDialog open={custom} onOpenChange={setCustom} title="Schedule message" description="It is sent at this time, as if you posted it then." confirmText="Schedule" onConfirm={onSchedule} />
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

/** On a self-destructing message: time left. The last 10 seconds it turns into a lit bomb. */
export function ExpiryBadge({ secondsLeft, expiresAt }: { secondsLeft: number; expiresAt: string }) {
    const lit = secondsLeft <= 10;
    return (
        <span
            className={cn("inline-flex items-center gap-0.5 rounded-xs px-1 text-[11px] font-medium tabular", lit ? "msg-fuse bg-danger-soft text-danger" : "bg-warning-soft text-warning")}
            title={`Disappears ${formatDateTime(expiresAt)}`}
            aria-label={`Disappears in ${shortLeft(secondsLeft)}`}
        >
            {lit ? <Bomb className="size-3" /> : <Timer className="size-3" />} {shortLeft(secondsLeft)}
        </span>
    );
}

/** How long the explosion plays before the message is replaced by "This message disappeared." */
export const EXPLOSION_MS = 1100;

const SPARKS = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 12) * Math.PI * 2 + (i % 2 ? 0.2 : -0.1);
    const dist = 46 + (i % 3) * 18;
    return { dx: Math.round(Math.cos(angle) * dist * 1.8), dy: Math.round(Math.sin(angle) * dist * 0.7), size: 5 + (i % 3) * 2 };
});

/**
 * Bomb that drops onto a self-destructing message, wobbles, and blows it away: flash, shockwave and sparks. Sits over
 * the message (pointer-events off); the message itself shakes and shrinks via `.msg-boom` (see index.css). Colours are
 * the warning / danger theme tokens, so it works in light and dark. Skipped with prefers-reduced-motion.
 */
export function Explosion() {
    return (
        <span className="msg-explosion pointer-events-none absolute inset-y-0 left-[68px] z-10 grid w-40 place-items-center overflow-visible" aria-hidden>
            <span className="msg-explosion-bomb text-foreground"><Bomb className="size-7" /></span>
            <span className="msg-explosion-flash" />
            <span className="msg-explosion-ring" />
            {SPARKS.map((s, i) => (
                <span key={i} className="msg-explosion-spark" style={{ "--dx": `${s.dx}px`, "--dy": `${s.dy}px`, width: s.size, height: s.size } as CSSProperties} />
            ))}
        </span>
    );
}
