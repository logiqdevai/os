---
title: Send and receive webhooks
summary: Send platform events to other systems with signed outbound webhooks, and give other systems a signed URL that starts a workflow.
order: 100
keywords: [webhook, outbound webhook, inbound webhook, http callback, zapier, make, integration, signature, hmac, secret, deliveries]
permissions: [automation.webhooks.read, automation.webhooks.manage]
mcp_tools: [automation_webhooks_list, automation_webhooks_create, automation_webhooks_update, automation_webhooks_test, automation_webhooks_rotate_secret, automation_webhooks_set_enabled, automation_webhooks_delete, automation_webhook_deliveries_list, automation_webhook_deliveries_retry, automation_inbound_webhooks_list, automation_inbound_webhooks_update, automation_webhook_deliveries_get, automation_inbound_webhooks_get, automation_inbound_webhooks_create, automation_inbound_webhooks_rotate_secret, automation_inbound_webhooks_revoke]
related: [choose-a-trigger-and-conditions, create-a-workflow, review-workflow-runs-and-fix-errors]
---

Webhooks connect Logiqdev OS with other systems. **Outbound** webhooks send events, such as `crm.deal.won`, to a URL of your choice. **Inbound** webhooks give another system (a form, Zapier, a CI pipeline) a URL that starts a workflow.

## Before you start
- You need permission to manage webhooks. Viewing them needs permission to read webhooks.

## Send events to another system
1. Go to [Webhooks](/automation/webhooks). The **Outbound** tab opens first.
2. Click **New endpoint**.
3. Enter a **Name** and the **URL** (HTTPS).
4. Under **Events**, list the events, separated by commas, for example `crm.deal.won, tasks.*`. Use `module.*` for a whole module, or `*` for everything.
5. Click **Create endpoint**.
6. Copy the secret shown. Use it to verify the `X-Logiqdev-Signature` header (an HMAC-SHA256 of "timestamp.body").
7. Click **Send test** to check the endpoint.

Each delivery is a JSON POST signed with the endpoint secret, retried with backoff when it fails.

## Start a workflow from another system
1. On [Webhooks](/automation/webhooks), open the **Inbound** tab and click **New inbound endpoint**.
2. Enter a **Name**, **Description** and an optional **Slug**. The URL can't change later.
3. Choose the **Authentication**: **HMAC-SHA256 signature**, **Bearer token**, **Basic auth** or **None (not recommended)**.
4. Pick the **Workflow to start**, or keep **Any workflow using this trigger**.
5. Optionally set **Requests per minute** and **Allowed IP addresses**.
6. Click **Create** and give the URL and secret to the other system.

Then build a workflow with the **Inbound webhook** trigger. See [Choose a trigger and conditions](/guide/automation/choose-a-trigger-and-conditions).

## Check deliveries
Open the **Deliveries** tab to see each delivery with its event, status, response and attempts. Open one for the payload, request headers and response body.

## Good to know
- **Rotate secret** on an outbound endpoint keeps the previous secret working for 24 hours. On an inbound endpoint the old secret stops working at once.
- **Pause** stops deliveries to an endpoint; **Resume** starts them again. **Delete** stops them for good, and workflows that call the endpoint will fail.
- **Revoke** an inbound endpoint to stop it accepting requests permanently.
- [Event log](/automation/events) shows which webhooks each event reached.
