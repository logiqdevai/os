---
title: Set data retention and legal hold
summary: Choose how long audit events, sessions, invitations, webhook deliveries and trashed items are kept, and pause clean-up with a legal hold.
order: 90
keywords: [retention, gdpr, delete old data, keep data, legal hold, anonymize, archive, data policy, privacy, trash period, recycle bin]
permissions: [organizations.retention.manage]
mcp_tools: [organizations_retention_list, organizations_retention_update, organizations_trash_retention_get, organizations_trash_retention_update, organizations_retention_legal_hold_set, organizations_retention_run]
related: [review-the-audit-log, edit-organization-profile, restore-from-the-trash]
---

[Data retention](/admin/retention) controls how long platform data is kept before it is removed or anonymized. The clean-up runs every day at 03:00.

## Before you start
You need permission to manage data retention.

## Set a retention rule
1. Go to [Data retention](/admin/retention).
2. Under **Platform data**, for each kind of data choose how long to keep it (from 7 days to 7 years, or **Keep forever**), and what happens after:
   - **Audit events** - never deleted. **Anonymize** removes the IP address and browser after the period; **Archive (keep)** keeps them as they are.
   - **Sessions** - ended sessions are deleted after the period.
   - **Invitations** - accepted, cancelled and expired invitations are deleted after the period.
   - **Webhook deliveries** - finished deliveries are deleted after the period.
3. Changes save automatically. Click **Run now** to apply them without waiting for the nightly run.

## Set how long the trash keeps items
Deleted items go to their app's trash and can be restored until the trash period ends; then they are deleted permanently.

1. Under **Trash**, choose the default for every app: 7 days to 1 year, or **Until emptied by hand**. New organizations start with 30 days.
2. The list below shows what each app uses. An app can set its own period in its settings; see [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).

## Turn on a legal hold
A legal hold pauses every clean-up, for example during a dispute. That includes the trash: nothing is deleted permanently, not even by hand, until the hold is lifted.

1. Turn on the **Legal hold** switch.
2. Enter a **Reason**, for example `Dispute with a former client (case 2026-14)`.
3. Click **Turn on legal hold**.

To end it, turn the switch off and click **Lift hold**.

## Good to know
- Files and messages have their own retention rules, managed in the Files and Messages apps.
- Every change is recorded in the [Audit log](/admin/audit).
