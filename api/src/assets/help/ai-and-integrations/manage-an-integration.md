---
title: Manage an integration
summary: Test a connection, make it the default, replace its key, limit it to a branch, check usage, disable or disconnect it.
order: 50
keywords: [integration, connection, test connection, rotate key, replace key, default provider, disconnect, disable, usage, verification failed, error]
permissions: [organizations.integrations.read, organizations.integrations.manage]
related: [connect-an-ai-provider, connect-email, connect-sms, connect-payment-providers]
---

Each connected provider has its own page with its status, settings and usage. Open it from [Integrations](/admin/integrations) by clicking the connection under **Connected**.

## Before you start
You need permission to view integrations. Every change needs permission to manage integrations.

## Test a connection
Click **Test**. You see **Credentials work** when the provider accepts the key. If not, the status changes to **Error** and the reason is shown.

## Make it the default
Each category (AI, Email, SMS, Payments) has one default connection, which every module uses. Click **Make default** on the one you want.

## Replace a key
1. Under **Credentials**, enter the new value in the secret field. Only a short hint of the stored key is ever shown.
2. Click **Replace & verify**.

## Limit it to a branch
Under **Settings**, set **Used by** to a branch. Leave **Whole organization** to use it everywhere.

## Check usage
**Usage (30 days)** shows requests, failures and units per day. **Status** shows when it was last verified and last used.

## Disable or disconnect
- **Disable** pauses the connection. Click **Enable** to resume.
- **Disconnect** destroys the stored key. Features that use it stop working until another connection is set up. Connect the provider again with the same name to reuse the entry.

## Good to know
- A connection marked **Provided by Logiqdev** uses platform credentials instead of your own.
- Statuses: **Connected**, **Not verified**, **Error**, **Disabled**, **Disconnected**.
- Every change is recorded in the [Audit log](/admin/audit).
