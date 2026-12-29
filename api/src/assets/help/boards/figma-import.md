---
title: Import a Figma file by link
summary: Paste a figma.com link to turn a Figma file, page or frame into an editable board, using your organization's Figma connection.
order: 61
keywords: [figma, figma link, figma url, design file, import figma, figma api, personal access token, node-id, frame link]
permissions: [boards.boards.create, boards.boards.update]
mcp_tools: [boards_figma_import, boards_import_create, boards_figma_status]
related: [import-and-export-boards, create-a-board, plugin-api-scripts]
---

Paste the link of a Figma file and Boards copies it into a board you can edit: pages, frames with auto layout, shapes, text, images and vector icons. You don't need to download a `.fig` file first.

## Before you start
- An admin must connect Figma once for the organization: in [Integrations](/admin/integrations), connect **Figma** with a personal access token that has the **File content: read** scope. Until then the import says "Connect Figma in Admin → Integrations".
- The account that owns the token must be able to open the file in Figma.
- You need permission to create boards. To import into a board that already exists, you also need the **Can edit** role on it (and permission to edit boards).

## Steps
1. In Figma, copy the file's link (**Share** → **Copy link**). To import only one frame or page, right-click it and choose **Copy link to selection**.
2. In [Boards](/boards), click **New board**, then **Import from Figma**. To add the file to the board you have open, open the board menu and choose **Import** → **From Figma…** instead.
3. Paste the link, optionally change the title, and click **Import**.
4. When the import finishes, the board opens. Each Figma page becomes a page of the board. In an existing board, the pages are added with the file name in front, such as "Website / Home".

## What is kept
| In Figma | On the board |
| -- | -- |
| Pages | Pages |
| Frames, groups, components, component sets, instances | Frames, with auto layout (direction, gap, padding, alignment, hug / fill / fixed sizing) |
| Sections | Sections |
| Rectangles, ellipses | Shapes |
| Text | Text with font, size, weight, line height, letter spacing, alignment, colors and mixed styles |
| Vectors, boolean operations, stars, lines, polygons | Vector shapes from Figma's SVG export |
| Fills, strokes, shadows, blurs, corner radius, opacity, hidden layers | The same properties |
| Image fills | Images, stored with the board |

## Good to know
- Components and instances arrive as plain frames: the link between an instance and its main component is not kept.
- Fonts the board cannot load are replaced with Inter. The import report lists them.
- Very large files are cut: at most 20,000 layers, 300 images and 600 vector layers. The report says what was skipped.
- Every import is listed with its fidelity report (pages, layers, unsupported layer types, replaced fonts) in your import history, and recorded in the audit log.
- Boards only reads from Figma. Nothing is changed in your Figma file.
- To bring in a downloaded `.fig` file instead, see [Import and export boards](/guide/boards/import-and-export-boards).
