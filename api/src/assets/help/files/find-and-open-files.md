---
title: Find, preview and download files
summary: Search and filter files by type, source and app, switch between list and grid, preview a file, keep your favorites close and archive or unarchive files.
order: 30
keywords: [search files, find document, preview, download, filter by source, where a file came from, word preview, excel preview, csv preview, favorite, star, recent files, archive file, archived files, unarchive]
permissions: [documents.documents.read, documents.documents.archive]
mcp_tools: [documents_documents_list, documents_documents_get, documents_documents_download_url, documents_documents_archive, documents_documents_unarchive, documents_recent_list, documents_favorites_list, documents_documents_favorite, documents_documents_unfavorite, documents_documents_preview, documents_documents_bulk, documents_categories_list, documents_categories_create, documents_categories_update, documents_categories_archive, documents_categories_restore]
related: [organize-files-in-folders, upload-files, share-a-file]
---

Files gives you a search, filters, two layouts and a page for the files you use most.

## Before you start
- You need permission to read documents. You only see files and folders your role and scope allow.

## Search and filter
1. Go to [Files](/files).
2. Type in **Search files…** to search across all folders.
3. Click **Filter** to narrow the list. Each filter you pick shows as a chip under the search; click its **×** to remove it, or **Clear all**.
   - **Type**: **PDF**, **Images**, **Documents**, **Spreadsheets**, **Presentations**, **Video**, **Audio**, **Archives** or **Text**.
   - **Source**: how the file arrived: **Uploaded**, **Client portal upload**, **Email**, **Generated** (for example proposal and invoice PDFs), **Imported from a link**, **External link**, **Scanned (OCR)** or **API or integration**.
   - **From app**: the app that created the file, such as **Proposals**, **Contracts**, **Billing & finance** (invoices), **CRM**, **Projects**, **Tasks**, **Client portal** or **Messages**. **Files (added here)** lists files added in Files itself.
   - **Archived**: see below.
4. A search or a Type, Source or From app filter looks in every folder, not only the open one.
5. Switch between **List view** and **Grid view** with the two buttons next to **Filter**. Grid view shows folders and files as tiles, with thumbnails for images and videos. Your choice is remembered.

The list has a **Source** column, and the file page shows the source under **Details**.

## Preview and download
1. Click a file to open its page. The preview is right on the page for:
   - images, PDFs, video and audio
   - text, Markdown, code (with colours) and CSV or TSV files (as a table, first 1,000 rows)
   - Word documents (.docx) and spreadsheets (.xlsx, .xls, .ods; one tab per sheet, first 1,000 rows), shown in your browser
   - PowerPoint and older Word files: click **Preview with Office Online**. Microsoft's free viewer then reads the file through a link that expires in a few minutes. This only works when the server can be reached from the internet.
   Other types, and very large files, show "No preview for this file type" or "This file is too large to preview": download them instead.
2. Click **Open** to view the file in a new browser tab, or **Download** to save it.
3. From the list, the **…** menu on a row has **Preview** and **Download**.

The file page also shows **Details**: file name, size, type, version, owner, folder, project, customer, retention policy and the records it is linked to. If you can edit the file, click its title to rename it.

## Favorites and recent files
1. Star a file with **Add to favorites** in the row's **…** menu, or with the star button on the file page.
2. Go to [Recent & favorites](/files/recent) to see your **Favorites** and the files you **Recently opened**.

## Archive and unarchive files
Archive a file you want to keep but no longer see in your folders. Archived files are never deleted automatically.
Archiving and unarchiving need permission to archive documents (`documents.documents.archive`).
1. Choose **Archive** in the row's **…** menu, or click **Archive** under **Details** on the file page. The file leaves the list.
2. To find archived files, click **Filter**, then **Archived** › **Archived** on [Files](/files). Open a folder first to see only that folder's archived files.
3. Choose **Unarchive** in the row's **…** menu, or click **Unarchive** on the file page. The file is back in its folder (Active, or Approved if it was approved).

Retention policies can also archive files automatically. Assistants and API clients use `documents_documents_archive` and
`documents_documents_unarchive`, and list archived files with `documents_documents_list` (status ARCHIVED).

## Good to know
- Download and preview links are short-lived and signed, so copying them to someone else does not work. To give someone access, share the file. See [Share a file](/guide/files/share-a-file).
