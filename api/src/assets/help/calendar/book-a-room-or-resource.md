---
title: Book a room or equipment
summary: Add meeting rooms, equipment or vehicles, book them on events and approve requests.
order: 110
keywords: [meeting room, room booking, equipment, vehicle, projector, resource, approve room, archive resource, restore resource]
permissions: [calendar.events.create, calendar.resources.manage]
mcp_tools: [calendar_events_create, calendar_resources_list, calendar_resources_schedule_read, calendar_resources_create, calendar_resources_update, calendar_resources_archive, calendar_resources_restore, calendar_resource_requests_list, calendar_resource_requests_approve, calendar_resource_requests_decline]
related: [create-a-calendar-event]
---

Rooms and resources are things people can add to events, like a meeting room, a projector or a company car. Double bookings are blocked.

## Before you start
- Anyone who can create events can book a room. Adding, changing and approving rooms needs permission to manage resources.

## Add a room or resource
1. Go to [Rooms & resources](/calendar/resources) and click **New resource**.
2. Enter a **Name** and choose the **Kind**: **Room**, **Equipment**, **Vehicle** or **Other**.
3. Optionally add a **Code**, **Capacity**, **Location** and **Description**.
4. Turn on **Bookings need approval** if someone must approve each booking.
5. Click **Create resource**.

## Book a room on an event
1. Create or edit an event (see [Create a calendar event](/guide/calendar/create-a-calendar-event)).
2. In **Rooms & resources**, click **Book a room** and pick one or more.
3. Save the event. If the room is already taken at that time, the dialog says so and you can pick another time or room.

The event page lists booked rooms. A room that needs approval shows "(requested)" until it is approved.

## Approve room requests
When someone books a resource that needs approval, its managers (or, when it has none, everyone who manages resources)
get a notification that opens this page.

1. Go to [Rooms & resources](/calendar/resources).
2. Under **Waiting for approval**, click **Approve** or **Decline** for each request.

## Good to know
- The **Approval** column shows **Required** or **Automatic** for each resource.
- **Archive** (in the row menu) stops a resource from being added to new events. Existing bookings stay.
- To bring a resource back, switch the list filter from **Active** to **Archived** and choose **Restore** in its row menu.
