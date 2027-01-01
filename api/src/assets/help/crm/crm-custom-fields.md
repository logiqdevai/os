---
title: Add custom fields to CRM records
summary: Add your own fields, such as customer tier or region, to companies, contacts, leads and deals.
order: 110
keywords: [custom field, extra field, own field, attribute, property, field group]
permissions: [platform.custom_fields.manage]
mcp_tools: [platform_custom_fields_list, platform_custom_fields_create, platform_custom_fields_update, platform_custom_fields_archive, platform_custom_fields_restore, platform_custom_fields_get, platform_custom_fields_reorder, platform_custom_fields_delete, platform_custom_field_groups_list, platform_custom_field_groups_create, platform_custom_field_groups_update, platform_custom_field_groups_delete]
related: [crm-settings, import-crm-records, convert-a-lead]
---

Custom fields appear on the record forms and detail pages, and in CSV export and import.

## Before you start
- You need permission to manage custom fields.

## Steps
1. Go to [Custom fields](/crm/custom-fields) and click **New field**.
2. Enter the **Label**, for example "Customer tier". Check the **Key**: it is used by the API, imports and exports and cannot change later.
3. Pick the **Type**. For a list, enter the **Options**, one per line (use `value | Label` to set the stored value). For numbers you can set a **Minimum** and **Maximum**.
4. Optional: put it in a **Group**, add **Help text**, and turn on **Required** so new and edited records must have a value.
5. Under **Used on**, pick the record types. Pick several to share one field across record types.
6. Click **Create field**.

## Good to know
- Values of a shared field carry over when a lead is converted.
- Click **Groups** to create field groups. Groups become sections on forms and detail pages.
- The type is locked once records have values.
- **Archive** hides a field but keeps its values. Archived fields are listed under **Archived** below the list: click the restore icon next to one to bring it back with its values. **Delete** is only possible while no record has a value.
