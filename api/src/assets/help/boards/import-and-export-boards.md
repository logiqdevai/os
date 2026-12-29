---
title: Import and export boards
summary: Bring in Figma, Sketch, draw.io, Excalidraw, Pencil, SVG, CSV and Mermaid files, and export boards as images, PDF, PowerPoint, Figma, draw.io, HTML, code or design tokens.
order: 60
keywords: [figma, fig file, sketch, drawio, diagrams.net, excalidraw, pen, svg, png, jpg, webp, pdf, pptx, powerpoint, slides, html, jsx, tailwind, tokens, csv, mermaid, download, upload, export, import]
permissions: [boards.boards.create, boards.boards.export]
mcp_tools: [boards_import_create, boards_export_create, boards_transfers_list]
related: [create-a-board]
---

Boards open files from other design and diagram tools, and export to the formats your team needs: images and PDFs to share, PowerPoint for meetings, `.fig` and draw.io to keep working elsewhere, and HTML, code or design tokens for developers.

## Import
1. To create a new board from a file, click **New board** in [Boards](/boards), then **Import file**.
2. To add a file to the board you have open, open the board menu and choose **Import** → **From a file…**.

| File | Becomes | Can be added to an open board |
| -- | -- | -- |
| Figma `.fig` | A design board with all pages | No, always a new board |
| Sketch `.sketch` | A design board with pages and artboards | No, always a new board |
| Pencil / OpenPencil `.pen` | A design board | No, always a new board |
| draw.io / diagrams.net `.drawio` (or `.xml`) | A diagram board, one page per diagram page | No, always a new board |
| Excalidraw `.excalidraw` | A whiteboard with shapes, text, arrows, drawings and frames | Yes, below what is already there |
| SVG | Editable vectors | Yes |
| Mermaid `.mmd` | A diagram drawn from the code | Yes |
| CSV | One sticky note per row | Yes |

After an import, the job's report lists what was imported and anything skipped or simplified. For example, Excalidraw images are skipped and hatched fills become solid.

## Export
1. Open the board and open the board menu.
2. Choose **Export**, then pick a format. The file downloads.

| Format | What you get |
| -- | -- |
| PNG, JPG, WebP | An image of the page, a frame or a layer. Choose a size from 0.5× to 4×. |
| SVG | A vector image of the page, a frame or a layer. |
| PDF | One PDF page per top-level frame, across every page of the board. You can also export a single page or frame. |
| PowerPoint (PPTX) | One slide per top-level frame. Frames sized 1920 × 1080 (like the **Slide deck** template) make the best slides. |
| Figma `.fig` | The whole board, to open in Figma or another `.fig` editor. |
| draw.io | The board as a draw.io diagram, to keep editing in diagrams.net. |
| HTML | The page or frame as a web page. |
| Code (JSX) | React JSX with Tailwind classes for a page, frame or layer. |
| Design tokens (JSON) | The board's colour and number variables as W3C design tokens. Needs a board with variables, such as one made from the **Design system starter** template. |

## Good to know
- Exporting needs permission to export boards. Viewers can export only when the owner turns on **Viewers can export**.
- Images, SVG, HTML and code of the whole board show its first page. Pick a page or frame to export something else.
- A CSV becomes one sticky note per row. Use a `text` column, and optionally a `color` column (yellow, blue, green, pink, orange, purple, gray).
- Files can be up to 50 MB.
- Imports and exports are recorded in the audit log.
