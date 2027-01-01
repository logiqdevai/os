import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { patchEntity, removeEntity, useOptimisticMutation } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import { memberOptionsKey } from "@/features/admin/members/hooks/use-members";
import { teamOptionsKey } from "@/features/admin/teams/hooks/use-teams";
import * as service from "../services/calendar.services";
import type { AttendeeResponse, CalendarPreferences } from "../interfaces/calendar.interfaces";
import type { UnknownRecord } from "@/interfaces/api/unknown-record.interface";

export const CALENDAR_KEY = ["calendar"] as const;
/** Calendar configuration (event types, my preferences): a separate root, not refetched by every event write. */
const CONFIG = ["calendar-config"] as const;
export const useCalendarEvents = (params: UnknownRecord, enabled = true) =>
    useQuery({ queryKey: [...CALENDAR_KEY, "events", params], queryFn: () => service.getEvents(params), placeholderData: keepPreviousData, enabled });
/** Items of calendar sources (reminders group, other apps' dates) for the visible range. */
export const useCalendarItems = (params: UnknownRecord, enabled = true) =>
    useQuery({ queryKey: [...CALENDAR_KEY, "items", params], queryFn: () => service.getItems(params), placeholderData: keepPreviousData, enabled });
export const useCalendarSources = () => useQuery({ queryKey: [...CONFIG, "sources"], queryFn: service.getSources, staleTime: STALE.config });

// 19 §7 connected calendars
const CONNECTIONS = [...CALENDAR_KEY, "connections"] as const;
export const isSyncing = (c: { status: string; last_synced_at: string | null; last_run: { status: string } | null }) => c.last_run?.status === "RUNNING" || (c.status === "ACTIVE" && !c.last_synced_at);
/** Polls every 3 s while a sync runs (the first sync after connecting can take a minute). */
export const useCalendarConnections = (enabled = true) =>
    useQuery({
        queryKey: CONNECTIONS,
        queryFn: service.getConnections,
        enabled,
        refetchInterval: (q) => (q.state.data?.data.some(isSyncing) ? 3000 : false),
    });
/** One connection with its calendars and recent runs; polls while it syncs. */
export const useCalendarConnection = (id: string | undefined) =>
    useQuery({
        queryKey: [...CONNECTIONS, id],
        queryFn: () => service.getConnection(id as string),
        enabled: !!id,
        retry: false,
        refetchInterval: (q) => (q.state.data && isSyncing(q.state.data) ? 3000 : false),
    });
export const useConferencingOptions = (enabled = true) => useQuery({ queryKey: [...CALENDAR_KEY, "conferencing"], queryFn: service.getConferencing, enabled, staleTime: STALE.config, retry: false });
export const useConnectCalendar = () => useMutation({ mutationFn: service.connectCalendar, meta: { errorTitle: "Could not start connecting" } });
export const useCompleteConnection = () => useCalendarMutation(service.completeConnection, "Could not finish connecting");
export const useUpdateConnection = () =>
    useCalendarMutation(({ id, ...body }: { id: string } & Parameters<typeof service.updateConnection>[1]) => service.updateConnection(id, body), "Could not save the connection");
export const useUpdateConnectionCalendar = () =>
    useCalendarMutation(({ id, calendarId, ...body }: { id: string; calendarId: string } & Parameters<typeof service.updateConnectionCalendar>[2]) => service.updateConnectionCalendar(id, calendarId, body), "Could not save the calendar");
