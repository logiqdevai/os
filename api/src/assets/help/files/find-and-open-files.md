---
title: Find, preview and download files
summary: Search and filter files, switch between list and grid, preview a file, keep your favorites close and archive or unarchive files.
order: 30
keywords: [search files, find document, preview, download, favorite, star, recent files, archive file, archived files, unarchive]
permissions: [documents.documents.read, documents.documents.archive]
mcp_tools: [documents_documents_list, documents_documents_get, documents_documents_download_url, documents_documents_archive, documents_documents_unarchive]
related: [organize-files-in-folders, upload-files, share-a-file]
---

Files gives you a search, a type filter, two layouts and a page for the files you use most.

## Before you start
- You need permission to read documents. You only see files and folders your role and scope allow.

## Search and filter
1. Go to [Files](/files).
2. Type in **Search files…** to search across all folders.
3. Use the type filter (**All types**, **PDF**, **Images**, **Documents**, **Spreadsheets**, **Presentations**, **Video**, **Audio**, **Archives**, **Text**) to narrow the list.
4. Switch between **List view** and **Grid view** with the two buttons next to the filter. Grid view shows image thumbnails. Your choice is remembered.

## Preview and download
1. Click a file to open its page. Images, PDFs and text or Markdown files show a preview right on the page. Other types show "No preview for this file type".
2. Click **Open** to view the file in a new browser tab, or **Download** to save it.
3. From the list, the **…** menu on a row also has **Open** and **Download**.

The file page also shows **Details**: file name, size, type, version, owner, folder, project, customer, retention policy and the records it is linked to. If you can edit the file, click its title to rename it.

## Favorites and recent files
1. Star a file with **Add to favorites** in the row's **…** menu, or with the star button on the file page.
2. Go to [Recent & favorites](/files/recent) to see your **Favorites** and the files you **Recently opened**.

## Archive and unarchive files
Archive a file you want to keep but no longer see in your folders. Archived files are never deleted automatically.
Archiving and unarchiving need permission to archive documents (`documents.documents.archive`).
1. Choose **Archive** in the row's **…** menu, or click **Archive** under **Details** on the file page. The file leaves the list.
2. To find archived files, pick **Archived** in the filter next to the type filter on [Files](/files). Open a folder first to see only that folder's archived files.
3. Choose **Unarchive** in the row's **…** menu, or click **Unarchive** on the file page. The file is back in its folder (Active, or Approved if it was approved).

Retention policies can also archive files automatically. Assistants and API clients use `documents_documents_archive` and
`documents_documents_unarchive`, and list archived files with `documents_documents_list` (status ARCHIVED).

## Good to know
- Download and preview links are short-lived and signed, so copying them to someone else does not work. To give someone access, share the file. See [Share a file](/guide/files/share-a-file).
