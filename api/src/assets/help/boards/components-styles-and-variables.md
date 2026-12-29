---
title: Use components, styles and variables
summary: Make reusable components with variants, shared color, text and effect styles, and variables with modes such as light and dark.
order: 46
keywords: [component, instance, variant, design system, style, color style, text style, typography, token, variable, mode, dark mode, theme, swap]
permissions: [boards.boards.update]
mcp_tools: [boards_tools_run, boards_nodes_update]
related: [design-with-layers-and-styles, share-design-libraries]
---

Components, styles and variables keep a design consistent: change the main one and every copy follows.

## Before you start
You need the **Can edit** role on the board.

## Components
1. Select a layer or frame and click **Create component** at the top of **Design**.
2. Insert copies (instances) from **Assets** on the left, or copy and paste the component.
3. To make variants, select several components and click **Combine as variants**, then name the properties.
4. On an instance, change variant properties in **Design**, use **Go to main component** to edit the source, or **Detach** to make it a normal frame.

## Styles
1. Select a layer and open the style picker next to **Fill**, **Text** or **Effects**.
2. Click **Create style** and name it (use a slash for groups, such as `Brand/Primary`).
3. Apply a style to other layers from the same picker. Editing the style updates every layer that uses it. **Detach** keeps the values but removes the link.

## Variables
1. Open **Local variables** from the board menu or from **Design** with nothing selected.
2. Add a collection (for example **Colors**) and variables (color, number, string or boolean).
3. Add modes such as **Light** and **Dark** and set a value per mode.
4. Bind a variable to a fill, stroke or number field with the variable picker next to the field. Choose the mode for a frame in its **Design** panel.

## Good to know
- To use components and styles on other boards, publish them as a library. See [Share design libraries](/guide/boards/share-design-libraries).
- **Export → Design tokens** exports variables as CSS, Tailwind and W3C token JSON.
