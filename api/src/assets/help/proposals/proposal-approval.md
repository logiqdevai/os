---
title: Get a proposal approved before sending
summary: Submit a draft version for internal approval; approval rules decide who must approve, for example on big discounts.
order: 30
keywords: [approve, approval, review, manager sign-off, discount approval, internal review]
permissions: [proposals.proposals.update, proposals.proposals.approve, proposals.approval_rules.manage]
mcp_tools: [proposals_proposals_submit_for_review, proposals_proposals_approve, proposals_my_approvals_list, proposals_approvals_get, proposals_versions_review_preview, proposals_comments_list, proposals_comments_create, proposals_comments_resolve, proposals_comments_update, proposals_approval_rules_list, proposals_approval_rules_create, proposals_approval_rules_update, proposals_approval_rules_delete]
related: [proposal-templates, send-a-proposal, create-a-proposal]
---

Use approval when someone has to check a proposal before it goes to the customer. Approval rules add the right
approvers automatically.

## Before you start
- You need permission to edit the proposal. Approvers need permission to approve proposals.

## Request approval
1. Open the draft proposal from [Proposals](/proposals).
2. Click **Request approval**.
3. Check **Required by approval rules**. To ask someone else too, pick them under **Additional approvers** (each person you pick is added to the list at once), and add a **Note for approvers** if needed.
4. Click **Request approval**. If no rule matches and you add nobody, the button says **Mark approved**: the version is approved at once and nobody is asked.

The version is locked while it is in review. Approval applies to this version only, not to later versions.

The approvers of the first step get a notification (in the app, and by email or push if their notification settings say so) that opens the **Review** tab. When a step is approved, the approvers of the next step are notified. If you pick yourself as an approver, the request also waits in your own notifications.

## Approve as a reviewer
1. Open the proposal and go to the **Review** tab.
2. Click **Approve**, **Request changes** or **Reject**. A comment is required unless you approve.

## Good to know
- With **Request changes**, the version goes back to draft and the owner sees your comment.
- Approval rules are set up in [Templates & rules](/proposals/templates). See [Proposal templates and approval rules](/guide/proposals/proposal-templates).
- The **Review** tab also holds comments. Internal comments are never shown to the customer.
- Comments a customer leaves on the proposal link show the name and email they gave. Nobody on your team can edit them. You can edit only your own comments (**Edit**); edited comments are marked "edited".
