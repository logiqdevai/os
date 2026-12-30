import { useState } from "react";
import { Link } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { Ban, Bell, Building2, CalendarDays, Check, ExternalLink, HelpCircle, Lock, MapPin, Repeat, Trash2, Users, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorState, ListSkeleton } from "@/components/ui/states";
import { cn } from "@/lib/utils";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { AttendeeResponseOptions, EventVisibilityFormOptions, ReminderFormOptions, RepeatFormOptions } from "@/config/constants/dropdowns/calendar/calendar.options";
import { useCalendarEvent, useRespondEvent } from "@/features/calendar/hooks/use-calendar";
import type { AttendeeResponse } from "@/features/calendar/interfaces/calendar.interfaces";
import { dotClass, dotStyle } from "../utils/calendar.utils";
import { CancelEventDialog, DeleteEventDialog } from "./event-remove-dialogs";

const RESPONSE_VARIANT: Record<AttendeeResponse, "success" | "warning" | "danger" | "neutral"> = { ACCEPTED: "success", TENTATIVE: "warning", DECLINED: "danger", NEEDS_ACTION: "neutral" };
const PEOPLE_SHOWN = 6;

/**
 * Quick view of an event, opened by clicking it on /calendar. "Open event" goes to the full page
 * (/calendar/events/:id?occurrence=), where it is also edited. Cancel and Delete work from here too.
 * @perm calendar.events.read_own / read (masked private events show "Busy") · RSVP own attendee row · cancel calendar.events.update_own (can_edit) · delete calendar.events.delete_own (can_delete)
 * @api GET /calendar/events/:id · POST /calendar/events/:id/respond · POST /calendar/events/:id/cancel · DELETE /calendar/events/:id
 * @states loading · error / no access · masked (busy only) · cancelled
 */
