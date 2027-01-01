---
title: Import companies, contacts, leads or deals from a CSV file
summary: Upload a CSV, map its columns to CRM fields, preview the result and import. Created records can be rolled back.
order: 90
keywords: [import, csv, spreadsheet, excel, migrate, upload contacts, hubspot, bulk add]
permissions: [crm.records.import]
mcp_tools: [crm_records_import_start, crm_records_import_map, crm_records_import_preview, crm_records_import_get, crm_records_import_list, crm_records_import_rollback, crm_records_import_fields, crm_records_import_mappings_list, crm_records_import_mappings_delete, crm_records_import_errors_read]
related: [merge-crm-duplicates, crm-custom-fields, companies-and-contacts]
---

Bring CRM records in from another tool or a spreadsheet. Nothing is written until you confirm the preview.

## Before you start
- You need permission to import CRM records.
- Save your data as a .csv file. Import companies before contacts and deals so they can be linked by company name.

## Steps
1. Go to [Import](/crm/imports).
2. Under **1 · Upload**, choose what to **Import as** (companies, contacts, leads or deals).
3. Drop the CSV file or click to choose it, then click **Upload and map columns**.
4. Under **2 · Map columns**, pick the **CRM field** for each **CSV column**, or **— Don't import —**. You can apply a saved mapping.
5. Under **3 · Duplicates**, choose what happens **When a row matches an existing record**: skip it, update the existing record, or always create a new one. Pick what to **Match on**.
6. Optional: save the mapping under a name for next time.
7. Click **Check rows**. The preview shows what **Will be created**, **Will be updated**, **Skipped (duplicates)** and **Errors**. Nothing is written yet.
8. Click **Import N rows** (the button shows the number of rows). When it is done, download the **Error file** to fix rows that failed.

## Good to know
- Custom fields can be mapped too. See [Add custom fields](/guide/crm/crm-custom-fields).
- **Roll back** removes the records the import created. Updated records cannot be rolled back.
- Every import and its result stays under **History** on the import page.
