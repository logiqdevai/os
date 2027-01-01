import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { addDays } from "date-fns";
import { ChevronLeft, ChevronRight, Filter, Layers, Plus, Settings } from "lucide-react";
import { PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { ErrorState, ListSkeleton } from "@/components/ui/states";
import { Can } from "@/components/access/can";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePermission } from "@/hooks/use-permission";
import { cn } from "@/lib/utils";
import { useCalendarEvents, useCalendarItems, useCalendarPreferences, useCalendarSources } from "@/features/calendar/hooks/use-calendar";
import type { CalendarEventItem, CalendarView } from "@/features/calendar/interfaces/calendar.interfaces";
import { CalendarViewOptions } from "@/config/constants/dropdowns/calendar/calendar.options";
import { TimeGrid } from "@/pages/calendar/components/time-grid";
import { MonthGrid } from "@/pages/calendar/components/month-grid";
import { AgendaList } from "@/pages/calendar/components/agenda-list";
import { EventPreviewDialog } from "@/pages/calendar/components/event-preview-dialog";
import { EventFormDialog } from "@/pages/calendar/components/event-form-dialog";
import { dotClass, dotStyle, parseDateParam, shiftDate, toDateParam, viewRange, viewTitle } from "@/pages/calendar/utils/calendar.utils";
import { isStandaloneReminder, sourceItemsToEvents } from "@/pages/calendar/utils/source-items.utils";
import { CalendarSettingsDialog } from "@/pages/calendar/components/calendar-settings-dialog";
import { Routes } from "@/routes/routes";

const VIEWS: CalendarView[] = ["day", "week", "month", "agenda"];

/**
 * /calendar?view=day|week|month|agenda&date=YYYY-MM-DD&calendars=id,id&hide=key,key — 19 §5. Phones default to agenda.
 * @perm calendar.events.read_own or calendar.events.read · create calendar.events.create
 * @api GET /calendar/events?from&to&calendar_ids (series expanded server-side) · GET /calendar/preferences/me
 *      GET /calendar/sources (what may show; events + reminders always on) · GET /calendar/items?from&to (reminders, calls, follow-ups, other apps' dates)
 * @ui Filter: show / hide events, reminders and each source enabled in Calendar settings (URL `hide`); default shows everything enabled.
 */
