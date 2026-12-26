import * as React from "react";
import { endOfMonth, format, isSameDay, isValid, parse, startOfMonth, subDays, subMonths } from "date-fns";
import type { DateRange } from "react-day-picker";
import { CalendarDays, X } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const DATE_FMT = "yyyy-MM-dd";

/** Inclusive date range as "YYYY-MM-DD" strings (either end may be open). */
export interface DateRangeValue {
    from?: string | null;
    to?: string | null;
}

export interface DateRangePreset {
    label: string;
    range: () => { from: Date; to: Date };
}

const today = () => new Date();
/** Default quick picks; pass `presets` to replace them. */
export const DEFAULT_DATE_RANGE_PRESETS: DateRangePreset[] = [
    { label: "Today", range: () => ({ from: today(), to: today() }) },
    { label: "Yesterday", range: () => ({ from: subDays(today(), 1), to: subDays(today(), 1) }) },
    { label: "Last 7 days", range: () => ({ from: subDays(today(), 6), to: today() }) },
    { label: "Last 30 days", range: () => ({ from: subDays(today(), 29), to: today() }) },
    { label: "This month", range: () => ({ from: startOfMonth(today()), to: today() }) },
    { label: "Last month", range: () => ({ from: startOfMonth(subMonths(today(), 1)), to: endOfMonth(subMonths(today(), 1)) }) },
];

const toDate = (raw: string | null | undefined) => {
    if (!raw) return undefined;
    const d = parse(raw.slice(0, 10), DATE_FMT, new Date());
    return isValid(d) ? d : undefined;
};
const toStr = (d: Date | undefined) => (d ? format(d, DATE_FMT) : null);

function rangeLabel(from: Date | undefined, to: Date | undefined) {
    if (from && to) {
        if (isSameDay(from, to)) return format(from, "d MMM yyyy");
        return from.getFullYear() === to.getFullYear() ? `${format(from, "d MMM")} – ${format(to, "d MMM yyyy")}` : `${format(from, "d MMM yyyy")} – ${format(to, "d MMM yyyy")}`;
    }
    if (from) return `From ${format(from, "d MMM yyyy")}`;
    if (to) return `Until ${format(to, "d MMM yyyy")}`;
    return null;
}

interface DateRangePickerProps {
    value: DateRangeValue;
    onChange: (value: { from: string | null; to: string | null }) => void;
    placeholder?: string;
    presets?: DateRangePreset[];
    /** Latest selectable day ("YYYY-MM-DD"), e.g. today for history filters. */
    max?: string;
    className?: string;
    ariaLabel?: string;
    align?: "start" | "end" | "center";
}

/**
 * Themed date range filter: a pill trigger showing the range, quick presets and a two-month range calendar
 * (one month on narrow screens), with a clear button. Values are inclusive "YYYY-MM-DD" days.
 */
export function DateRangePicker({ value, onChange, placeholder = "Any date", presets = DEFAULT_DATE_RANGE_PRESETS, max, className, ariaLabel = "Date range", align = "start" }: DateRangePickerProps) {
    const [open, setOpen] = React.useState(false);
    const from = toDate(value.from);
    const to = toDate(value.to);
    const maxDate = toDate(max);
    const label = rangeLabel(from, to);
    const [month, setMonth] = React.useState<Date>(() => from ?? subMonths(today(), 1));

    const emit = (r: { from?: Date; to?: Date } | undefined) => onChange({ from: toStr(r?.from), to: toStr(r?.to) });
    const pickPreset = (p: DateRangePreset) => {
        const r = p.range();
        emit(r);
        setOpen(false);
    };
    const activePreset = from && to ? presets.find((p) => { const r = p.range(); return isSameDay(r.from, from) && isSameDay(r.to, to); }) : undefined;

    return (
        <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setMonth(subMonths(from ?? today(), from ? 0 : 1)); }}>
            <div className={cn("relative flex h-8 items-center", className)}>
                <PopoverTrigger asChild>
                    <button
                        type="button"
                        role="combobox"
                        aria-haspopup="dialog"
                        aria-expanded={open}
                        aria-label={label ? `${ariaLabel}: ${label}` : ariaLabel}
                        className={cn(
                            "flex h-8 w-full items-center gap-2 rounded-full border border-border bg-secondary pl-3 text-left text-[13px] text-foreground transition-colors hover:border-border-strong hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                            label ? "pr-8" : "pr-3",
                        )}
                    >
                        <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
                        <span className={cn("min-w-0 flex-1 truncate tabular", !label && "text-muted-foreground")}>{activePreset?.label ?? label ?? placeholder}</span>
                    </button>
                </PopoverTrigger>
                {label && (
                    <button type="button" aria-label="Clear dates" onClick={() => emit(undefined)} className="absolute right-1.5 grid size-5 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                        <X className="size-3.5" />
                    </button>
                )}
            </div>
            <PopoverContent align={align} className="w-auto max-w-[calc(100vw-1rem)] p-0">
                <div className="flex flex-col sm:flex-row">
                    <div className="flex flex-wrap gap-1 border-b border-border p-2 sm:w-36 sm:flex-col sm:flex-nowrap sm:border-b-0 sm:border-r">
                        {presets.map((p) => (
                            <Button key={p.label} type="button" size="sm" variant={activePreset?.label === p.label ? "secondary" : "ghost"} className="justify-start" onClick={() => pickPreset(p)}>
                                {p.label}
                            </Button>
                        ))}
                    </div>
                    <div className="p-2">
                        <Calendar
                            mode="range"
                            numberOfMonths={typeof window !== "undefined" && window.innerWidth < 640 ? 1 : 2}
                            month={month}
                            onMonthChange={setMonth}
                            selected={{ from, to } as DateRange}
                            onSelect={(r) => emit(r)}
                            disabled={maxDate ? { after: maxDate } : undefined}
                            classNames={{ months: "relative flex flex-col gap-4 sm:flex-row", range_middle: "bg-primary/10 [&>button]:!bg-transparent [&>button]:!font-normal [&>button]:!text-foreground" }}
                        />
                        <div className="flex items-center justify-between gap-2 border-t border-border px-1 pt-2">
                            <span className="text-xs text-muted-foreground tabular">{label ?? "Pick a start and an end day"}</span>
                            <div className="flex gap-1">
                                <Button type="button" size="sm" variant="ghost" onClick={() => emit(undefined)} disabled={!label}>Clear</Button>
                                <Button type="button" size="sm" onClick={() => setOpen(false)}>Done</Button>
                            </div>
                        </div>
                    </div>
                </div>
            </PopoverContent>
        </Popover>
    );
}
