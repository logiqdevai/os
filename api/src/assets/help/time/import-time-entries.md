---
title: Import time entries from a CSV file
summary: Bring in time from another tool by uploading a CSV export, mapping its columns and checking it first.
order: 100
keywords: [import time, csv, migrate timesheets, toggl, harvest, clockify, upload hours]
permissions: [time.imports.manage, time.entries.create_own, time.entries.create_team]
mcp_tools: [time_imports_list, time_imports_fields, time_imports_get, time_imports_upload, time_imports_map, time_imports_run]
related: [log-time-manually]
---

## Before you start
- You need permission to import time and to log your own time. To import rows for other people you also need permission
  to log time for your team.

## Steps
1. Go to [Import](/time/import).
2. Under **1 · Upload a CSV file**, click **Choose file** and pick the file.
3. Under **2 · Map columns**, pick the field for each column of the file, then click **Check file**.
4. Under **3 · Preview**, check **Valid rows** and **Rows with errors**.
5. Click **Import** with the number of valid rows. The import runs in the background.

When it is done you see **Imported**, **Already imported** and **Failed** counts. Click **New import** for another file.

## Good to know
- Rows that were already imported are skipped, so running the same file twice does not double your time.
