---
title: Approve workflow steps
summary: Add a human approval to a workflow, set up reusable approver groups, and approve or reject waiting runs.
order: 60
keywords: [approval, approve step, human in the loop, sign off, approval policy, approvers, escalation, reject]
permissions: [automation.rules.read, automation.approval_policies.manage, automation.rules.update]
mcp_tools: [automation_approval_policies_list, automation_approval_policies_create, automation_approval_policies_update, automation_approval_policies_get, automation_approval_policies_archive, automation_approval_policies_restore, automation_approvals_list]
related: [create-a-workflow, review-workflow-runs-and-fix-errors]
---

A **Require approval** step pauses the run until a person approves it. Agents and automations can never decide approvals.

## Before you start
- Adding the step needs permission to update workflows. Managing approval policies needs permission to manage approval policies.

## Create an approval policy (optional)
A policy is a reusable group of approvers.

1. Go to [Approval policies](/automation/approval-policies) and click **New policy**.
2. Enter a **Name** and **Description**.
3. Pick **Approvers**, and/or **Teams** and **Roles** whose members may decide. Everyone listed may decide; the first decision wins.
4. Optionally set **Expires after (hours)**, **Escalate after (hours)** and **Escalate to**.
5. Turn on **Skip approvers on leave** and choose whether the **Workflow owner may approve**.
6. Click **Create policy**.

## Add an approval block
1. Open the workflow and click **Edit**.
2. In the block library, click **Require approval** (under **Flow control**).
3. Pick an approval policy, or **No policy — one approver** and choose the approver.
4. Connect the **Approved** port to what should happen next, and optionally the **Rejected** port to what should happen on a rejection (for example a notification to the requester).
5. Publish the workflow.

## Approve or reject
1. Go to [Approvals](/automation/approvals). Requests waiting for you are listed there.
2. Click **Approve** or **Reject**, add an optional **Comment** and confirm.

Approving continues the run on the **Approved** path. Rejecting continues on the **Rejected** path; when nothing is connected there, the run ends.

## Good to know
- Expired requests follow the block's **If this block fails** setting.
- Archiving a policy makes workflows that use it fail their approval step until you choose another policy or restore it. To restore one, pick **Archived** in the filter on the approval policies page and choose **Restore** in its row actions.
- Destructive blocks can also require the owner's approval. See [Configure automation settings](/guide/automation/configure-automation-settings).
