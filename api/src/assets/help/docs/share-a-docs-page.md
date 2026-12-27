---
title: Control who can see and edit a page
summary: Restrict a page to certain people, teams or branches, or give a group extra access such as edit rights.
order: 30
keywords: [page permissions, share page, restrict, private page, access, who can see, edit rights]
permissions: [docs.pages.update]
related: [create-a-docs-space, write-a-docs-page]
---

By default a page can be opened by everyone who can open its space. You can restrict a page to a list of people and
groups, or keep it open and give certain people more access (for example, let one team edit it).

## Before you start
- You need **Can manage** access to the page, and permission to edit pages (`docs.pages.update`).
- To change access for a whole space instead, see [Create a space for your team's docs](/guide/docs/create-a-docs-space).

## Steps
1. Open the page and click **Share** at the top right. You can also open the **⋯** menu and choose **Permissions**.
2. Under **Who can open this page**, choose:
   - **Everyone who can open the space**: grants below only raise access.
   - **Only the people and groups below**: the page is hidden from everyone else, including search and AI answers.
3. Under **Add**, choose **Member**, **Team** or **Branch**, then pick who to add. New entries start at **Can view**.
4. Set each entry's level: **Can view**, **Can comment**, **Can edit** or **Can manage**.
5. Leave **Sub-pages** on if the access should also apply to the pages inside this one.

Changes save automatically.

## Good to know
- A restricted page needs at least one person or group. Until you add one, the change is not saved.
- The page owner and Docs managers always keep access.
- Remove an entry with the bin icon next to it.
- Only people who can manage the page see the **Share** button. Others can open **Permissions** from the **⋯** menu to see who has access, but cannot change it.
