---
title: Inspect and hand off designs
summary: Read measurements, colors and CSS, Tailwind or JSX code for any layer, and mark frames ready for development linked to a task.
order: 49
keywords: [inspect, dev mode, handoff, developer, css, tailwind, jsx, code, ready for dev, status, task, measurements]
permissions: [boards.boards.read, boards.boards.update]
mcp_tools: [boards_code_get, boards_frames_status_list, boards_frame_status_set]
related: [prototype-and-present, review-designs]
---

**Inspect** shows what developers need, and frame statuses track what is ready to build.

## Steps
1. Select a layer and open **Inspect** in the right panel.
2. Read size, position, spacing, typography and colors (with variable names when bound).
3. Choose **CSS**, **Tailwind**, **JSX** or **HTML** and click copy.
4. On a top-level frame, set the status: **Draft**, **In review**, **Ready for dev** or **Done**, and link a task from your projects.

## Good to know
- Setting a status needs the **Can edit** role.
- If a frame marked **Ready for dev** is changed later, it shows **Changed after ready** so developers know to look again.
- The board owner is notified when a frame becomes ready for development.
- Assistants and the API generate whole components with `boards_code_get`: React (with CSS or Tailwind), Vue, Svelte or HTML. A Svelte component comes as a `.svelte` file with the stylesheet it imports.
