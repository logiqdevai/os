---
title: Restore deleted items from the trash
summary: Deleted items go to their app's trash, where you can restore them until the trash period ends. After that they are deleted permanently.
order: 60
keywords: [trash, bin, recycle bin, undelete, deleted by mistake, restore, recover, permanently delete, empty trash, purge]
permissions: [crm.contacts.delete, crm.trash.manage, organizations.retention.manage]
mcp_tools: [crm_trash_list, crm_trash_restore, crm_trash_purge, crm_trash_empty, crm_trash_retention_update, organizations_trash_retention_get, organizations_trash_retention_update]
related: [set-data-retention, companies-and-contacts]
---

When you delete something (a contact, deal, project, task, invoice draft, ticket and so on), it is not gone yet. The same goes for things inside a record, such as a project's milestones and RAID items, CRM activities and notes, contract obligations, budgets, forms, polls, and an employee's documents, goals and certifications. It moves to the **Trash** of its app, and you can bring it back until the trash period ends. By default that is **30 days**. After that, a daily clean-up deletes it permanently.

Archiving is different: archived items stay forever and are never cleaned up. You find them with the **Archived** filter in each list.

## Before you start
- To see an app's trash and restore items, you need permission to delete that kind of item. For example, if you can delete contacts, you see trashed contacts in the CRM trash.
- To delete items permanently, empty the trash, or change how long an app keeps trashed items, you need permission to manage that app's trash.

## Restore an item
1. Open the app and click **Trash** in the sidebar, for example [CRM trash](/crm/trash).
2. Find the item. Use the tabs to show one kind of item, or search by name.
3. Click **Restore**. The item comes back with its notes, tags, custom fields and links.

You can also click **Restore** next to "moved … to the trash" in the activity feed.

## Delete an item permanently
1. In the app's **Trash**, click **Delete forever** next to the item and confirm.
2. To delete everything at once, click **Empty trash**, type `empty` and confirm.

This cannot be undone. Notes, tags, custom field values and links to the item are deleted with it.

## Change how long items stay in the trash
- **For the whole organization:** go to [Data retention](/admin/retention) and choose a period under **Trash**: 7 days to 1 year, or **Until emptied by hand**.
- **For one app:** open the app's settings (for example [CRM settings](/crm/settings), **Trash** tab), or click **Settings** on the app's Trash page. Choose **Organization default** or the app's own period.

## Good to know
- Each item shows when it will be deleted for good, under **Deleted forever**.
- While a legal hold is on (see [Set data retention and legal hold](/guide/admin/set-data-retention)), nothing is deleted permanently. You can still restore items.
- An item that another record still needs (for example a company that invoices point to) is skipped by the clean-up and stays in the trash.
- An item that belongs to another record (for example a project's risk) can only be restored after that record is back from the trash.
- Links such as task dependencies, watchers, tags and members, comments and settings are removed at once and do not go to the trash.
- Files have their own trash in the Files app. Deleting a file permanently by hand needs a second person to approve it.
- Every move to the trash, restore and permanent delete is recorded in the [Audit log](/admin/audit).
