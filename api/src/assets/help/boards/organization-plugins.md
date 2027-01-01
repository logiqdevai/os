---
title: Add and run organization plugins
summary: Save scripts as plugins with simple inputs, so everyone in the organization can run them from the Plugins menu or the tool bar.
order: 63
keywords: [plugin, plugins, widget, custom tool, canvas tool, starter plugin, sticky grid, rename layers, color palette, extensions]
permissions: [boards.libraries.manage, boards.scripts.run, boards.boards.update, boards.boards.read]
mcp_tools: [boards_plugins_list, boards_plugin_run, boards_plugin_upsert, boards_plugin_delete, boards_plugins_get, boards_plugin_starters_list]
related: [plugin-api-scripts, edit-a-board-together]
---

A plugin is a saved [Figma Plugin API script](/guide/boards/plugin-api-scripts) with a name, an icon and a few inputs (text, number, on/off, color or a list). Members run plugins without writing code, and without the permission to run scripts.

## Before you start
- To add, change or delete plugins you need permission to manage libraries **and** permission to run scripts.
- To run a plugin you need permission to edit boards and the **Can edit** role on the board.

## Add a plugin
1. Go to [Boards settings](/boards/settings) and open **Plugins**.
2. To start from an example, click **Add from starters** and pick one:
   - **Grid of stickies from lines**: every line you paste becomes a sticky note, in a grid inside a section.
   - **Rename layers by pattern**: renames the selected layers with a pattern such as `Card {nn}`.
   - **Color palette from variables**: draws a swatch with name and hex value for every color variable.
3. Or click **New plugin** and fill in the name, description, icon, where it shows (**Plugins menu** or **Tool bar**), its inputs and the code.
4. Click **Save**. The plugin is available on every board of the organization.

## Run a plugin
1. Open a board from [Boards](/boards) and select layers if the plugin works on a selection.
2. Open **Plugins** in the board menu and choose the plugin, or click its icon in the tool bar.
3. Fill in the inputs and click **Run**. The changes appear for everyone on the board.

## Inputs
| Type | What members fill in |
| -- | -- |
| Text | Any text (the plugin reads it from `inputs.<key>`) |
| Number | A number |
| On/off | A switch (`true` or `false`) |
| Color | A hex color such as `#3B82F6` |
| List | One of the options you define |

Each input can have a default value. Values are checked before the plugin runs.

## Good to know
- Plugins run in the same sandbox as scripts: no internet, 10 seconds, 256 MB.
- Changing a plugin's code or inputs raises its version number. Turn a plugin off to hide it from the editor without deleting it.
- Members don't see plugin code; managers do.
- Creating, changing, deleting and running plugins are recorded in the audit log.