export const useSyncConnection = () => useCalendarMutation(service.syncConnection, "Could not sync");
export const useDisconnectConnection = () => useCalendarMutation(service.disconnectConnection, "Could not disconnect");
export const useCalendarEvent = (id: string | undefined) => useQuery({ queryKey: [...CALENDAR_KEY, "event", id], queryFn: () => service.getEvent(id as string), enabled: !!id, retry: false });
export const useCalendars = (params: UnknownRecord = {}, enabled = true) => useQuery({ queryKey: [...CALENDAR_KEY, "calendars", params], queryFn: () => service.getCalendars(params), enabled });
export const useCalendarDetail = (id: string | undefined) => useQuery({ queryKey: [...CALENDAR_KEY, "calendar", id], queryFn: () => service.getCalendar(id as string), enabled: !!id });
export const useEventTypes = (enabled = true) => useQuery({ queryKey: [...CONFIG, "event-types"], queryFn: service.getEventTypes, staleTime: STALE.config, enabled });
export const useCalendarPreferences = (enabled = true) => useQuery({ queryKey: [...CONFIG, "preferences"], queryFn: service.getPreferences, staleTime: STALE.config, enabled });
export const useCalendarPeople = (search: string, enabled = true) =>
    useQuery({ queryKey: memberOptionsKey("calendar", search), queryFn: () => service.getPeople({ search: search || undefined, limit: 30 }), placeholderData: keepPreviousData, enabled, staleTime: STALE.options });
export const useCalendarTeamMembers = (teamId: string | undefined) =>
    useQuery({ queryKey: memberOptionsKey("calendar", "team", teamId), queryFn: () => service.getPeople({ team_id: teamId, limit: 30 }), enabled: !!teamId, staleTime: STALE.options });
export const useCalendarTeams = (enabled = true) => useQuery({ queryKey: teamOptionsKey("calendar"), queryFn: service.getTeams, staleTime: STALE.options, enabled });
export const useSchedules = (enabled = true) => useQuery({ queryKey: [...CALENDAR_KEY, "schedules"], queryFn: service.getSchedules, enabled });
export const useFreeBusy = (params: UnknownRecord, enabled = true) =>
    useQuery({ queryKey: [...CALENDAR_KEY, "free-busy", params], queryFn: () => service.getFreeBusy(params), placeholderData: keepPreviousData, enabled });
export const useSuggestions = (params: UnknownRecord, enabled = true) => useQuery({ queryKey: [...CALENDAR_KEY, "suggest", params], queryFn: () => service.getSuggestions(params), enabled });
export const useResources = (params: UnknownRecord = {}, enabled = true) => useQuery({ queryKey: [...CALENDAR_KEY, "resources", params], queryFn: () => service.getResources(params), enabled });
export const useResourceRequests = (enabled = true) => useQuery({ queryKey: [...CALENDAR_KEY, "resource-requests"], queryFn: service.getResourceRequests, enabled });
export const useBookingLinks = (params: UnknownRecord, enabled = true) =>
    useQuery({ queryKey: [...CALENDAR_KEY, "booking-links", params], queryFn: () => service.getBookingLinks(params), placeholderData: keepPreviousData, enabled });
export const useBookingLink = (id: string | undefined) => useQuery({ queryKey: [...CALENDAR_KEY, "booking-link", id], queryFn: () => service.getBookingLink(id as string), enabled: !!id });
export const useBookings = (params: UnknownRecord, enabled = true) =>
    useQuery({ queryKey: [...CALENDAR_KEY, "bookings", params], queryFn: () => service.getBookings(params), placeholderData: keepPreviousData, enabled });
export const useBooking = (id: string | undefined) => useQuery({ queryKey: [...CALENDAR_KEY, "booking", id], queryFn: () => service.getBooking(id as string), enabled: !!id, retry: false });

/**
 * Non-optimistic calendar mutation (creations and server-computed results such as recurrences, feeds and conflicts):
 * refreshes the calendar when it settles. No success toasts (the UI shows the result); failures are toasted once by
 * the global MutationCache — `errorToast: false` when the form shows the error itself.
 */
function useCalendarMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>, errorTitle: string, errorToast = true) {
    const qc = useQueryClient();
    return useMutation({ mutationFn: fn, meta: { errorTitle, errorToast }, onSettled: () => qc.invalidateQueries({ queryKey: CALENDAR_KEY }) });
}
/** Optimistic calendar mutation over the whole calendar cache (ids are unique, so patches find every copy). */
function useCalendarOptimistic<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>, errorTitle: string, apply: (qc: QueryClient, args: TArgs) => void, errorToast = true) {
    return useOptimisticMutation<TResult, TArgs>({ roots: [CALENDAR_KEY], meta: { errorTitle, errorToast }, mutationFn: fn, apply });
}
const now = () => new Date().toISOString();

