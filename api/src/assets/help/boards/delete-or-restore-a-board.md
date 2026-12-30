---
title: Delete or restore a board
summary: Move a board to the trash, restore it, or delete it permanently, and set how long Boards keeps trashed boards.
order: 60
keywords: [delete board, trash, restore board, recover, undelete, delete forever, purge, trash period]
permissions: [boards.boards.delete, boards.trash.manage]
mcp_tools: [boards_boards_delete, boards_boards_restore, boards_boards_purge, boards_trash_list, boards_trash_restore, boards_trash_purge, boards_trash_retention_update]
related: [create-a-board, share-a-board, board-version-history]
---

Deleting a board moves it to the trash. It stays there for the Boards trash period (30 days unless your organization
changed it), and you can restore it until then. After that, the daily clean-up deletes it permanently with its pages,
versions and comments.

## Before you start
- Moving a board to the trash, restoring it and deleting it forever need permission to delete boards (`boards.boards.delete`), and you must own the board.
- Members who manage the Boards trash (`boards.trash.manage`) can delete any trashed board forever and set how long Boards keeps trashed boards.

## Move a board to the trash
1. In [Boards](/boards), open the board card's **⋯** menu and choose **Move to trash**. Or choose **Move to trash** in the editor's menu.
2. Confirm with **Move to trash**. Everyone who has the board open is taken out of it.

## Restore or delete forever
1. Go to [Trash](/boards/trash). The text under the title says how long trashed boards stay.
2. Open the board card's **⋯** menu and choose **Restore**, or **Delete permanently** and confirm. Deleting permanently cannot be undone.

## Change how long Boards keeps trashed boards
1. Go to [Boards settings](/boards/settings) and find **Trash**.
2. Pick a period under **Keep trashed items for**, or **Organization default**. It is saved at once.

## Good to know
- You see the boards you own in the trash. Admins who can manage all boards see every trashed board.
- While a legal hold is on (Admin → Data retention), nothing is deleted permanently, by hand or by the clean-up. Boards can still be restored.
- Agents and integrations can do the same with the MCP tools listed above.
