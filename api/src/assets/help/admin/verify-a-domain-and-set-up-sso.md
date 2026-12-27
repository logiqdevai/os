---
title: Verify a domain and prepare single sign-on
summary: Prove you own your email domain with a DNS record, then store your SAML or OpenID Connect provider and group mappings.
order: 85
keywords: [domain, verify domain, dns, txt record, sso, single sign-on, saml, oidc, okta, entra, azure ad, google workspace, auto-provision]
permissions: [organizations.domains.manage, organizations.sso.manage]
mcp_tools: [organizations_domains_create, organizations_domains_verify, organizations_domains_list, organizations_domains_update, organizations_domains_delete, organizations_sso_list, organizations_sso_group_mappings_create, organizations_sso_group_mappings_delete]
related: [set-sign-in-and-security-rules, invite-members]
---

A verified domain lets you restrict invitations to your company's email addresses, lets people with that email find your organization, and is needed for single sign-on (SSO).

## Before you start
You need permission to manage domains, and permission to manage SSO for the identity provider. You also need access to your domain's DNS settings.

## Verify a domain
1. Go to [Domains](/admin/domains) and click **Add domain**.
2. Enter the **Domain**, for example `agency.com` (no `https://`, no path).
3. Optionally turn on **Allow discovery** so people with this email domain can find the organization and ask to join.
4. Click **Continue**. A **TXT** record is shown with its **Name** and **Value**.
5. Add that TXT record in your DNS provider.
6. Back in Logiqdev OS, click **Check DNS**. DNS changes can take a while; try again later if needed.

When it shows **Verified**, you can keep or remove the TXT record.

## Prepare single sign-on
1. Go to [Single sign-on](/admin/sso) and click **Add provider**.
2. Pick the **Protocol**: **SAML 2.0** or **OpenID Connect**. It cannot change later.
3. Enter the settings from your identity provider (Okta, Entra ID, Google Workspace…), such as the IdP certificate, sign-in URL, client ID and client secret. Secrets are encrypted and never shown again.
4. Give the **Service provider entity ID** shown on the page to your identity provider.
5. Optionally turn on **Auto-provision members** to create a membership on first SSO sign-in from a verified domain.
6. Under **Group mappings**, click **Add mapping** to map an identity-provider group to a role, team, branch and modules.

> SSO sign-in is not switched on yet. You can store and review your provider settings now; members keep signing in with their password until SSO sign-in is released and a test sign-in succeeds.

## Good to know
- A domain can belong to one organization only.
- Removing a domain stops SSO discovery and invitation rules from using it. Members keep their accounts.
