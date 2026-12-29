---
title: Run a Figma Plugin API script on a board
summary: Automate design changes with JavaScript that uses the Figma Plugin API, in a safe sandbox.
order: 62
keywords: [script, javascript, plugin api, figma api, automation, code, run script, batch edit, console]
permissions: [boards.scripts.run, boards.boards.update]
mcp_tools: [boards_script_run]
related: [organization-plugins, edit-a-board-together, figma-import]
---

Scripts change a board with code, the same way a Figma plugin does: `figma.createFrame()`, `figma.currentPage.children`, `node.fills = […]` and so on. Use them for repetitive work, such as renaming 200 layers or laying out a grid.

## Before you start
- Running scripts is a sensitive permission. Your role must include permission to run scripts. Designers and admins have it by default.
- You need the **Can edit** role on the board.

## Steps
1. Open the board from [Boards](/boards).
2. Open **Plugins** in the board menu and choose **Run script…**.
3. Write or paste your script. For example:

   ```js
   await figma.loadFontAsync({ family: 'Inter', style: 'Regular' })
   const frame = figma.createFrame()
   frame.name = 'Card'
   frame.resize(320, 200)
   const label = figma.createText()
   frame.appendChild(label)
   label.characters = 'Hello'
   frame.id
   ```

4. Click **Run**. Everyone on the board sees the changes right away. The panel shows what `console.log` printed, the result (the last line of the script), how many layers changed and how long it took.

## What a script can use
- `figma`: the Figma Plugin API over this board (pages, layers, styles, variables, images already on the board).
- `selection`: the ids of the layers you had selected, also available as `figma.currentPage.selection`.
- `inputs`: values passed with the run (plugins use these).
- `console.log`, and `setTimeout` for short waits.

## Good to know
- Scripts run in an isolated sandbox: no internet access, no access to the server, other boards or your account. `fetch`, `require`, `process` and `figma.createImageAsync` with a URL are not available.
- A run stops after 10 seconds or 256 MB of memory. Output is capped at 200 lines.
- If the script throws an error, nothing on the board changes. The error shows the line number.
- Before using a font in text, load it with `figma.loadFontAsync`, as in Figma.
- Every run is recorded in the audit log, with the code (or only a fingerprint of it when it is longer than 2 KB).
- Scripts you run often can be saved as [organization plugins](/guide/boards/organization-plugins).
