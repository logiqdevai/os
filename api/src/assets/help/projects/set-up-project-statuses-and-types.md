---
title: Set up project statuses, types and tags
summary: Define the lifecycle statuses, project types and tags your organization uses for projects.
order: 120
keywords: [project status, archived status, restore status, restore type, unarchive, lifecycle, workflow, project type, category, tags, project setup, settings]
permissions: [projects.settings.manage, platform.tags.manage]
mcp_tools: [projects_types_list, projects_types_create, projects_types_update, projects_types_archive_toggle, projects_statuses_list, projects_statuses_create, projects_statuses_update, projects_statuses_archive_toggle]
related: [create-a-project-template, create-a-project]
---

[Project setup](/projects/settings) holds the lists that all projects share: statuses, types, templates and tags.

## Before you start
- You need permission to manage project setup. The **Tags** tab also needs permission to manage tags.

## Statuses
1. Go to [Project setup](/projects/settings) and open the **Statuses** tab.
2. Click **Add status**, or the pencil icon on a status to edit it.
3. Enter the **Name**, choose a **Category** (such as **Planned**, **In progress**, **On hold** or **Completed**) and a
   **Color**.
4. Under **Can move to**, pick which statuses a project may move to next. Leave it empty to allow any status.
5. Turn on **Default for new projects** for the status new projects start in.
6. Click **Add status**. Edits save automatically; click **Done** to close.

The category drives reports and automation; the name is yours. Change a project's status with the status menu in its
header.

To retire a status, click its archive icon and confirm with **Archive**. The default status can't be archived. Projects that use it keep it, but it can no longer be picked for other projects.

To bring a status back, turn on **Show archived** above the list and click its restore icon.

## Types
1. Open the **Types** tab and click **Add type**.
2. Enter the **Name** and **Description**, then click **Add type**.

Types group projects and can come with a default template. To archive a type, click its archive icon and confirm with
**Archive**. To restore it, turn on **Show archived** and click its restore icon.

## Tags
Open the **Tags** tab to create tags for labelling and filtering projects. Add tags to a project in its header.

## Good to know
- Templates are managed on the **Templates** tab. See [Create a project template](/guide/projects/create-a-project-template).
