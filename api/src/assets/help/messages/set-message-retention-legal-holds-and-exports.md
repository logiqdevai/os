---
title: Set message retention, legal holds and exports
summary: Decide how long team messages are kept, protect messages with a legal hold and export conversations.
order: 100
keywords: [retention, delete old messages, legal hold, ediscovery, export messages, compliance, archive inactive channels]
permissions: [messaging.retention.manage, messaging.data.export, messaging.audit.read]
mcp_tools: [messaging_retention_manage, messaging_legal_holds_create, messaging_data_export, messaging_retention_policies_create, messaging_retention_policies_update, messaging_retention_policies_delete, messaging_retention_policies_preview, messaging_retention_policies_run, messaging_legal_holds_release, messaging_exports_list, messaging_exports_download_url]
related: [report-and-moderate-messages, manage-a-channel]
---

By default, messages are kept forever. Retention policies delete old messages or archive inactive channels on a schedule. Legal holds stop retention from deleting specific messages. Exports give you a copy of conversations.

## Before you start
- Retention policies and legal holds need permission to manage retention. Exports need permission to export messaging data.

## Add a retention policy
1. Go to [Retention & export](/messages/admin/retention) and stay on the **Policies** tab.
2. Click **New policy**.
3. Enter a **Name**, for example "Delete DMs after 1 year".
4. Choose what it **Applies to**: **Whole organization**, **Kind of conversation**, **Branch**, **Team** or **Specific channels**.
5. Choose **What happens**: **Keep forever**, **Archive inactive channels** or **Delete messages**, and **After (days)**.
6. Optionally turn on **Also remove file links** and **Also remove reactions**.
7. Click **Create policy**.

Use **Preview (dry run)** on a policy to see what it would do if it ran now.

## Place a legal hold
1. Open the **Legal holds** tab and click **New hold**.
2. Enter a **Name** and **Reason**.
3. Pick the **Channels** and/or **People** (all their messages), and optionally a **From** and **To** date.
4. Click **Put on hold**. Click **Release** when it is no longer needed.

## Export messages
1. Open the **Exports** tab and click **New export**.
2. Pick the **Format**, the **Channels** (empty = all) and the **From** and **To** dates.
3. Choose whether to **Include thread replies** and **Include reactions**.
4. Click **Request export**. When it is completed, click **Download**.

## Good to know
- Policies run every night at 02:00. Deleted message content can't be recovered.
- The most specific policy wins: channel, then kind of conversation, then the organization.
- Messages on legal hold are never removed by retention.
- Exports can include private conversations. The request and every download are logged. Export files stay available for 7 days.
