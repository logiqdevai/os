---
title: Approve workflow steps
summary: Add a human approval to a workflow, set up reusable approver groups, and approve or reject waiting runs.
order: 60
keywords: [approval, approve step, human in the loop, sign off, approval policy, approvers, escalation, reject]
permissions: [automation.rules.read, automation.approval_policies.manage, automation.rules.update]
mcp_tools: [automation_approval_policies_list, automation_approval_policies_create, automation_approval_policies_update]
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

## Add an approval step
1. Open the workflow and click **Edit**.
2. Click **Add step** and choose **Require approval**.
3. Pick an approval policy, or **No policy — one approver** and choose the approver.
4. Publish the workflow.

## Approve or reject
1. Go to [Approvals](/automation/approvals). Requests waiting for you are listed there.
2. Click **Approve** or **Reject**, add an optional **Comment** and confirm.

Approving continues the run with the step. Rejecting stops the run there.

## Good to know
- Expired requests follow the step's **If this step fails** setting.
- Archiving a policy makes workflows that use it fail their approval step until you choose another policy or restore it. To restore one, pick **Archived** in the filter on the approval policies page and choose **Restore** in its row actions.
- Destructive steps can also require the owner's approval. See [Configure automation settings](/guide/automation/configure-automation-settings).
