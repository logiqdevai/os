---
title: Assign and score leads automatically
summary: Route new leads to the right person or team, and score them with points so the best leads come first.
order: 70
keywords: [lead routing, round robin, assignment rule, lead score, scoring, auto assign, distribute leads]
permissions: [crm.settings.manage, crm.scoring_rules.manage]
mcp_tools: [crm_assignment_rules_list, crm_assignment_rules_create, crm_scoring_rules_list, crm_scoring_rules_create, crm_scoring_rules_recalculate, crm_rules_fields, crm_assignment_rules_update, crm_assignment_rules_delete, crm_scoring_rules_update, crm_scoring_rules_delete]
related: [add-a-lead, crm-settings]
---

Lead rules apply to every new lead, whether it comes from a form, an import, the API or the app.

## Before you start
- You need permission to manage CRM settings for assignment rules, and to manage scoring rules for scores.

## Assign new leads
1. Go to [Lead rules](/crm/lead-rules) and open the **Assignment** tab.
2. Click **New rule** and give it a **Name**, for example "Website leads to Sales".
3. Under **When the lead matches**, add the conditions.
4. Under **Assign to**, pick a member or a team. For a team, choose the strategy: **Round robin** or **Least loaded (fewest open leads)**.
5. Click **Save rule**. Use **Move up** to change the order.

When a lead is created without an owner, the first enabled rule that matches decides the owner. Otherwise the creator owns it.

## Score leads
1. On [Lead rules](/crm/lead-rules), open the **Scoring** tab and click **New rule**.
2. Enter a **Name** and the **Points** (between -100 and 100, not 0).
3. Add the **Conditions**. Points are added when every condition matches.
4. Click **Save rule**. Click **Recalculate** to update the scores of existing leads.

## Good to know
- A lead's score is the sum of the points of every matching rule, from 0 to 100.
- A score typed on the lead itself takes precedence in lists.
- Deleting an assignment rule does not change the owners of existing leads.
