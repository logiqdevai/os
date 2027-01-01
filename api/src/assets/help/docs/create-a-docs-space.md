---
title: Create a space for your team's docs
summary: Spaces group pages by department, team, branch, project or topic, each with its own page tree and members.
order: 10
keywords: [space, wiki, knowledge base, handbook, teamspace, new space, private space]
permissions: [docs.spaces.manage, docs.pages.read]
mcp_tools: [docs_spaces_list, docs_spaces_tree, docs_spaces_members_list, docs_spaces_members_set, docs_spaces_members_remove, docs_spaces_get, docs_spaces_create, docs_spaces_update, docs_spaces_archive, docs_spaces_unarchive, docs_directory_search]
related: [write-a-docs-page, share-a-docs-page, import-and-export-docs]
---

Every page in Docs lives in a space. Create one space per department, team or topic (for example "Engineering handbook"
or "Client onboarding"), then add pages to it. You can make a space private so only its members can see it.

Every new organization starts with a **General** space that all members can read, so you can write pages right away.
The person who created the organization manages it. Rename or archive it like any other space.

## Before you start
- You need permission to manage spaces (`docs.spaces.manage`). Without it, ask a Docs manager to create the space.

## Steps
1. Go to [Spaces](/docs/spaces) and click **New space**. You can also hover **Spaces** in the Docs sidebar and click the **+** button.
2. Pick an **Icon** and type a **Name**.
3. Choose a **Kind**: **Topic**, **Department**, **Team**, **Branch** or **Project**. It is used to filter the space list.
4. Add a short **Description** if you like.
5. Turn on **Private** if only space members should see its pages.
6. Click **Create space**. The space opens, ready for its first page.

## Add members and set their access
1. Open the space and click the people button at the top right (it shows the number of members), or open the **⋯** menu and choose **Manage access**.
2. Under **Add people or a group**, choose **Member**, **Team (group)** or **Branch**.
3. Choose the access level: **Can view**, **Can comment**, **Can edit** or **Can manage**.
4. Pick the person, team or branch. The change applies at once.
5. To change someone's access later, use the level menu next to their name. Click the bin icon to remove them.

## Good to know
- In a space that is not private, everyone can read the pages. The access you add raises it for specific people and groups, for example to let a team edit.
- In a private space, only the people and groups listed (and Docs managers) can open it.
- Adding a team gives access to everyone in it, including people who join the team later.
- To change the name, kind or privacy later, open the **⋯** menu and choose **Space settings**. Changes save automatically.
- **Archive space** in the **⋯** menu makes the space and its pages read-only and hides them from Docs home. To undo, pick
  **Archived** in the filter on [Spaces](/docs/spaces), open the space and choose **Unarchive space** in its **⋯** menu.
