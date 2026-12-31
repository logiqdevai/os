---
title: Edit a board together
summary: Draw, add sticky notes, shapes, connectors and pages, and see everyone's changes live.
order: 20
keywords: [collaborate, live, real time, sticky note, connector, shapes, draw, pages, undo, presence, mermaid, diagram from text]
permissions: [boards.boards.update]
mcp_tools: [boards_content_outline, boards_nodes_create, boards_stickies_add, boards_diagram_create, boards_connectors_create, boards_tools_run]
related: [create-a-board, comment-on-a-board, board-version-history]
---

Everyone who opens a board sees the others' edits as they happen. Their avatars show in the header.

## Before you start
You need permission to edit boards, and the **Can edit** role on the board (or be its owner). With **Can view** or **Can comment** the canvas is read-only.

## Steps
1. Open a board from [Boards](/boards).
2. Pick a tool in the tool bar at the bottom: **Select**, **Hand**, **Sticky note**, **Section**, **Frame**, **Scale**, **Rectangle**, **Ellipse**, **Connector**, **Text**, **Pen** or **Draw**. The tools shown depend on the kind of board.
3. Click or drag on the canvas to add the item. Double-click a sticky note or text to type.
4. Select sticky notes to change their color in the color bar above the tools.
5. Use **Undo** and **Redo** in the tool bar, or the usual keyboard shortcuts.
6. Switch or add pages with the page button at the top left.

## Every action has a menu
You never need a keyboard shortcut. Right-click the canvas or a selection, or click **More actions** (⋯) at the end of the tool bar (use this on a phone or tablet). The menu has:
- **Undo**, **Redo**, **Cut**, **Copy**, **Paste**, **Duplicate** and **Delete**.
- For a selection: bring forward or send backward, group, frame, add auto layout, mask, flatten, outline stroke, create component or instance, hide or show, lock or unlock, flip, move to another page and auto-arrange.
- **Select**: select all, select inverse, the parent, the children, or the next or previous layer.
- **View**: zoom, go to the next or previous frame or page, and show or hide guides and the pixel grid.

Each item shows its shortcut, so you can learn them as you go. The zoom percentage at the bottom right opens the same **View** options.

To add many things at once, click **Diagram from text** in the tool bar (or **Add from text…** in the board menu). Paste a Mermaid flowchart to draw shapes and connectors, or paste lines of text to get one sticky note per line.

## Good to know
- A board can have a limited number of people editing at the same time (50 unless an admin changes it in [Boards settings](/boards/settings)). If you open a board when it is full, it opens read-only; open it again to edit once someone leaves.
- Changes save automatically. If your connection drops, keep working: your edits are sent when you are back online.
- Zoom with the controls at the bottom right, pinch on a phone, or hold Space and drag to pan.
- AI agents and automations can edit boards through the API and MCP; you see their changes live too.
