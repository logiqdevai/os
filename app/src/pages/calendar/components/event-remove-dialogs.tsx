import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useCancelEvent, useDeleteEvent } from "@/features/calendar/hooks/use-calendar";
import type { CalendarEventDetail } from "@/features/calendar/interfaces/calendar.interfaces";
import { ProviderCopySwitch } from "./provider-copy-switch";

type EventLike = Pick<CalendarEventDetail, "id" | "title" | "recurring" | "synced_to">;

/**
 * Cancel an event (event page and the calendar quick view). Attendees are notified; a repeating event can cancel one
 * occurrence or the series. Synced events offer to keep the Google / Microsoft copy (whole event only).
 * @perm calendar.events.update_own (organizer / calendar editor) · @api POST /calendar/events/:id/cancel {reason, occurrence_start, remove_from_provider}
 * @audit calendar_event.cancelled / occurrence_cancelled
 */
export function CancelEventDialog({ event, occurrence, open, onOpenChange, onDone }: { event: EventLike; occurrence?: string | null; open: boolean; onOpenChange: (o: boolean) => void; onDone?: (onlyThis: boolean) => void }) {
    const cancel = useCancelEvent();
    const [reason, setReason] = useState("");
    const [removeFromProvider, setRemoveFromProvider] = useState(true);
    useEffect(() => {
        if (open) { setReason(""); setRemoveFromProvider(true); }
    }, [open]);

    // Optimistic: the event shows "Cancelled" at once (a single occurrence leaves the calendar).
    const run = (onlyThis: boolean) => {
        cancel.mutate({ id: event.id, reason: reason || undefined, ...(onlyThis && occurrence ? { occurrence_start: occurrence } : { remove_from_provider: removeFromProvider }) });
        onOpenChange(false);
        onDone?.(onlyThis);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Cancel “{event.title}”?</DialogTitle>
                    <DialogDescription>Attendees are notified. The event stays in the calendar as cancelled.</DialogDescription>
                </DialogHeader>
                <Textarea rows={3} placeholder="Reason (optional, shared with attendees)" value={reason} onChange={(ev) => setReason(ev.target.value)} aria-label="Reason" />
                <ProviderCopySwitch
                    providers={event.synced_to}
                    checked={removeFromProvider}
                    onCheckedChange={setRemoveFromProvider}
                    hint={event.recurring && occurrence ? "Applies to “Cancel all”. A single cancelled occurrence is always removed there. Turn off to keep the copy, no longer synced." : undefined}
                />
                <DialogFooter className="gap-2">
                    <Button variant="ghost" onClick={() => onOpenChange(false)}>Keep event</Button>
                    {event.recurring && occurrence && <Button variant="outline" onClick={() => run(true)}>Only this one</Button>}
                    <Button variant="destructive" onClick={() => run(false)}>{event.recurring ? "Cancel all" : "Cancel event"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Move an event to the Calendar trash (event page and the calendar quick view); a series takes its edited occurrences
 * with it. Synced events offer to keep the Google / Microsoft copy. @perm calendar.events.delete_own (can_delete)
 * · @api DELETE /calendar/events/:id?remove_from_provider= · @audit calendar_event.trashed
 */
export function DeleteEventDialog({ event, open, onOpenChange, onDone }: { event: EventLike; open: boolean; onOpenChange: (o: boolean) => void; onDone?: () => void }) {
    const remove = useDeleteEvent();
    const [removeFromProvider, setRemoveFromProvider] = useState(true);
    useEffect(() => {
        if (open) setRemoveFromProvider(true);
    }, [open]);

    return (
        <ConfirmationDialog
            isOpen={open}
            onClose={() => onOpenChange(false)}
            title="Move this event to the trash?"
            description="It is removed for everyone, without a cancellation notice. Prefer “Cancel event” when people were invited. You can restore it from the Calendar trash; after the trash period it is deleted permanently."
            confirmText="Move to trash"
            variant="destructive"
            onConfirm={() => { remove.mutate({ id: event.id, remove_from_provider: removeFromProvider }); onOpenChange(false); onDone?.(); }}
        >
            <ProviderCopySwitch providers={event.synced_to} checked={removeFromProvider} onCheckedChange={setRemoveFromProvider} />
        </ConfirmationDialog>
    );
}
