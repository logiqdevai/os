---
title: Place a legal hold on a file
summary: Freeze a file so nobody can delete it and retention cannot touch it, for disputes or audits.
order: 96
keywords: [legal hold, litigation hold, freeze, preserve, dispute, audit, lock file]
permissions: [documents.legal_hold.manage]
mcp_tools: [documents_documents_legal_hold_set, documents_documents_legal_hold_release, documents_folders_legal_hold_set, documents_folders_legal_hold_release, documents_legal_holds_list]
related: [set-up-retention-policies, restore-or-delete-files]
---

A legal hold protects a file during a dispute, audit or investigation. While the hold is active, the file cannot be moved to the trash or deleted, and retention policies skip it.

## Before you start
- You need permission to manage legal holds. This is a sensitive permission, separate from managing retention.

## Place a hold
1. Go to [Files](/files) and open the file.
2. Under **Details**, click **Legal hold**.
3. Enter a **Reason**, for example "Dispute with client, case #2026-14".
4. Click **Place hold**.

The file now shows a **Legal hold** badge, and the list shows **Hold** next to its name. **Move to trash** is disabled.

## Release a hold
1. Open the file.
2. Under **Details**, click **Release hold**.

## Good to know
- A folder that contains files under a legal hold cannot be deleted.
- Permanent deletion requests are blocked while a hold is active.
