import { Link } from "react-router-dom";
import { Lock, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { ListSkeleton } from "@/components/ui/states";
import { usePermission } from "@/hooks/use-permission";
import { useCalendarPreferences, useCalendarSources, useUpdateCalendarPreferences } from "@/features/calendar/hooks/use-calendar";
import type { CalendarSource, CalendarSourceGroup } from "@/features/calendar/interfaces/calendar.interfaces";
import { CalendarSourceGroupOptions } from "@/config/constants/dropdowns/calendar/calendar.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { Routes } from "@/routes/routes";

/**
 * Calendar settings — what shows on my calendar (19 §5, calendar sources).
 * @perm calendar.events.read_own or calendar.events.read; sources listed only when I hold their module's read key (API)
 * @api GET /calendar/sources · PUT /calendar/preferences/me {calendar_sources}
 * @ui Events and reminders are always on (locked): they make me busy, so they cannot be hidden from my calendar.
 */
export function CalendarSettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
    const sources = useCalendarSources();
    const prefs = useCalendarPreferences();
    const save = useUpdateCalendarPreferences();
    const canSync = usePermission("calendar.sync.manage_own");
    const enabled = prefs.data?.calendar_sources ?? [];
    const toggle = (s: CalendarSource) => save.mutate({ calendar_sources: enabled.includes(s.key) ? enabled.filter((k) => k !== s.key) : [...enabled, s.key] });
    const groups = (["events", "reminders", "dates"] as CalendarSourceGroup[])
        .map((g) => ({ g, items: (sources.data?.data ?? []).filter((s) => s.group === g) }))
        .filter((x) => x.items.length);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Calendar settings</DialogTitle>
                    <DialogDescription>Choose what shows on your calendar. Events and reminders are always shown because they make you busy.</DialogDescription>
                </DialogHeader>
                {sources.isLoading || prefs.isLoading ? (
                    <ListSkeleton rows={6} />
                ) : (
                    <div className="space-y-5">
                        {groups.map(({ g, items }) => (
                            <section key={g}>
                                <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">{getDropdownOptionLabel(CalendarSourceGroupOptions, g)}</h3>
                                <div className="divide-y divide-border rounded-lg border border-border">
                                    {items.map((s) => {
                                        const on = s.always_on || enabled.includes(s.key);
                                        return (
                                            <label key={s.key} className="flex cursor-pointer items-start gap-3 px-3 py-2.5 has-[button:disabled]:cursor-default">
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                                                        {s.label}
                                                        {s.always_on && <Lock className="size-3 text-muted-foreground" aria-label="Always shown" />}
                                                    </div>
                                                    <p className="text-xs text-muted-foreground">{s.description}</p>
                                                </div>
                                                <Switch checked={on} disabled={s.always_on || save.isPending} onCheckedChange={() => toggle(s)} aria-label={s.label} />
                                            </label>
                                        );
                                    })}
                                </div>
                            </section>
                        ))}
                        {canSync && (
                            <Link to={Routes.calendar.connections} onClick={() => onOpenChange(false)} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-foreground hover:bg-accent">
                                <RefreshCw className="size-4 text-muted-foreground" />
                                <span className="flex-1">Sync with Google Calendar or Microsoft 365</span>
                                <span className="text-xs text-muted-foreground">Connected calendars →</span>
                            </Link>
                        )}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
