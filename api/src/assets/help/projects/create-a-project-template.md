---
title: Create a project template
summary: Save a project's structure as a template, or build one from scratch, so new projects start with milestones, tasks and checklists.
order: 110
keywords: [template, project template, reuse, blueprint, standard project, playbook]
permissions: [projects.settings.manage]
mcp_tools: [projects_templates_create_from_project, projects_templates_list, projects_templates_get, projects_templates_create, projects_templates_update, projects_template_versions_publish]
related: [create-a-project, plan-project-milestones, set-up-project-statuses-and-types]
---

Templates let every new project of the same kind start with the same milestones, starter tasks, deliverables and
checklists. Dates in a template are stored as days after the project start.

## Before you start
- You need permission to manage project setup.

## Make a template from an existing project
1. Go to [All projects](/projects) and open a project that is a good example.
2. Open the **…** menu in the project header and choose **Make this a template**.
3. Enter the **Template name**.
4. Turn on **Include open tasks** if the project's open tasks should become template tasks.
5. Click **Create template**. The templates list opens.

The milestones, checklists, deliverables and workstreams are copied. The original project is not changed.

## Build a template from scratch
1. Go to [Project setup](/projects/settings) and open the **Templates** tab.
2. Click **New template**.
3. Enter a **Name**, optional **Type** and **Description**.
4. Add **Milestones** (each dated a number of days after the project start), **Starter tasks** (due a number of days after
   the start) and **Checklists** with their items.
5. Click **Create template**.

## Good to know
- Editing a template (pencil icon, then **Save**) creates a new version. Projects created earlier keep the version they started from.
- To retire a template, click its archive icon and choose **Deactivate**. Existing projects are not changed. To bring it
  back, turn on **Show deactivated** and click its restore icon.
- Pick the template under **Start from** when you [create a project](/guide/projects/create-a-project).
