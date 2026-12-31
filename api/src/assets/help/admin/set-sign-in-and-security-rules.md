---
title: Set sign-in and security rules
summary: Require two-step verification, set password and session rules, and restrict sign-in by IP, country or email domain.
order: 80
keywords: [security policy, require mfa, enforce 2fa, password policy, session timeout, idle timeout, ip allowlist, ip restriction, email domain, who can invite]
permissions: [organizations.security.manage]
mcp_tools: [organizations_security_policy_get, organizations_security_policy_update]
related: [turn-on-two-step-verification, verify-a-domain-and-set-up-sso, manage-member-sessions, invite-members]
---

[Sign-in & security](/admin/security) sets the rules for everyone in your organization. Changes save automatically.

## Before you start
You need permission to manage security.

## Require two-step verification
Under **Multi-factor authentication**, set the **MFA policy**:

- **Optional**
- **Required for admins** - members who can manage security, settings, roles, permissions or members.
- **Required for everyone**
- **Required for sensitive modules** - anyone holding a sensitive permission.

Set **Customer portal MFA** separately for your clients in the client portal.

Members who must use it and have not set it up are sent to set it up right after sign-in, and cannot use anything else until they do.

## Passwords
Under **Passwords**, set the **Minimum length**, whether to **Require a symbol**, and the **Password max age**.

## Sessions
Under **Sessions**, set the **Session duration** and the **Idle timeout** (people are signed out after this long without activity). You can also choose whether members can see and end their own sessions in [Settings → Sessions](/settings/sessions). Because a session belongs to the person's account, turning it off applies to everyone who is a member of your organization, also while they work in another organization.

## Access restrictions
- **Allowed IP ranges** - only these addresses may sign in, for example `203.0.113.0/24`. Your own address is shown so you do not lock yourself out.
- **Allowed email domains** - and optionally **Restrict invitations to allowed domains**.
- **Who can invite** - **Anyone with the invite permission** or **Administrators only**.
- **Allowed sign-in countries** - two-letter country codes (for example `GR`, `CY`). When set, people can only sign in from these countries; anyone else sees "Your organization does not allow sign-in from this country". The country is worked out from the sign-in address with an offline lookup (IP data from the regional internet registries, courtesy of [nro.net](https://www.nro.net)), so a VPN counts as the country it exits in, and private or unknown addresses are refused. You can't save a list that leaves out your own current country. The session list shows each session's country.
- **Require SSO** - people with an email on your verified domains must use **Sign in with SSO**; password sign-in and sign-up are blocked for them. Needs an enabled identity provider and a verified domain. Keep at least one administrator whose email is outside your domains, so someone can still sign in if the identity provider has an outage.

Risky changes, such as ones that could lock people out, ask you to confirm with **Apply change**.

## Good to know
- To reset one member's two-step verification, see [Manage a member](/guide/admin/manage-a-member).
- Every change is recorded in the [Audit log](/admin/audit).
