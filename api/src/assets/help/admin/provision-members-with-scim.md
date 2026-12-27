---
title: Provision members with SCIM
summary: Let your identity provider create, update and deactivate members and push groups automatically, with a SCIM token from the single sign-on page.
order: 86
keywords: [scim, provisioning, user provisioning, deprovisioning, okta, entra, azure ad, onelogin, jumpcloud, sync users, push groups, scim token, bearer token, offboarding]
permissions: [organizations.sso.manage]
mcp_tools: [organizations_sso_list, organizations_sso_scim_tokens_list, organizations_sso_scim_tokens_revoke]
related: [verify-a-domain-and-set-up-sso, offboard-or-remove-a-member, assign-roles-to-a-member]
---

SCIM keeps your members in step with your identity provider (Okta, Microsoft Entra ID, OneLogin, JumpCloud…). When someone is assigned to the app there, they become a member here. When they are unassigned or disabled there, their membership is deactivated and they are signed out. Groups your provider pushes give roles, teams, branches and modules through your group mappings.

## Before you start
- You need permission to manage SSO.
- Set up a single sign-on provider and verify your email domain first. Read [Verify a domain and set up single sign-on](/guide/admin/verify-a-domain-and-set-up-sso).
- SCIM only manages people whose email is on a verified domain of your organization.

## Create a SCIM token
1. Go to [Single sign-on](/admin/sso). Each provider card has a **SCIM provisioning** section.
2. Click **Create token**, enter a **Name** (for example "Okta provisioning") and pick when it **Expires**.
3. Click **Create token**. The token is shown **once**. Copy it now; only a hash is stored.
4. Copy the **SCIM base URL** from the same section.

## Connect your identity provider
1. In your identity provider, turn on SCIM provisioning for the Logiqdev OS app.
2. Paste the **SCIM base URL** as the SCIM connector / tenant URL and the token as the bearer token (HTTP header authentication).
3. Use the email address as the user name (`userName`).
4. Turn on create, update and deactivate users, and push the groups you use in your group mappings.

The section then shows **Last sync** and the number of **Groups pushed**.

## What SCIM does
- **New user**: creates the account (or uses an existing one) and an active membership. A pending invitation for that email is accepted.
- **Update**: changes the first and last name and the job title. The email (`userName`) cannot change through SCIM.
- **Deactivate or delete**: deactivates the membership and ends the person's sessions in your organization. Their records stay. Assigning them again reactivates the same membership.
- **Groups**: a pushed group is matched to a group mapping by its name. Joining or leaving a group grants or removes the mapped role, team, branch and modules right away. At SSO sign-in, the groups in the sign-in and the pushed groups count together.

## Rotate or revoke a token
- Open the row menu of a token and click **Rotate**. A new token is shown once and the old one stops working at once, so update your identity provider right away.
- Click **Revoke** to stop a token. Members already provisioned stay.

## Good to know
- Every SCIM request is listed in [Agent & API activity](/admin/api-activity) (caller filter **SCIM provisioning (identity provider)**), and every change is in the [Audit log](/admin/audit) as `scim.*` events.
- SCIM cannot deactivate the last owner of the organization. Roles you assigned by hand are never removed by groups.
- Bulk requests are not supported; providers fall back to one request per change.
