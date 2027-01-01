---
title: Configure time tracking rules
summary: Set approval, billable defaults, entry rules, rounding and activity types for the organization or per project.
order: 90
keywords: [time settings, approval rules, rounding, activity types, required project, expected hours, utilization target]
permissions: [time.settings.manage]
mcp_tools: [time_settings_get, time_settings_update, time_activity_types_list, time_activity_types_create, time_activity_types_update, time_activity_types_archive, time_activity_types_restore, time_project_settings_list, time_project_settings_get, time_project_settings_update]
related: [approve-timesheets, log-time-manually]
---

## Organization rules
Go to [Settings](/time/settings). You need permission to manage time settings. Changes save automatically and apply to
new and edited entries only, never to history.

- **Approval**: **Timesheets need approval**, **Who approves**, **Lock entries when approved** and
  **Allow approving your own timesheet**.
- **Billable**: **New entries are billable by default**, **Ask why when changing the default**, **Expected hours / week**,
  **Utilization target %** and **Utilization counts billable time only**.
- **Entry rules**: **Project is required**, **Description is required**, **Activity is required**, **Max hours per day**,
  **Min entry (minutes)**, **Allow logging time in the future** and **Allow overlapping start/end times**.
- **Rounding**: the **Mode** and **Increment (minutes)**.
- **Suggestions**: **Suggest time from calendar events** lets meetings people organise or accept feed their
  [suggestions](/guide/time/accept-time-suggestions). **Generate suggestions every morning** makes new suggestions for
  everyone who logs time at 06:00 and notifies them.
- **Reminders**: **Remind people who logged no time that day** sends a notification on the chosen **Reminder days**
  (Monday to Friday by default) at the **Reminder time** (17:00 by default) to everyone who can log time, logged nothing
  that day and is not on approved leave. **Remind people to submit their timesheet** reminds the owner of a timesheet
  that is still open or rejected the chosen number of **Days after the week ends**. Reminders use the organization's
  timezone.
- **Activity types**: click **Add** to create one (for example Development, Design, Meeting) and choose whether it is
  **Billable by default**. Use the archive icon to archive a type; archived types stay in the list, crossed out, with a
  restore icon to bring them back.

## Per-project rules
1. Go to [Project settings](/time/projects) and click **Edit** on a project.
2. Set **Time tracking enabled**, **Only project members can log time**, **A task is required**,
   **Default billability**, **Non-billable category**, **Default activity**, **Timesheet approver** and
   **Alert at % of the hour budget**. Changes save automatically.

Projects without their own settings use the organization rules.
