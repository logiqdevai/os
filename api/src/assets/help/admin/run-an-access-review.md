---
title: Run an access review
summary: Have managers certify, revoke or modify each member's access, then apply all decisions in one step.
order: 70
keywords: [access review, certification, recertify, audit access, quarterly review, compliance, who has access, iso, soc 2]
permissions: [organizations.access_reviews.read, organizations.access_reviews.manage, organizations.access_reviews.decide]
mcp_tools: [organizations_access_reviews_create, organizations_access_reviews_start, organizations_access_reviews_list, organizations_access_reviews_get, organizations_access_review_items_list, organizations_access_review_items_decide, organizations_access_reviews_apply, organizations_access_reviews_complete, organizations_access_reviews_cancel, organizations_access_review_items_reassign]
related: [assign-roles-to-a-member, add-a-permission-exception, review-the-audit-log, offboard-or-remove-a-member]
---

An access review is a periodic check of who has what. Reviewers look at each member's roles, permission exceptions and modules, and decide to keep, remove or reduce them.

## Before you start
- To create and run reviews, you need permission to manage access reviews.
- Reviewers need permission to decide on access reviews. They only see the members assigned to them.

## Create and start a review
1. Go to [Access reviews](/admin/access-reviews) and click **New access review**.
2. Enter a **Name**, for example `Q1 2027 access review`.
3. Under **Who is reviewed**, choose the scope. Under **Only members with access to**, you can limit it to some modules; empty means everyone in scope.
4. Under **Who reviews each member**, pick a **Reviewer strategy**: **Branch managers**, **Team leads**, **Line manager** or **Specific people** (then add **Reviewers**).
5. Set the **Due** date and, optionally, when it **Starts**.
6. Click **Create and start**, or **Save as draft** and click **Start** later.

Starting freezes each member's current access for the reviewers and notifies them.

## Decide (reviewers)
1. Open the review. Use **Assigned to me** to see your members.
2. Click **Review** next to a member. You see their roles, direct grants and modules as they were when the review started.
3. Choose **Certify** (keep), **Revoke** (remove every role and allow grant) or **Modify** (tick the roles or grants to remove and switch modules off).
4. Click **Save decision**.

Reviewers never review their own access. A manager can **Give to another reviewer** if needed.

## Apply and complete
1. When decisions are in, click **Apply decisions** to carry out the pending decisions in one step. Changes are recorded in the audit log.
2. When every member has a decision and all are applied, click **Complete**. The review becomes read-only.

**Cancel review** drops decisions that were not applied yet. Applied changes stay.