export default function CalendarViewPage({ startCreate }: { startCreate?: boolean }) {
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    const [sp, setSp] = useSearchParams();
    const prefs = useCalendarPreferences();
    const canCreate = usePermission("calendar.events.create");
    const paramView = sp.get("view") as CalendarView | null;
    const view: CalendarView = (paramView && VIEWS.includes(paramView) ? paramView : isMobile ? "agenda" : (prefs.data?.default_view ?? "week"));
    const date = parseDateParam(sp.get("date"));
    const { from, to } = viewRange(view, date);
    const selected = sp.get("calendars")?.split(",").filter(Boolean) ?? [];
    const events = useCalendarEvents({ from: from.toISOString(), to: to.toISOString(), ...(selected.length ? { calendar_ids: selected.join(",") } : {}) });
    const [create, setCreate] = useState<{ open: boolean; start: Date | null }>({ open: !!startCreate, start: null });
    const [preview, setPreview] = useState<{ id: string; occurrence: string | null } | null>(null);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const sources = useCalendarSources();
    const items = useCalendarItems({ from: from.toISOString(), to: to.toISOString() }, !!prefs.data);
    // Filter rows: events, reminders, then each optional source I turned on in settings.
    const filterRows = useMemo(() => {
        const all = sources.data?.data ?? [];
        const optional = all.filter((s) => !s.always_on && s.enabled && s.group === "dates");
        const reminderSources = all.filter((s) => s.group === "reminders");
        return [
            { key: "events", label: "Events" },
            ...(reminderSources.length ? [{ key: "reminders", label: "Reminders", hint: reminderSources.map((s) => s.label).join(", ") }] : []),
            ...optional.map((s) => ({ key: s.key, label: s.label })),
        ] as { key: string; label: string; hint?: string }[];
    }, [sources.data]);
    const hidden = sp.get("hide")?.split(",").filter(Boolean) ?? [];

    const set = (patch: Record<string, string | null>) =>
        setSp((prev) => {
            const next = new URLSearchParams(prev);
            for (const [k, v] of Object.entries(patch)) {
                if (v) next.set(k, v);
                else next.delete(k);
            }
            return next;
        }, { replace: true });

    const days = useMemo(() => {
        if (view === "day") return [date];
        if (view === "week") return Array.from({ length: 7 }, (_, i) => addDays(from, i));
        return [];
    }, [view, date, from]);

    const list = useMemo(() => {
        const hide = new Set(hidden);
        const own = (events.data?.data ?? []).filter((e) => (isStandaloneReminder(e) ? !hide.has("reminders") : !hide.has("events")));
        const extra = items.data && sources.data
            ? sourceItemsToEvents(items.data.data, sources.data.data).filter((e) => !hide.has(e.source_item?.group === "reminders" ? "reminders" : (e.source_item?.source as string)))
            : [];
        return extra.length ? [...extra, ...own] : own;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [events.data, items.data, sources.data, hidden.join(",")]);
    const toggleHidden = (key: string) => {
        const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
        set({ hide: next.join(",") || null });
    };
    const calendars = events.data?.calendars ?? [];
    // Events open in a quick-view modal ("Open event" goes to the full page); calendar-source items open their module.
    const openEvent = (e: CalendarEventItem) => (e.source_item ? (e.source_item.link ? navigate(e.source_item.link) : undefined) : setPreview({ id: e.id, occurrence: e.occurrence_start }));
    const toggleCalendar = (id: string) => {
        const base = selected.length ? selected : calendars.filter((c) => c.subscribed).map((c) => c.id);
        const next = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
        set({ calendars: next.join(",") || null });
    };

    return (
        <div className="flex h-full min-h-[calc(100dvh-3.5rem)] flex-col px-4 py-4 md:px-6">
            <PageHeader
                className="mb-3"
                title={viewTitle(view, date)}
                documentTitle="Calendar"
                actions={
                    <>
                        <div className="flex items-center gap-1">
                            <Button variant="outline" size="icon-sm" aria-label="Previous" onClick={() => set({ date: toDateParam(shiftDate(view, date, -1)) })}><ChevronLeft /></Button>
                            <Button variant="outline" size="sm" onClick={() => set({ date: null })}>Today</Button>
                            <Button variant="outline" size="icon-sm" aria-label="Next" onClick={() => set({ date: toDateParam(shiftDate(view, date, 1)) })}><ChevronRight /></Button>
                        </div>
                        {(
                            <Tabs value={view} onValueChange={(v) => set({ view: v })}>
                                <TabsList className="h-8">
                                    {CalendarViewOptions.map((o) => <TabsTrigger key={o.id} value={o.id} className={cn("px-2 py-0.5 text-[12.5px]", (o.id === "week" || o.id === "month") && "hidden sm:inline-flex")}>{o.label}</TabsTrigger>)}
                                </TabsList>
                            </Tabs>
                        )}
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button variant="outline" size="sm"><Layers /> Calendars</Button>
                            </PopoverTrigger>
                            <PopoverContent align="end" className="w-64 p-2">
                                <p className="px-2 pb-1 text-xs text-muted-foreground">Show calendars</p>
                                <div className="max-h-72 space-y-0.5 overflow-y-auto">
                                    {calendars.filter((c) => c.role !== "FREE_BUSY").map((c) => {
                                        const checked = selected.length ? selected.includes(c.id) : c.subscribed;
                                        return (
                                            <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-accent">
                                                <Checkbox checked={checked} onCheckedChange={() => toggleCalendar(c.id)} aria-label={c.name} />
                                                <span className={cn("size-2 rounded-full", dotClass(c.color))} style={dotStyle(c.color)} />
                                                <span className="truncate">{c.name}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                                {selected.length > 0 && <Button variant="ghost" size="sm" className="mt-1 w-full" onClick={() => set({ calendars: null })}>Reset to my calendars</Button>}
                            </PopoverContent>
                        </Popover>
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button variant="outline" size="sm" aria-label="Filter">
                                    <Filter /> <span className="hidden sm:inline">Show</span>
                                    {hidden.length > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">{hidden.length}</span>}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent align="end" className="w-64 p-2">
                                <p className="px-2 pb-1 text-xs text-muted-foreground">Show on the calendar</p>
                                <div className="max-h-72 space-y-0.5 overflow-y-auto">
                                    {filterRows.map((r) => (
                                        <label key={r.key} className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-accent">
                                            <Checkbox className="mt-0.5" checked={!hidden.includes(r.key)} onCheckedChange={() => toggleHidden(r.key)} aria-label={r.label} />
                                            <span className="min-w-0">
                                                <span className="block truncate">{r.label}</span>
                                                {r.hint && <span className="block truncate text-[11px] text-muted-foreground">{r.hint}</span>}
                                            </span>
                                        </label>
                                    ))}
                                </div>
                                <div className="mt-1 flex gap-1 border-t border-border pt-1.5">
                                    {hidden.length > 0 && <Button variant="ghost" size="sm" className="flex-1" onClick={() => set({ hide: null })}>Show all</Button>}
                                    <Button variant="ghost" size="sm" className="flex-1" onClick={() => setSettingsOpen(true)}>More in settings</Button>
                                </div>
                            </PopoverContent>
                        </Popover>
                        <Button variant="outline" size="icon-sm" aria-label="Calendar settings" onClick={() => setSettingsOpen(true)}><Settings /></Button>
                        <Can permission="calendar.events.create">
                            <Button size="sm" onClick={() => setCreate({ open: true, start: null })}><Plus /> New event</Button>
                        </Can>
                    </>
                }
            />
            {events.isLoading ? (
                <div className="rounded-lg border border-border bg-card"><ListSkeleton rows={10} /></div>
            ) : events.error ? (
                <div className="rounded-lg border border-border bg-card"><ErrorState error={events.error} onRetry={() => events.refetch()} /></div>
            ) : view === "month" ? (
                <MonthGrid anchor={date} from={from} events={list} onOpenEvent={openEvent} onOpenDay={(d) => set({ view: "day", date: toDateParam(d) })} />
            ) : view === "agenda" ? (
                <AgendaList events={list} onOpenEvent={openEvent} emptyText="Nothing in the next 14 days" />
            ) : (
                <TimeGrid days={days} events={list} onOpenEvent={openEvent} onSelectSlot={canCreate ? (start) => setCreate({ open: true, start }) : undefined} />
            )}
            <CalendarSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
            <EventPreviewDialog eventId={preview?.id ?? null} occurrence={preview?.occurrence} onClose={() => setPreview(null)} />
            <EventFormDialog open={create.open} onOpenChange={(o) => { setCreate((c) => ({ ...c, open: o })); if (!o && startCreate) navigate(Routes.calendar.root, { replace: true }); }} initialStart={create.start} />
        </div>
    );
}
