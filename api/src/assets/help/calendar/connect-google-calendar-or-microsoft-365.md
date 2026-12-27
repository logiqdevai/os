---
title: Connect Google Calendar or Microsoft 365
summary: Sync your events and reminders both ways with Google Calendar or Outlook, pick a default calendar and create Meet or Teams links.
order: 27
keywords: [google calendar, outlook, microsoft 365, office 365, sync, two-way sync, connect calendar, google meet, teams, integration, default calendar]
permissions: [calendar.sync.manage_own, calendar.sync.manage]
mcp_tools: [calendar_connections_read, calendar_connections_connect, calendar_connections_update, calendar_connections_update_calendar, calendar_connections_sync, calendar_connections_disconnect]
related: [choose-what-shows-on-your-calendar, create-a-calendar-event, subscribe-to-a-calendar-from-google-apple-or-outlook]
---

Connect your Google or Microsoft account to keep your calendars in step. Events you add in the app appear in Google Calendar or Outlook, and events you add there appear in the app. Moving or deleting an event on one side does the same on the other.

## Before you start
- You need permission to connect your own calendars (calendar sync for yourself). Organization accounts, such as a shared team calendar, need permission to manage organization calendar sync.
- An administrator must have set up calendar sync on the server. If it is not set up, the page says so.

## Connect an account
1. Go to [Connected calendars](/calendar/connections).
2. Under **My calendars**, click **Connect calendar** and choose **Google Calendar** or **Microsoft 365 / Outlook**.
3. Sign in and allow access. You come back to the app, which finds your calendars and starts the first sync. The card shows **Syncing…** until it finishes; with many events this can take a minute or two.

You can connect more than one account. The list shows each account with its status, how many of its calendars sync and when it last synced. Click an account to open its settings, where everything below is set. Sync is on by default; turn off the **Sync** switch there to pause it.

## Choose which calendars sync
- Each calendar of the account has its own switch. Calendars you own are on by default; calendars you can only read are off.
- If your Google account has the same public calendar in several languages (for example **Holidays in Greece** and **Διακοπές στην Ελλάδα**), only one is listed, in your language. The events are the same.
- Pick a direction for each calendar: **Two-way**, **Show in the app only** or **Send from the app only**.
- Your primary calendar syncs with your personal calendar in the app. Other calendars get their own calendar in the app.

## Your default calendar
The calendar with the filled **star** is your default calendar. Besides its own events, it receives:
- events you organize or attend on other app calendars,
- your message reminders, CRM calls and CRM follow-ups.

Click the star on another calendar to make it the default. Under **Also send to my default calendar**, turn off anything you do not want sent.

When you delete or cancel a reminder, follow-up or call in the app, its copy is removed from your default calendar too. To keep the copy there, turn off **Remove deleted reminders from my calendar** in the same section. A kept copy is no longer synced: changing or deleting it in Google or Microsoft does not affect the app. Completed items are always removed.

To put a single event on a different calendar, pick that calendar when you create or edit the event.

## Event reminders
With **Event reminders** on, reminders on your events travel both ways. Turn it off to keep reminders separate.

## Create Google Meet or Teams links
When an account is connected, the **New event** form shows **Create a Google Meet link** (or **Create a Teams meeting**) under **Meeting link**. Turn it on and save: the link is created from the event and shown on it.

## Good to know
- Changes sync within a few minutes. Click **Sync now** to sync at once.
- If an event changed on both sides before a sync, the newer change is kept. The page shows how many such changes the last run had.
- If a reminder, call or follow-up is moved in Google Calendar or Outlook, it moves in the app too. If you delete it there, it stays in the app.
- If the account stops working, it shows **Needs attention**. Open it and click **Reconnect**.
- **Disconnect** removes the copies the app sent to that account and the events that came from it. Your app events stay.
- Only you see your personal connections. Organization connections are visible to people who can manage organization calendar sync.
