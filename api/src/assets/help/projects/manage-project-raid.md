---
title: Log risks, issues and decisions (RAID)
summary: Keep a project's risks, issues, blockers and decisions in one RAID log, and review them across projects.
order: 60
keywords: [RAID, risk register, issue log, blocker, decision log, mitigation]
permissions: [projects.risks.manage, projects.issues.manage]
mcp_tools: [projects_raid_list, projects_risks_create, projects_issues_create, projects_risks_list, projects_risks_get, projects_risks_update, projects_risks_delete, projects_issues_list, projects_issues_get, projects_issues_update, projects_issues_delete, projects_decisions_list, projects_decisions_get, projects_decisions_create, projects_decisions_update, projects_decisions_delete, projects_dependencies_list, projects_dependencies_get, projects_dependencies_create, projects_dependencies_update, projects_dependencies_delete]
related: [post-a-project-status-update, set-up-gates-checklists-and-reviews, restore-from-the-trash]
---

The RAID log tracks what might go wrong (risks), what is going wrong (issues and blockers) and what was decided
(decisions), so the reasons behind a project are never lost.

## Before you start
- Logging risks needs permission to manage risks.
- Logging issues, blockers and decisions needs permission to manage issues.

## Log an entry
1. Go to [All projects](/projects), open the project and open the **RAID** tab.
2. Choose **Risks**, **Issues & blockers** or **Decisions**.
3. Click **Log risk**, **Log issue** or **Record decision**.
4. Fill in the dialog:
   - **Risk**: the risk, **Probability** and **Impact** (1–5), **Status**, **Owner**, **Review by** and **Mitigation**.
     Severity is worked out from probability × impact.
   - **Issue**: the issue, **Kind** (**Issue** or **Blocker**), **Severity**, **Status**, **Owner**, **Resolve by**,
     **Details** and later a **Resolution**.
   - **Decision**: the decision, **Chosen option**, **Decided on** (defaults to today) and **Reason**.
5. Click the button at the bottom to save.

To change an entry, open it from the row's **…** menu. Edits save automatically; click **Done** to close.

## See RAID across projects
[RAID log](/projects/raid) shows risks, issues and decisions from every project you can see. Filter by severity, click
**Mine** for your own entries, or **Include closed** to see resolved ones. To change an entry, open its project.

## Good to know
- Open blockers make the project's overview card turn red and are counted in the portfolio.
- Deleted risks, issues and decisions go to the [Projects trash](/projects/trash). You can restore them until the trash
  period ends. See [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
