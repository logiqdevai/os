---
title: Share design libraries
summary: Publish a board's components and styles as a team library, use it on other boards and accept updates.
order: 47
keywords: [library, team library, design system, publish, subscribe, update, components, styles]
permissions: [boards.libraries.manage, boards.boards.update]
mcp_tools: [boards_libraries_list, boards_library_publish, boards_library_use, boards_library_insert, boards_library_updates, boards_library_accept_update, boards_library_publishable, boards_library_archive]
related: [components-styles-and-variables]
---

A library makes a board's components and styles available to every board in your organization.

## Before you start
- To publish you need permission to manage libraries and the **Can edit** role on the board.
- To use a library on a board you need **Can edit** on that board.
- Full members of your organization see every published library. Guests and external collaborators see a library only when they can open the board it was published from.

## Publish
1. Open the board with your components and open **Assets** in the left panel.
2. Click **Publish library**, check what will be published, add notes and click **Publish**.
3. Publish again after changes; each publish is a new version.

## Use a library
1. On another board, open **Assets** and turn on the library.
2. Click a component to insert an instance.
3. When a new version is published, **Assets** shows the updates. Review them and click **Accept** to update the instances on your board.

## Archive or restore a library
1. Open the board the library was published from, open **Assets** and click **Publish**.
2. Click **Archive library** to stop offering it to other boards. An archived library shows **Archived**.
3. Click **Restore library** in the same dialog to offer it again. Publishing a new version also restores it.
4. Assistants use `boards_library_archive` (`archived: true` to archive, `false` to restore).

## Good to know
- Subscribed boards' owners get a notification when a library has a new version.
- Archiving a library hides it from new boards; boards that use it keep their instances.
