---
title: Set up retention policies
summary: Decide how long documents are kept and whether they are archived, trashed or deleted afterwards.
order: 95
keywords: [retention, data retention, keep for years, auto delete, archive old files, compliance, gdpr]
permissions: [documents.retention.manage]
mcp_tools: [documents_retention_policies_list, documents_retention_policies_create, documents_retention_policies_update, documents_retention_policies_archive, documents_retention_policies_restore]
related: [place-a-legal-hold, restore-or-delete-files]
---

A retention policy keeps documents of a category or scope for a set time, then archives them, moves them to the trash or deletes them. Without a policy, documents are kept until someone deletes them.

## Before you start
- You need permission to manage retention. This is a sensitive permission, usually only for admins.

## Create a policy
1. Go to [Retention](/files/retention) and click **New policy**.
2. Enter a **Name** (for example "Invoices — 7 years") and an optional **Description**.
3. Choose the **Category** and **Scope** it applies to, or keep **Any category** and **Any scope**. Scopes are **Organization**, **Branch**, **Team**, **Project**, **Customer**, **Employee (HR)** and **Attached to a record**.
4. Turn on **Keep forever** if documents must never be removed by the policy. Otherwise:
   - Enter **Keep for (days)**. The form shows it in years or months as you type.
   - Choose **Counted from**: **After the document was created**, **After the last change**, **After it was archived** or **After its record was closed**.
   - Choose what happens **Then**: **Archive**, **Move to trash** or **Delete permanently (two-person approval)**.
5. Leave **Active** on and click **Create policy**.

## Change or stop a policy
- Click a policy (or **Edit** in its **…** menu). Changes save automatically; click **Done** to close.
- Turn **Active** off to pause it. **Archive** stops it and hides it from the list; documents it already archived or trashed stay where they are.
  To bring an archived policy back, pick **Archived** in the filter on [Retention policies](/files/retention) and click **Restore**. It comes back paused: turn **Active** on to apply it again.

## Good to know
- A policy applies to new and existing documents that match. Policies are applied once a day (early morning, server
  time): documents whose period has ended are archived, moved to the trash, or handled as described below.
- When several policies match a document, the most specific one counts: category and scope, then category, then scope,
  then any. If two are equally specific, the one that keeps documents longer wins. A document's own policy (shown under
  **Details**) always comes first.
- **After the last change** counts from the newest file version, not from when someone last opened the file.
- **After its record was closed** only takes effect once the module that owns the record sets the end date.
- Documents on legal hold (their own or a folder's) are never archived or deleted by a policy. While an
  organization-wide legal hold is on, policies only archive.
- **Delete permanently** moves the document to the trash and creates a permanent deletion request. A person who can
  approve deletions approves it under [Trash](/files/trash); until then the file can still be restored.
- Policies marked **Required by** another module are set by that module and cannot be edited here.
- A file's page shows its retention policy under **Details**.
