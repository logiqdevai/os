---
title: Manage an integration
summary: Test a connection, make it the default, replace its key, limit it to a branch, set a monthly spend limit, check usage, disable or disconnect it.
order: 50
keywords: [integration, connection, test connection, rotate key, replace key, default provider, disconnect, disable, usage, verification failed, error, spend limit, budget, cap, ai cost, usage limit, spend alert, 80%, limit reached email]
permissions: [organizations.integrations.read, organizations.integrations.manage]
mcp_tools: [organizations_integrations_list, organizations_integrations_get, organizations_integrations_providers_list, organizations_integrations_update, organizations_integrations_usage_limits_set, organizations_integrations_verify, organizations_integrations_default_set, organizations_integrations_enable, organizations_integrations_disable, organizations_integrations_disconnect]
related: [connect-an-ai-provider, track-ai-usage-and-spend, connect-email, connect-sms, connect-payment-providers, set-notification-preferences]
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

## Set a monthly spend limit (AI providers)
OpenAI and Anthropic connections have a **Usage limits** section. It shows what the connection has spent so far this month against its limit.
1. Under **Usage limits**, enter an amount in **Monthly spend limit (USD)**, for example `50`. Leave it empty for no limit.
2. Click **Save limits**.

When this month's spend reaches the limit, AI features and the AI assistant that use this connection pause and tell people the limit is reached. They resume on the 1st of next month (UTC), or right away when you raise or remove the limit. The bar turns orange from 80% of the limit.

### Spend alerts
Everyone who can manage integrations gets a notification in their inbox, and by email when an [email provider is connected](/admin/integrations):
- **AI spend at 80% of the limit** when this month's spend reaches 80% of the limit.
- **AI spend limit reached** when it reaches 100% and AI features pause.

Each alert is sent once per connection per month. Changing the limit starts the alerts again, so you are told when the new limit is close. Click the notification to open the integration. To turn the email off, change **AI spend limit alert** in your [notification preferences](/notifications/preferences).

Spend is estimated from the tokens used and the provider's current list prices, which are updated automatically several times a day (including cached-prompt and long-prompt rates). Your provider's bill may still differ slightly, for example because of discounts or taxes. Other providers (email, SMS, payments) have no usage limits.

## Check usage
**Usage (30 days)** shows requests, failures and units (tokens for AI) per day, and the estimated cost for AI providers. **Status** shows when it was last verified and last used.

## Disable or disconnect
- **Disable** pauses the connection. Click **Enable** to resume.
- **Disconnect** destroys the stored key. Features that use it stop working until another connection is set up. Connect the provider again with the same name to reuse the entry.

## Good to know
- A connection marked **Provided by Logiqdev** uses platform credentials instead of your own.
- Statuses: **Connected**, **Not verified**, **Error**, **Disabled**, **Disconnected**.
- Every change is recorded in the [Audit log](/admin/audit), and so is every spend alert that was sent.
