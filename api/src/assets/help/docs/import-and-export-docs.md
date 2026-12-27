---
title: Import or export pages (Markdown and Notion)
summary: Bring in Markdown files or a Notion export as pages, and download pages or a whole space as Markdown.
order: 70
keywords: [import, export, notion, markdown, md, zip, migrate, backup, download]
permissions: [docs.pages.import, docs.pages.create, docs.pages.export]
related: [create-a-docs-space, use-docs-templates]
---

Move existing documentation into Docs, or take a copy out. Imports accept one `.md` file or a `.zip` of them; folders
become parent pages. Exports give you a ZIP with one `.md` file per page.

## Before you start
- Importing needs permission to import and create pages (`docs.pages.import`, `docs.pages.create`) and **Can edit** access to the space.
- Exporting needs permission to export pages (`docs.pages.export`). Exports are logged.

## Import
1. Open the space, then its **⋯** menu, and choose **Import Markdown or Notion**. New pages go to the top level of the space.
   To import under an existing page instead, open that page's **⋯** menu and choose the same option.
2. Click **Choose a .md or .zip file** and pick your file (up to 100 MB, at most 500 pages).
3. Click **Import**. When it is done you see how many pages were created, plus any warnings.
4. Click **Open first page** to check the result.

### Bring pages from Notion
1. In Notion, open the page and choose **••• → Export**, format **Markdown & CSV**, with sub-pages and files.
2. Upload the `.zip` as above. Images, sub-pages and links between pages come along. Notion databases come in as pages.

## Export
1. Open a page or a space and choose **Export as Markdown** from its **⋯** menu.
2. Under **What to export**, choose **This page only**, **This page and its sub-pages** or **The whole space** (from a space, only the whole space is offered).
3. Click **Download ZIP**.

## Good to know
- Only pages you can open are included in an export.
- Each exported file has the page title, type and status at the top.
