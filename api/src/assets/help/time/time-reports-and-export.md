---
title: Report on time and export it
summary: See hours by project, customer, person or activity, billable vs non-billable and utilization, and export to CSV.
order: 70
keywords: [time report, hours report, utilization, export timesheet, csv, billable ratio, scheduled report]
permissions: [time.reports.read, time.entries.export]
mcp_tools: [time_reports_read, time_reports_utilization, time_report_schedules_create, time_report_schedules_list, time_entries_export, time_exports_list, time_report_schedules_reports, time_report_schedules_update, time_report_schedules_delete, time_report_schedules_run, time_members_lookup]
related: [bill-tracked-time-to-a-client, approve-timesheets]
---

## Run a report
1. Go to [Reports](/time/reports). You need permission to read time reports.
2. Set the **From** and **To** dates.
3. Pick how to group: **By project**, **By customer**, **By person**, **By activity**, **By task**, **By ticket** or **By day**, and the scope.
4. Read **Logged**, **Billable**, **Non-billable** and, if you can see rates, **Billable value**. Charts show billable vs
   non-billable per day, hours per group, a breakdown and utilization against your target.
5. Click **Export CSV** to download. You need permission to export time.

## Get a report by e-mail
1. Go to [Scheduled reports](/time/schedules) and click **New schedule**.
2. Fill in **Name**, pick the **Report**, **Whose time** and an optional **Project**.
3. Pick the **Frequency** (**Daily**, **Weekly** or **Monthly**), the **Day**, **Time** and **Time zone**.
4. Pick **Team members** and add **Other e-mail addresses**.
5. Click **Create schedule**.

The schedule runs as you: it contains only time you can see when it is sent. Use the switch in the list to pause it.
