---
title: Invite members
summary: Invite colleagues, freelancers or guests by email, with a role, branch, team and optional end date.
order: 10
keywords: [invite, add user, add member, new user, add colleague, team member, onboard, freelancer, guest, resend invitation, invitation link]
permissions: [users.members.invite, users.members.read, users.external_collaborators.manage]
mcp_tools: [users_members_invite, users_invitations_list, users_invitations_cancel, users_invitations_resend]
related: [accept-an-invitation, assign-roles-to-a-member, create-a-custom-role, set-sign-in-and-security-rules, offboard-or-remove-a-member]
---

Invite people by email to give them access to your organization. Each person gets their own link that works only for their email address.

## Before you start
- You need permission to invite members. Your organization may limit invitations to administrators, or to certain email domains (see [Set sign-in and security rules](/guide/admin/set-sign-in-and-security-rules)).
- To invite external collaborators or guests, you also need permission to manage external collaborators.
- You can only give roles whose permissions you hold yourself.

## Steps
1. Go to [Invitations](/admin/invitations) and click **Invite people**. (From [Members](/admin/members), click **Invite member**.)
2. In **Email addresses**, add one address at a time. You can also paste a list separated by commas or spaces.
3. Pick the **Type**: **Internal**, **External collaborator** or **Guest**.
4. Pick a **Role**, or leave **No role yet**. If you pick a role, choose where it applies under **Role applies to**: **Whole organization**, **One branch**, **Branch and its children** or **One team**.
5. Optionally pick a **Branch** and a **Team** to add them to.
6. Choose when the link expires under **Link expires after** (3 to 30 days).
7. For temporary access, set **Access ends on**.
8. Add a **Personal note** if you like. It is added to the email.
9. Click **Send invitations**.

The dialog shows the result for each address. If an email could not be sent, a copyable link is shown instead. Links are shown only at this moment.

If your organization uses People (HR), you can also create their employee records right away from the same dialog.

## Resend or cancel an invitation
1. Open [Invitations](/admin/invitations). Filter by status to find **Pending** ones.
2. Open the row's actions menu:
   - **Resend with a new link** sends a fresh email. The old link stops working, and the new one keeps the same expiry date.
   - For an **Expired** invitation the action is **Resend, valid for 7 days**: the new link expires 7 days from now.
   - **Cancel invitation** makes the link stop working. You can invite them again later.

## Good to know
- A person without a role can sign in but cannot do anything in the organization. Assign one later from their member page.
- If the person already has an account, they sign in and accept. Otherwise they create an account first.
- Clients who should use the client portal are invited from the client portal, not here.
