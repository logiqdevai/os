---
title: Ship a release and publish release notes
summary: Group finished work into a release, record deployments, draft release notes with AI and publish them to your team or customers.
order: 90
keywords: [release, version, changelog, release notes, deploy, deployment, ship, launch, what's new]
permissions: [tasks.releases.manage]
mcp_tools: [tasks_releases_notes_draft, tasks_releases_notes_publish, tasks_releases_list, tasks_releases_get, tasks_releases_create, tasks_releases_update, tasks_releases_tasks_add, tasks_releases_tasks_remove, tasks_releases_deployments_create]
related: [plan-work-in-cycles, task-workload-and-reports]
---

A release is a version you ship, such as "Website 2.0". It tracks its tasks, the deployments you record and the release notes you publish.

## Before you start
- You need permission to manage releases.
- **Draft with AI** uses your organization's own AI provider connection. Without one, you get a draft built from the task list instead.

## Create a release
1. Open [Releases](/tasks/releases) and click **New release**.
2. Enter a **Name** and, optionally, a **Version** (for example `2.0.0`).
3. Optionally pick a **Project**, a **Target date** and starting **Release notes**.
4. Turn on **Visible to customers** if the release notes are for clients.
5. Click **Create release**.

The list shows each release's status, progress (done tasks out of all tasks), latest deployment and target date. Click a release to open it.

## Write and publish the release notes
1. Open the release.
2. In **Release notes**, click **Draft with AI** to write notes from the release's tasks, or **Edit** to write them yourself.
3. Review and edit the text. What you type is saved automatically as an unpublished draft (**Draft · not published**). An AI draft is only saved once you change it.
4. Click **Redraft** for a fresh AI draft, or **Done** to stop editing.
5. Click **Publish**. The notes get a **Published** badge with the date.

If no AI is connected, you see a message and can click **Use the task list** to start from a list of the release's tasks.

## Record a deployment and mark the release as released
1. On the release, click **Record deployment**.
2. Choose the **Environment** (Development, Staging or Production) and the **Result** (Pending, Deploying, Succeeded, Failed or Rolled back), and optionally a **URL**.
3. Click **Record deployment**. It appears under **Deployments**.
4. When the release is out, click **Mark released** and confirm. You are warned if some of its tasks are not done.

## Good to know
- For customer-visible releases, published notes are announced to customers. Internal releases are not announced.
- The release page lists the tasks that belong to the release, grouped by status. The task screens don't have a release field yet, so tasks are added to a release through the API (`POST /releases/:id/tasks`).
