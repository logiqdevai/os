---
title: Verify a domain and set up single sign-on
summary: Prove you own your email domain with a DNS record, connect your SAML or OpenID Connect identity provider, test it and turn on SSO sign-in.
order: 85
keywords: [domain, verify domain, dns, txt record, sso, single sign-on, saml, oidc, openid connect, okta, entra, azure ad, google workspace, auto-provision, jit, group mapping, acs url, redirect uri, metadata, single logout, slo, sign out, logout url]
permissions: [organizations.domains.manage, organizations.sso.manage]
mcp_tools: [organizations_domains_create, organizations_domains_verify, organizations_domains_list, organizations_domains_update, organizations_domains_delete, organizations_sso_list, organizations_sso_set_enabled, organizations_sso_group_mappings_create, organizations_sso_group_mappings_delete, organizations_domains_get, organizations_sso_get, organizations_sso_update, organizations_sso_delete, organizations_sso_group_mappings_update]
related: [set-sign-in-and-security-rules, invite-members, sign-in-with-sso, provision-members-with-scim]
---

Single sign-on (SSO) lets your team sign in with your company's identity provider, such as Okta, Microsoft Entra ID or Google Workspace. It needs a verified email domain: SSO only signs in people whose email is on a domain your organization has verified.

## Before you start
You need permission to manage domains and permission to manage SSO. You also need access to your domain's DNS settings and admin access to your identity provider.

## Verify a domain
1. Go to [Domains](/admin/domains) and click **Add domain**.
2. Enter the **Domain**, for example `agency.com` (no `https://`, no path).
3. Optionally turn on **Allow discovery** so people with this email domain can find the organization and ask to join.
4. Click **Continue**. A **TXT** record is shown with its **Name** and **Value**.
5. Add that TXT record in your DNS provider.
6. Back in Logiqdev OS, click **Check DNS**. DNS changes can take a while; try again later if needed.

When it shows **Verified**, you can keep or remove the TXT record.

## Add your identity provider
1. Go to [Single sign-on](/admin/sso) and click **Add provider**.
2. Pick the **Protocol**: **SAML 2.0** or **OpenID Connect**. It cannot change later.
3. Enter the settings from your identity provider:
   - **SAML 2.0**: the IdP entity ID, the sign-in URL and the IdP certificate (PEM). Optionally the **Single logout URL** of your identity provider, so signing out also signs out there.
   - **OpenID Connect**: the issuer URL, the client ID and the client secret. Secrets are encrypted and never shown again.
4. Save. The provider card shows the values to give your identity provider under **Give these to your identity provider**.

## Set up the app in your identity provider
- **SAML 2.0**: create a SAML app with the **ACS URL** (reply URL) and the **Service provider entity ID** (audience) from the card, or upload the **Service provider metadata URL**. Sign the assertion, use SHA-256, and do not encrypt the assertion. For single logout, enter the **Single logout URL** from the card as the SP logout URL and upload the **Service provider signing certificate**: our sign-in and logout requests are signed with it. Send the email address (as the NameID or an `email` attribute), and optionally `firstName`, `lastName` and `groups`.
- **OpenID Connect**: create a web app (authorization code flow) and register the **Redirect URI** from the card. Allow the `openid`, `email` and `profile` scopes, and add a `groups` claim if you want group mappings. Register the **Post-logout redirect URI** from the card as a sign-out redirect URL.

If your provider uses other attribute or claim names, enter them in the provider settings under attribute mapping.

## Test and turn on SSO
1. On the provider card, click **Test sign-in**. You are sent to your identity provider; sign in there.
2. You come back to [Single sign-on](/admin/sso). The card shows the result: who signed in, the groups that were sent, and anything that would block real sign-ins.
3. When the test succeeded, turn on **Enable SSO sign-in**.

People can now click **Sign in with SSO** on the sign-in page. Changing the provider settings or the client secret clears the test, so run it again afterwards.

## Give members access automatically
- **Group mappings**: click **Add mapping** to map an identity-provider group to a role, team, branch and modules. At every SSO sign-in the person gets the roles of their current groups. A role that came from a group is removed when they leave that group; roles you assigned by hand are never touched.
- **Auto-provision**: to create an account and membership on someone's first SSO sign-in, turn on **Auto-provision members** on the provider and **Auto-provision** on the domain in [Domains](/admin/domains). Both must be on.
- Without auto-provision, invite people first. Someone with a pending invitation accepts it automatically when they sign in with SSO.

## Single logout
When someone who signed in with SSO clicks **Sign out**, Logiqdev OS ends their session and sends them to the identity provider to sign out there too, then back to the sign-in page.
- **OpenID Connect**: works when your provider publishes an end-session endpoint (most do).
- **SAML 2.0**: works when the provider has a **Single logout URL**. When someone signs out at the identity provider, it can also end their Logiqdev OS session through our **Single logout URL**; that request must be signed.

## Provision members with SCIM
To let your identity provider create, update and deactivate members and push groups, create a SCIM token on the provider card. Read [Provision members with SCIM](/guide/admin/provision-members-with-scim).

## Require SSO
To stop password sign-in for your domains, turn on **Require SSO** in [Sign-in & security](/admin/security). It needs an enabled provider and a verified domain. Read [Set sign-in and security rules](/guide/admin/set-sign-in-and-security-rules).

## Good to know
- A domain can belong to one organization only.
- SSO never signs in an email outside your verified domains, even if your identity provider sends one.
- People with two-step verification turned on still enter their code after SSO.
- You cannot turn off the last enabled provider while **Require SSO** is on. Turn that off first.
- Removing a domain stops SSO, discovery and invitation rules from using it. Members keep their accounts.
