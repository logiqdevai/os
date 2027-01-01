---
title: Restore or permanently delete files
summary: Move files to the trash, restore them, and request permanent deletion with a second person's approval.
order: 90
keywords: [trash, recycle bin, undelete, recover file, delete forever, permanent delete, storage used, trash period, keep deleted files]
permissions: [documents.documents.delete, documents.documents.restore, documents.deletions.approve, documents.storage.manage, documents.trash.manage]
mcp_tools: [documents_documents_delete, documents_documents_restore, documents_storage_usage, documents_trash_list, documents_trash_restore, documents_trash_retention_update, documents_deletion_requests_list, documents_deletion_requests_create, documents_deletion_requests_approve, documents_deletion_requests_reject, documents_deletion_requests_cancel]
related: [place-a-legal-hold, set-up-retention-policies, organize-files-in-folders]
---

Deleting a file moves it to the trash, where you can restore it for the Files trash period (30 days unless your organization changed it). After that, the daily clean-up deletes the file and its stored versions permanently. Removing a file for good before then always takes two people: one requests it, another approves.

## Before you start
- You need permission to delete documents to move them to the trash or request permanent deletion, and permission to restore documents to bring them back.
- Approving a permanent deletion needs the separate permission to approve deletions.

## Move a file to the trash
1. In [Files](/files), open the row's **…** menu and choose **Move to trash**. Or open the file and click **Move to trash** under **Details**.
2. Confirm with **Move to trash**.

Shares of the file stop working while it is in the trash. Files under a legal hold cannot be moved to the trash.

## Restore a file
1. Go to [Trash](/files/trash). The text under the title says how long deleted files stay. Use **Search the trash…** to find the file. The **Was in** column shows its old folder, and **Deleted forever** the date it will be deleted permanently.
2. Click **Restore**. The file goes back to its folder.

## Delete a file permanently
1. In [Trash](/files/trash), click **Delete forever** on the file.
2. Confirm with **Request deletion**. The row now shows **Deletion requested**.
3. Everyone else with permission to approve deletions gets a notification. One of them opens [Trash](/files/trash) and
   clicks **Approve deletion**, or **Reject**.

Once approved, the deletion cannot be undone.

## Change how long Files keeps trashed files
1. In [Trash](/files/trash), click **Settings** (needs permission to manage the Files trash).
2. Pick a period under **Keep trashed items for**, or **Organization default**. It is saved at once.

## Good to know
- Files stay in the trash for the Files trash period, then they are deleted permanently. Retention policies can also move files to the trash; see [Set up retention policies](/guide/files/set-up-retention-policies).
- A file another record still uses (for example a signed contract or an invoice PDF) is not deleted by the clean-up; it stays in the trash until that record no longer needs it.
- Legal holds block permanent deletion, by hand and by the clean-up. See [Place a legal hold on a file](/guide/files/place-a-legal-hold).
- If you can manage storage, the trash page also shows **Storage used**, the number of **Files** and versions, what is **In trash** and the **Largest type**.
