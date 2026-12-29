---
title: Design with layers, auto layout and styles
summary: Use the Layers panel and the Design panel to set position, size, auto layout, fills, strokes, effects, text and export on any layer.
order: 45
keywords: [figma, inspector, properties, layers panel, auto layout, flex, padding, gap, fill, stroke, shadow, blur, font, typography, color, corner radius, constraints, export png, group, frame]
permissions: [boards.boards.update, boards.boards.export]
mcp_tools: [boards_tools_run, boards_nodes_update, boards_content_outline, boards_export_create]
related: [components-styles-and-variables, edit-a-board-together, import-and-export-boards]
---

Every board has a Figma-like design toolset: a **Layers** panel on the left and a **Design** panel on the right. Design boards open both by default; on other boards click the layers icon or the **Design** button in the header.

## Before you start
You need the **Can edit** role on the board to change layers. With **Can view** you can still look at the panels and use **Inspect**.

## Layers
1. Click the layers icon at the top left to open **Layers**. Pages are at the top; layers are listed as a tree.
2. Click a layer to select it, Shift-click to add to the selection, double-click to rename.
3. Use the eye and lock icons to hide or lock a layer. Drag layers to change their order or move them into a frame.
4. Switch to **Assets** for components and team libraries (see [Components, styles and variables](/guide/boards/components-styles-and-variables)).

## Design panel
Select one or more layers, then use the sections of **Design**:
- **Selection actions**: group, ungroup, frame the selection, add auto layout, create a component, boolean operations (union, subtract, intersect, exclude) and flatten.
- **Align**: align and distribute the selection.
- **Frame**: presets (phone, tablet, desktop, slide), X, Y, width, height, rotation and flip; sizing (**Fixed**, **Hug**, **Fill**); constraints; **Clip content**.
- **Auto layout**: direction (horizontal, vertical, grid), wrap, alignment, gap (or auto gap) and padding per side.
- **Appearance**: opacity, corner radius (or each corner), blend mode, visibility.
- **Text**: font family, weight, size, line height, letter spacing, alignment, case, decoration and resizing.
- **Fill** and **Stroke**: solid colors and gradients, several per layer; stroke weight, position and dashes.
- **Effects**: drop shadow, inner shadow, layer blur and background blur.
- **Export**: PNG, JPG, WEBP, SVG or PDF of the selected layer at 0.5× to 4×.

With nothing selected, **Design** shows the page: page color, the local styles and **Local variables**.

## Good to know
- Every change is one undo step: Ctrl+Z / Cmd+Z undoes it, Ctrl+Shift+Z redoes it. Every action is also in the right-click menu and in **More actions** (⋯) in the tool bar. See [Edit a board together](/guide/boards/edit-a-board-together).
- Everyone on the board sees changes at once.
- To export a whole page or board, use **Export** in the board menu (PDF, PowerPoint, PNG, SVG, .fig, draw.io, HTML, code, design tokens).
