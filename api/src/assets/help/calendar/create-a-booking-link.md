---
title: Create a booking link
summary: Share a public page where customers pick a free time with you or your team, based on real availability.
order: 70
keywords: [booking page, scheduling link, appointment page, calendly, book a call, round robin, meeting link, self scheduling]
permissions: [calendar.booking_links.manage]
mcp_tools: [calendar_booking_links_list, calendar_booking_links_get, calendar_booking_links_slots_preview, calendar_booking_links_create, calendar_booking_links_update]
related: [manage-bookings, set-your-availability, schedule-a-meeting-with-a-lead-or-contact]
---

A booking link is a public page at `/book/your-organization/your-link` where anyone can pick a free time, without an account. Only free slots are shown, never your calendar.

## Before you start
- You need permission to manage booking links.
- Set your working hours first, see [Set your working hours and days off](/guide/calendar/set-your-availability). Slots are taken from the hosts' availability minus their busy events.

## Steps
1. Go to [Booking links](/calendar/booking-links) and click **New booking link**.
2. Enter a **Name** such as "Intro call". The **Link address** fills in from the name; you can change it. The full address is shown below the field.
3. Under **Hosts**, add the people who take these meetings. You are added by default.
4. If you add more than one host, choose **With several hosts**:
   - **One host**: only the first host is booked.
   - **Round robin (any free host)**: each booking goes to one free host, in turn.
   - **Collective (all hosts)**: the time must suit all hosts, and all of them are booked.
5. Set **Duration (min)**, **Break after (min)**, **Minimum notice (min)** and **Bookable days ahead**.
6. Add a **Location or meeting link** and a **Description** for the booking page.
7. Turn on **A host confirms each booking** if you want to approve requests before they are final.
8. Optionally write a **Message after booking**.
9. Leave **Status** on **Active** and click **Create link**.

## Share the link
1. In [Booking links](/calendar/booking-links), open the row menu (**...**) of the link.
2. Click **Copy link** and send it, or click **Open booking page** to see what customers see.

## Pause or edit a link
- Use **Pause** in the row menu to stop new bookings, and **Activate** to turn the link back on. A paused or archived link shows "This booking page is not available". To bring back an archived link, filter the list by **Archived** and click **Activate** in its row menu.
- Click a row or **Edit** to change the link. Changes save on their own; click **Done** to close.

## What the customer sees
The customer picks a day and a time, fills in **Your name**, **Email**, an optional phone number and notes, and clicks **Confirm booking** (or **Request this time** when a host must confirm). If someone else took that time a moment earlier, they are asked to pick another one.

## Good to know
- Each booking creates an event in the host's calendar and notifies the hosts.
- Hosts are never offered on their approved leave or on company holidays (see [Set your availability](/guide/calendar/set-your-availability)).
- API clients can also set `duration_options` (other meeting lengths the customer may pick) and
  `cancellation_notice_minutes` (how close to the start a host may still cancel a booking).
- The list shows how many upcoming bookings each link has, and its page views and bookings over the last 30 days.
