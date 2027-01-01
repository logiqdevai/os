---
title: Edit, cancel or delete an event
summary: Change an event's time, place or people, change one date of a repeating event, or cancel it and tell attendees.
order: 30
keywords: [reschedule, move meeting, change time, cancel meeting, delete event, restore event, trash, recurring, occurrence, series]
permissions: [calendar.events.update_own, calendar.events.delete_own, calendar.events.manage, calendar.trash.manage]
mcp_tools: [calendar_events_update, calendar_events_update_occurrence, calendar_events_cancel, calendar_trash_list, calendar_trash_restore, calendar_events_delete]
related: [create-a-calendar-event, respond-to-an-event-invitation, restore-from-the-trash]
---

You can change an event you organize at any time. Attendees are told when the time or place changes. Cancel an event when people were invited; delete it only when nobody needs to be told.

## Before you start
- You need permission to edit your own events (you must be the organizer, or be able to edit the calendar). Deleting needs permission to delete your own events.

## Edit an event
1. Go to [Calendar](/calendar) and click the event. A quick view opens with the time, place, people and notes; click **Open event** to see it in full.
2. Click **Edit**. The **Edit event** dialog opens with the same fields as when you created it.
3. Make your changes and click **Save changes**.

To change only the notes, type directly in the **Notes** box on the event page. Notes save on their own.

## Change one date of a repeating event
1. Open the occurrence you want to change from the calendar (click it on that date).
2. Click **Edit this one** to change only this date, or **Edit series** to change every date.
3. In **Edit this occurrence**, change the time or details and click **Save this occurrence**. The rest of the series stays as it is.

## Cancel an event
1. Click the event on the calendar (or open it) and click **Cancel event**.
2. Optionally enter a reason. It is shared with attendees.
3. If the event is synced with Google Calendar or Microsoft 365, **Also remove from Google Calendar** (or Microsoft 365) is turned on. Turn it off to keep the copy there; it then no longer syncs with the app. For a repeating event this applies to **Cancel all**; a single cancelled date is always removed there.
4. For a single event click **Cancel event**. For a repeating event, click **Only this one** to cancel that date, or **Cancel all** to cancel the whole series. Click **Keep event** to go back.

Attendees are notified. The event stays in the calendar, crossed out and marked **Cancelled**.

## Delete an event
1. Click the event on the calendar (or open it) and click **Move to trash**.
2. If the event is synced with Google Calendar or Microsoft 365, the dialog shows **Also remove from Google Calendar** (or Microsoft 365), turned on. Turn it off to keep the copy there; it then no longer syncs with the app.
3. Confirm with **Move to trash**.

> Deleting removes the event for everyone without a cancellation notice. Use **Cancel event** when people were invited.

The event goes to the [Calendar trash](/calendar/trash). Deleting a repeating event takes the dates you changed with it, and they come back together. You can restore it there until the trash period ends (30 days by default); then it is deleted permanently. A restored event is sent to Google Calendar or Microsoft 365 again on the next sync. You see the trashed events you could delete; deleting from the trash right away needs permission to manage the Calendar trash. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).

## Good to know
- A changed occurrence shows "Changed occurrence ... of a repeating series" with a link back to the series.
- A cancelled event can no longer be edited.