/** Event forms show conflicts (e.g. a booked room) on the field and toast once; creation opens the new event. */
export const useCreateEvent = () => useCalendarMutation(service.createEvent, "Could not create event");
/** Optimistic: the event (in every view and its detail page) shows the new values at once. */
export const useUpdateEvent = ({ inline = false }: { inline?: boolean } = {}) =>
    useCalendarOptimistic(service.updateEvent, "Could not update event", (qc, { id, ...dto }) => patchEntity(qc, CALENDAR_KEY, id, dto), !inline);
export const useEditOccurrence = () => useCalendarMutation(service.editOccurrence, "Could not update this occurrence");
export const useCancelEvent = () =>
    useCalendarOptimistic(service.cancelEvent, "Could not cancel event", (qc, { id, occurrence_start }) => {
        // A whole series / single event shows as cancelled at once; a single occurrence is recomputed by the refresh.
        if (!occurrence_start) patchEntity(qc, CALENDAR_KEY, id, { status: "CANCELLED" });
    });
export const useDeleteEvent = () => useCalendarOptimistic(service.deleteEvent, "Could not delete event", (qc, { id }) => removeEntity(qc, CALENDAR_KEY, id));
/** RSVP: the chosen answer is highlighted at once in the detail page and every view. */
export const useRespondEvent = () =>
    useCalendarOptimistic(service.respondEvent, "Could not send your response", (qc, { id, response }: { id: string; response: AttendeeResponse }) =>
        patchEntity<{ my_response?: AttendeeResponse | null; my_attendee?: { response: AttendeeResponse } | null }>(qc, CALENDAR_KEY, id, (e) => ({
            ...e,
            ...("my_response" in e && { my_response: response }),
            ...(e.my_attendee && { my_attendee: { ...e.my_attendee, response } }),
        })),
    );
export const useCreateCalendar = () => useCalendarMutation(service.createCalendar, "Could not create calendar");
export const useUpdateCalendar = ({ inline = false }: { inline?: boolean } = {}) =>
    useCalendarOptimistic(service.updateCalendar, "Could not save calendar", (qc, { id, ...dto }) => patchEntity(qc, CALENDAR_KEY, id, dto), !inline);
/** Archive: the calendar leaves the list at once (its detail cache shows it archived). */
export const useArchiveCalendar = () =>
    useCalendarOptimistic(service.archiveCalendar, "Could not archive calendar", (qc, id) => {
        removeEntity(qc, CALENDAR_KEY, id);
        patchEntity(qc, CALENDAR_KEY, id, { archived_at: now() });
    });
/** Restore: the calendar leaves the archived list at once (its detail cache shows it active). */
export const useRestoreCalendar = () =>
    useCalendarOptimistic(service.restoreCalendar, "Could not restore calendar", (qc, id) => {
        removeEntity(qc, CALENDAR_KEY, id);
        patchEntity(qc, CALENDAR_KEY, id, { archived_at: null });
    });
export const useShareCalendar = () => useCalendarMutation(service.shareCalendar, "Could not share calendar");
export const useUnshareCalendar = () =>
    useCalendarOptimistic(service.unshareCalendar, "Could not remove share", (qc, { shareId }) => removeEntity(qc, CALENDAR_KEY, shareId));
/** Feed links are generated by the server: the dialog shows the new link when it arrives. */
export const useRotateCalendarFeed = () => useCalendarMutation(service.rotateCalendarFeed, "Could not create the link");
export const useRevokeCalendarFeed = () => useCalendarMutation(service.revokeCalendarFeed, "Could not turn off the link");
/** Preferences (e.g. calendar sources): applied at once; the views they shape (source items) refresh after. */
export const useUpdateCalendarPreferences = () =>
    useOptimisticMutation({
        roots: [CONFIG],
        alsoInvalidate: [CALENDAR_KEY],
        meta: { errorTitle: "Could not save preferences" },
        mutationFn: service.updatePreferences,
        apply: (qc, dto) => qc.setQueryData<CalendarPreferences>([...CONFIG, "preferences"], (p) => (p ? { ...p, ...dto } : p)),
    });
