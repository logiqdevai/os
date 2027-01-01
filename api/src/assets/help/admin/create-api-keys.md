---
title: Create and manage API keys
summary: Create a key for scripts and integrations that call the REST API, limit it with scopes and IP addresses, and rotate or revoke it.
order: 96
keywords: [api key, token, rest api, api reference, api docs, developer docs, openapi, swagger, llms.txt, curl, developer, integration key, zapier, script, rotate key, revoke key, bearer token]
permissions: [organizations.api_keys.manage]
mcp_tools: [organizations_api_keys_list, organizations_api_keys_revoke, organizations_api_keys_get]
related: [create-a-service-account, review-agent-and-api-activity, connect-claude-or-chatgpt]
---

API keys let your own scripts and tools (such as Zapier) call the Logiqdev OS REST API. Send the key as a Bearer token or in the `X-Api-Key` header.

> AI agents such as Claude or ChatGPT do not use API keys. They connect to MCP by signing in. See [Connect Claude, ChatGPT or another AI agent](/guide/ai-and-integrations/connect-claude-or-chatgpt).

## Before you start
You need permission to manage API keys. A key never has more access than its owner.

## Create a key
1. Go to [API keys](/admin/api-keys) and click **New key**.
2. Enter a **Name**, for example `Zapier sync`.
3. Under **Acts as**, choose **Me** or a service account. For integrations, a service account is better, so the key keeps working when people leave. See [Create a service account](/guide/admin/create-a-service-account).
4. Choose when it **Expires after** (30 days to 1 year, or **Never**).
5. Optionally narrow it with **Scopes** (**Add scope**). No scopes means everything the owner can do.
6. Optionally list **Allowed IP addresses**, for example `203.0.113.10, 10.0.0.0/24`.
7. Click **Create key**.
8. Copy the key and store it somewhere safe. It is shown only once. Click **I saved it**.

## Rotate or revoke a key
In [API keys](/admin/api-keys), open the key's actions:
- **Rotate** issues a new secret. The current one stops working immediately, so update every place that uses it.
- **Revoke** stops the key for good. This cannot be undone.

## Find the API reference
The [API reference](/api-reference) lists every endpoint with its parameters, request body, response fields and ready-to-copy examples in cURL, JavaScript, Python and PHP. It is public, so you can share its links with developers who have no account. On the **API keys** page, click **API reference** at the top to open it in a new tab.

Each endpoint page shows the permission it needs, so you know which role or key scopes a script requires before you create the key.

- Press **Ctrl K** (or click **Search endpoints**) to jump to an endpoint by name or path.
- On the introduction page, click the **openapi.json** card to download the OpenAPI document and import it into Postman, Insomnia or a client generator.
- For AI coding tools, add `/llms.txt` to the address of any reference page to get it as Markdown. `/api-reference/llms.txt` lists every endpoint and `/api-reference/llms-full.txt` has all of them in one file.

## Good to know
- Every request made with a key appears in [Agent & API activity](/admin/api-activity).
- If a key leaks, revoke it at once.
