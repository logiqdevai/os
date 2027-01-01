---
title: Archive, delete or restore a page
summary: Archive pages to make them read-only, move pages and spaces to the trash, and restore or permanently delete them.
order: 120
keywords: [delete page, archive, unarchive, trash, restore, recover, undelete, remove page, delete space, trash period, keep deleted pages]
permissions: [docs.pages.archive, docs.pages.delete, docs.spaces.manage, docs.trash.manage]
mcp_tools: [docs_pages_archive, docs_pages_unarchive, docs_pages_trash, docs_pages_restore, docs_trash_list, docs_trash_restore, docs_trash_purge, docs_trash_retention_update, docs_pages_trashed_list, docs_spaces_trash, docs_spaces_restore]
related: [write-a-docs-page, docs-version-history-and-comments, create-a-docs-space]
---

Archive a page that is out of date but worth keeping: it becomes read-only and leaves the sidebar, and it is never
deleted automatically. Move a page to the trash when you no longer need it: it stays in [Trash](/docs/trash) for the
Docs trash period (30 days unless your organization changed it), then it is deleted permanently.

## Before you start
- Archiving, moving to trash and restoring pages need permission to archive pages (`docs.pages.archive`).
- Restoring trashed spaces needs permission to manage spaces (`docs.spaces.manage`).
- Deleting forever and changing how long Docs keeps trashed items need permission to manage the Docs trash (`docs.trash.manage`).

## Archive a page
1. Open the page, then the **⋯** menu, and choose **Archive**.
2. Confirm with **Archive**. The page shows "Archived … read only".
3. To undo, open the page's **⋯** menu and choose **Unarchive**, or click **Restore** next to it in [Trash](/docs/trash) → **Archived**. It is editable again and back in the sidebar.

## Move a page to the trash
1. Open the page's **⋯** menu (or the **⋯** next to it in the sidebar) and choose **Move to trash**.
2. Confirm. The page and its sub-pages go to the trash.

## Restore or delete forever
1. Go to [Trash](/docs/trash). The text under the title says how long deleted pages stay.
2. Open the **Deleted** tab for trashed pages, **Archived** for archived ones, **Spaces** for trashed spaces, or
   **Forms** and **Polls** for deleted forms (with their responses) and polls (with their votes).
3. Click **Restore** to bring a page (with the sub-pages trashed together with it) or a space (with its pages) back.
4. Click **Delete forever** and confirm to remove the page with its sub-pages, versions and comments. This cannot be undone.

## Change how long Docs keeps trashed items
1. In [Trash](/docs/trash), click **Settings**.
2. Pick a period under **Keep trashed items for**, or **Organization default**. It is saved at once.

## Good to know
- The daily clean-up deletes trashed pages, spaces, forms and polls permanently once the trash period ends. The **Deleted forever** column shows the date.
- If the parent page is still in the trash, a restored page comes back at the top level of its space. Pages of a trashed space come back when you restore the space.
- Restoring a space needs manage access to it, as trashing it does. A trashed private space is shown only to its owner, its members and docs managers.
- While a legal hold is on (Admin → Data retention), nothing is deleted permanently; items can still be restored.
- To archive a whole space, use **Archive space** in the space's **⋯** menu. To bring it back, pick **Archived** in the filter on [Spaces](/docs/spaces), open the space and choose **Unarchive space** in its **⋯** menu.
- Assistants and API clients archive and unarchive pages with `docs_pages_archive` and `docs_pages_unarchive`.
