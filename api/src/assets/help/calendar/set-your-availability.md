---
title: Set your working hours and days off
summary: Tell the calendar when you are available, which days you are off and your time zone.
order: 60
keywords: [working hours, office hours, availability, schedule, day off, holiday, time zone, timezone]
permissions: [calendar.availability.read, calendar.availability.manage]
mcp_tools: [calendar_availability_schedules_list, calendar_availability_schedules_create, calendar_availability_schedules_update, calendar_availability_schedules_archive, calendar_preferences_update]
related: [create-a-booking-link, find-a-time-with-team-availability]
---

Your availability decides when you show as free to colleagues and which times customers can pick on your booking links. Busy events in your calendar are always respected on top of it.

## Before you start
- You need permission to manage availability to change it. With read permission only, the page is shown but locked.

## Steps
1. Go to [My availability](/calendar/availability).
2. Under **Time zone**, choose your time zone.
3. Under **Weekly hours**, turn each day on or off. For a day that is on, set the start and end time.
4. Click **Add hours** to add a second window on the same day (for example a split day with a lunch break). Use the bin icon to remove a window.
5. Under **Days off and exceptions**, choose a date, add an optional reason and click **Add day off**.

Changes save on their own; the save status shows in the top right.

## Good to know
- Until you change anything, Monday to Friday 09:00–17:00 is used.
- Each window must end after it starts. Otherwise the page shows "Each window must end after it starts." and does not save.
- Approved leave and company holidays from People are respected automatically: that time is left out of free/busy,
  suggested times and your booking links. You don't need to add them as days off. Half-day leave or a half-day holiday
  frees only that half of the day. API clients can turn this off per schedule with `honor_leave` and `honor_holidays`.