export function EventPreviewDialog({ eventId, occurrence, onClose }: { eventId: string | null; occurrence?: string | null; onClose: () => void }) {
    const q = useCalendarEvent(eventId ?? undefined);
    const respond = useRespondEvent();
    const [confirm, setConfirm] = useState<"cancel" | "delete" | null>(null);
    const e = q.data;
    const href = eventId ? `/calendar/events/${eventId}${occurrence ? `?occurrence=${encodeURIComponent(occurrence)}` : ""}` : "#";

    const start = e ? (occurrence ? parseISO(occurrence) : parseISO(e.starts_at)) : null;
    const end = e && start ? new Date(start.getTime() + (parseISO(e.ends_at).getTime() - parseISO(e.starts_at).getTime())) : null;
    const when = e && start && end ? (e.all_day ? `${format(start, "EEEE, d MMMM yyyy")} · All day` : `${format(start, "EEEE, d MMMM yyyy")} · ${format(start, "HH:mm")} – ${format(end, "HH:mm")}`) : "";
    const cancelled = e?.status === "CANCELLED";
    const people = e?.attendees ?? [];

    return (
        <Dialog open={!!eventId} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-lg">
                {q.isLoading ? (
                    <>
                        <DialogHeader><DialogTitle>Event</DialogTitle><DialogDescription className="sr-only">Loading the event</DialogDescription></DialogHeader>
                        <ListSkeleton rows={4} />
                    </>
                ) : q.error || !e ? (
                    <>
                        <DialogHeader><DialogTitle>Event</DialogTitle><DialogDescription className="sr-only">The event could not be loaded</DialogDescription></DialogHeader>
                        <ErrorState error={q.error} onRetry={() => q.refetch()} />
                    </>
                ) : e.masked ? (
                    <>
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">Busy <Badge variant="neutral"><Lock className="size-3" /> Private</Badge></DialogTitle>
                            <DialogDescription>{when}</DialogDescription>
                        </DialogHeader>
                        <p className="text-sm text-muted-foreground">This time is blocked in {e.calendar.name}. The details are private.</p>
                    </>
                ) : (
                    <>
                        <DialogHeader>
                            <DialogTitle className={cn("pr-6", cancelled && "line-through opacity-70")}>{e.title}</DialogTitle>
                            <DialogDescription className="flex flex-wrap items-center gap-1.5">
                                {cancelled && <Badge variant="danger">Cancelled</Badge>}
                                {e.status === "TENTATIVE" && <Badge variant="neutral">Tentative</Badge>}
                                {e.event_type && <Badge variant="info">{e.event_type.name}</Badge>}
                                <span className="sr-only">Event details</span>
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-2.5 text-[13px] text-body">
                            <p className="flex items-start gap-2 text-foreground"><CalendarDays className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{when}</p>
                            {e.recurrence && <p className="flex items-center gap-2"><Repeat className="size-4 text-muted-foreground" />{getDropdownOptionLabel(RepeatFormOptions, e.recurrence.freq)}{e.recurrence.count ? ` · ${e.recurrence.count} times` : ""}</p>}
                            {e.location && <p className="flex items-center gap-2"><MapPin className="size-4 shrink-0 text-muted-foreground" /><span className="truncate">{e.location}</span></p>}
                            {e.meeting_url && !cancelled && (
                                <Button size="sm" asChild><a href={e.meeting_url} target="_blank" rel="noreferrer"><Video /> Join meeting</a></Button>
                            )}
                            {e.resources?.length ? <p className="flex items-center gap-2"><Building2 className="size-4 text-muted-foreground" />{e.resources.map((r) => `${r.name}${r.status === "REQUESTED" ? " (requested)" : ""}`).join(", ")}</p> : null}
                            <p className="flex items-center gap-2"><span className={cn("ml-1 size-2 rounded-full", dotClass(e.calendar.color))} style={dotStyle(e.calendar.color)} /><span className="ml-1">{e.calendar.name} · {getDropdownOptionLabel(EventVisibilityFormOptions, e.visibility)}</span></p>
                            {e.reminders?.length ? <p className="flex items-center gap-2"><Bell className="size-4 text-muted-foreground" />{e.reminders.map((r) => getDropdownOptionLabel(ReminderFormOptions, String(r.minutes_before))).join(", ")}</p> : null}
                        </div>

                        {people.length > 0 && (
                            <div>
                                <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Users className="size-3.5" /> {people.length} {people.length === 1 ? "person" : "people"}</p>
                                <ul className="divide-y divide-border-soft rounded-lg border border-border">
                                    {people.slice(0, PEOPLE_SHOWN).map((a) => (
                                        <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                                            <span className="truncate text-[13px] text-foreground">{a.name ?? a.email}{a.is_organizer ? " · organizer" : ""}</span>
                                            <Badge variant={RESPONSE_VARIANT[a.response]}>{getDropdownOptionLabel(AttendeeResponseOptions, a.response)}</Badge>
                                        </li>
                                    ))}
                                    {people.length > PEOPLE_SHOWN && <li className="px-3 py-1.5 text-xs text-muted-foreground">and {people.length - PEOPLE_SHOWN} more</li>}
                                </ul>
                            </div>
                        )}

                        {e.description && <p className="line-clamp-4 whitespace-pre-wrap text-[13px] text-body">{e.description}</p>}

                        {e.my_attendee && !e.is_organizer && !cancelled && (
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px] text-foreground">Going?</span>
                                {([["ACCEPTED", "Yes", Check], ["TENTATIVE", "Maybe", HelpCircle], ["DECLINED", "No", X]] as const).map(([r, label, Icon]) => (
                                    <Button key={r} size="sm" variant={e.my_attendee?.response === r ? "default" : "outline"} aria-pressed={e.my_attendee?.response === r} onClick={() => respond.mutate({ id: e.id, response: r })}>
                                        <Icon /> {label}
                                    </Button>
                                ))}
                            </div>
                        )}
                    </>
                )}
                <DialogFooter className="gap-2 sm:justify-between">
                    <div className="flex gap-2">
                        {e && !e.masked && !cancelled && e.can_edit && <Button variant="outline" size="sm" onClick={() => setConfirm("cancel")}><Ban /> Cancel event</Button>}
                        {e && !e.masked && e.can_delete && <Button variant="outline" size="sm" className="text-destructive" onClick={() => setConfirm("delete")}><Trash2 /> Move to trash</Button>}
                    </div>
                    <div className="flex gap-2">
                        <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>
                        {eventId && <Button size="sm" asChild><Link to={href}><ExternalLink /> Open event</Link></Button>}
                    </div>
                </DialogFooter>
            </DialogContent>
            {e && !e.masked && (
                <>
                    <CancelEventDialog event={e} occurrence={occurrence} open={confirm === "cancel"} onOpenChange={(o) => setConfirm(o ? "cancel" : null)} onDone={(onlyThis) => onlyThis && onClose()} />
                    <DeleteEventDialog event={e} open={confirm === "delete"} onOpenChange={(o) => setConfirm(o ? "delete" : null)} onDone={onClose} />
                </>
            )}
        </Dialog>
    );
}
