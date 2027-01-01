---
title: Log time manually
summary: Add time after the fact, either with the Log time form or by typing hours into your weekly timesheet.
order: 20
keywords: [log time, add hours, time entry, manual entry, timesheet, billable hours, record hours, edit time entry, delete time entry, restore time entry, trash]
permissions: [time.entries.create_own, time.entries.update_own, time.entries.delete_own, time.entries.update_team, time.trash.manage]
mcp_tools: [time_entries_create, time_entries_update, time_entries_delete, time_timesheets_week, time_trash_list, time_trash_restore, time_entries_week_save, time_projects_lookup, time_tasks_lookup, time_tickets_lookup, time_activity_types_list]
related: [start-a-timer, submit-your-timesheet, accept-time-suggestions, restore-from-the-trash]
---

## Before you start
- You need permission to log and edit your own time.

## Log one entry
1. Go to [My timesheet](/time) and click **Log time** (or use **Add entry** in the app bar).
2. Pick the **Date**.
3. Enter a **Duration** such as `1:30`, `1.5` or `90m`, or fill in **Start** and **End** and the duration is calculated.
4. Pick the **Project**, **Task** and **Activity**, and add a **Description**.
5. Turn **Billable** on or off.
6. Click **Log time**.

## Type hours into the week
1. On [My timesheet](/time), click **Add row** below the grid.
2. Pick the **Project**, **Task**, **Activity** and **Billable** setting and click **Add row**.
3. Type hours into the day cells, for example `2:00`. They save automatically ("Saving…", then "Saved").

Use the arrows and **This week** to move between weeks. The header shows your total against the expected hours.

## Edit or delete an entry
- Click an entry in the week (or in [Entries](/time/entries)) to open it. Changes save automatically; click **Done**.
- In [Entries](/time/entries), use the actions button on a row and choose **Move to trash**. Only draft or returned
  entries can be deleted. Clearing a day cell in the week grid deletes that entry too.

## Restore a deleted entry
Deleted entries go to the Time trash, not straight away. Your timesheet totals drop at once.

1. Go to [Trash](/time/trash) in the Time sidebar.
2. Find the entry (it shows the hours, the date, the person and the project) and click **Restore**.

The entry goes back onto its timesheet and the totals are recalculated. If that timesheet has been submitted or
approved in the meantime, ask an approver to return or unlock it first.

- You see your own deleted entries (permission to delete your own time). Team leads who may edit their team's time
  also see the entries of the people they manage.
- Entries stay in the trash for the trash period (30 days by default), then they are deleted permanently. People who
  manage the Time trash can delete entries forever, empty the trash, and change the period in
  [Time settings](/time/settings). See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).

## Good to know
- Your organization may require a project, task, activity or description. The form tells you what is missing.
- If you change the billable setting from the default, you may be asked why.
- Submitted, approved and invoiced entries are locked (lock icon). Ask an approver to return the timesheet or unlock it.