/** Availability: the editor keeps its own draft; `inline` when it autosaves with <SaveStatus />. */
export const useCreateSchedule = ({ inline = false }: { inline?: boolean } = {}) => useCalendarMutation(service.createSchedule, "Could not save availability", !inline);
export const useUpdateSchedule = ({ inline = false }: { inline?: boolean } = {}) =>
    useCalendarOptimistic(service.updateSchedule, "Could not save availability", (qc, { id, ...dto }) => patchEntity(qc, CALENDAR_KEY, id, dto), !inline);
export const useDeleteSchedule = () => useCalendarOptimistic(service.deleteSchedule, "Could not remove schedule", (qc, id) => removeEntity(qc, CALENDAR_KEY, id));
export const useCreateResource = () => useCalendarMutation(service.createResource, "Could not create resource");
export const useUpdateResource = ({ inline = false }: { inline?: boolean } = {}) =>
    useCalendarOptimistic(service.updateResource, "Could not save resource", (qc, { id, ...dto }) => patchEntity(qc, CALENDAR_KEY, id, dto), !inline);
export const useArchiveResource = () => useCalendarOptimistic(service.archiveResource, "Could not archive resource", (qc, id) => removeEntity(qc, CALENDAR_KEY, id));
/** Restore: the resource leaves the archived list at once and can be booked again. */
export const useRestoreResource = () => useCalendarOptimistic(service.restoreResource, "Could not restore resource", (qc, id) => removeEntity(qc, CALENDAR_KEY, id));
/** Approve / decline a room request: it leaves the queue at once. Pass `requestId` (never sent). */
export const useDecideResourceRequest = () =>
    useCalendarOptimistic(
        (v: Parameters<typeof service.decideResourceRequest>[0] & { requestId?: string }) => service.decideResourceRequest(v),
        "Could not handle the request",
        (qc, { requestId }) => { if (requestId) removeEntity(qc, CALENDAR_KEY, requestId); },
    );
export const useCreateBookingLink = () => useCalendarMutation(service.createBookingLink, "Could not create booking link");
export const useUpdateBookingLink = ({ inline = false }: { inline?: boolean } = {}) =>
    useCalendarOptimistic(service.updateBookingLink, "Could not save booking link", (qc, { id, ...dto }) => patchEntity(qc, CALENDAR_KEY, id, dto), !inline);
const BOOKING_STATUS: Record<string, string> = { confirm: "CONFIRMED", cancel: "CANCELLED", "no-show": "NO_SHOW", complete: "COMPLETED" };
/** Booking actions: the status badge changes at once. */
export const useBookingAction = () =>
    useCalendarOptimistic(service.bookingAction, "Could not update booking", (qc, { id, action }) => patchEntity(qc, CALENDAR_KEY, id, { status: BOOKING_STATUS[action] }));

// Public booking page (no session)
export const usePublicBookingPage = (orgSlug: string | undefined, slug: string | undefined) =>
    useQuery({ queryKey: ["public-booking", orgSlug, slug], queryFn: () => service.getPublicBookingPage(orgSlug as string, slug as string), enabled: !!orgSlug && !!slug, retry: false });
export const usePublicSlots = (id: string | undefined, params: UnknownRecord) =>
    useQuery({ queryKey: ["public-booking", "slots", id, params], queryFn: () => service.getPublicSlots(id as string, params), enabled: !!id, placeholderData: keepPreviousData, retry: false });
/** The public page shows booking errors inline (slot taken, validation), so no toast. */
export const useCreatePublicBooking = () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: service.createPublicBooking, meta: { errorToast: false }, onSuccess: () => qc.invalidateQueries({ queryKey: ["public-booking", "slots"] }) });
};
