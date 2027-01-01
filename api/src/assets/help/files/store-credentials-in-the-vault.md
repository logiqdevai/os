---
title: Store passwords and API keys in the vault
summary: Keep client and internal credentials encrypted, reveal them when needed and control who has access.
order: 80
keywords: [password manager, credentials, api key, ssh key, secret, login, vault, secure note]
permissions: [documents.vault.read, documents.vault.manage, documents.vault.reveal]
mcp_tools: [documents_vault_list, documents_vault_get, documents_vault_create, documents_vault_reveal, documents_vault_update, documents_vault_delete, documents_vault_access_log_list, documents_vault_portal_users_list, documents_vault_grants_create, documents_vault_grants_revoke]
related: [share-a-file]
---

The vault stores hosting logins, API keys, SSH keys and secure notes, encrypted at rest. Secrets never show in lists, and every reveal and copy is logged with your name and the time. Use it instead of sending passwords in chats or emails.

## Before you start
- You need permission to read the vault to see [Credentials](/files/vault). To add, delete or give access to credentials you need permission to manage the vault.

## Add a credential
1. Go to [Credentials](/files/vault) and click **New credential**.
2. Enter a **Name**, for example "Acme — production hosting".
3. Choose a **Type**: **Password**, **API key**, **SSH key** or **Secure note**.
4. Fill in **Username**, **Secret**, **URL** and **Notes** as needed.
5. Optionally set **Expires**. You get a warning 30 days before.
6. Click **Save credential**. The secret is encrypted before it is stored.

## Reveal a secret
1. Find the credential. Use **Search credentials…** or the type filter.
2. Click **Reveal** and confirm with **Reveal**.
3. The secret shows for a short time with a countdown. Use the copy button to copy it, then click **Hide now**.

Copies are logged too. Clear your clipboard after use.

## Give someone access
1. In the credential's **…** menu, choose **Access**.
2. Under **Give access**, choose **Member** or **Team** (or **Customer portal user** for a customer's own credentials) and pick who.
3. Set **Can reveal the secret** and **Can manage**, and optionally **Access ends**.
4. Click **Grant access**. Remove a grant with the trash icon next to it.

## Good to know
- People with vault read permission in the credential's scope already see it. Grants add access for individual people or teams.
- **Can manage** lets the person edit, rotate and delete the credential, see its access log and manage its access, even
  without the vault manage permission. Only someone who can reveal the secret can give **Can reveal the secret**.
- Portal users only ever get read and reveal access to their own company's credentials.
- The **Expires** column flags credentials that are **Expired** or expiring soon.
- **Delete** destroys the encrypted secret. The access log is kept.
- AI assistants need the separate permission to reveal vault secrets, and every reveal needs human confirmation.
