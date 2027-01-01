---
title: Upload files
summary: Add one or many files to Files by drag and drop, into the top level or a folder, each with its own title.
order: 10
keywords: [add file, upload document, drag and drop, attach, import file, file title, rename on upload]
permissions: [documents.documents.create]
mcp_tools: [documents_documents_list, documents_documents_get, documents_settings_get, documents_settings_update]
related: [organize-files-in-folders, upload-a-new-file-version, find-and-open-files]
---

Upload files to keep them in one place for your team. You can upload up to 20 files at a time, and each one shows its own progress bar.

## Before you start
- You need permission to create documents.
- Size and file type limits come from your organization's settings. A file that breaks a limit shows an error on its row in the upload dialog.

## Steps
1. Go to [Files](/files). To upload into a folder, open that folder first in the folder tree on the left (on a phone, tap **Folders**).
2. Click **Upload**. You can also use the **Upload** button in the app's top bar, or go straight to [Upload](/files/upload).
3. Drop files on the dialog, or click it to **browse** and choose files. You can also drag files from your computer straight onto the Files page: the dialog opens with them.
4. Each file gets a title box, filled in with its file name without the extension. Change it to the name people should see in the list. The original file name stays under the title and is kept for downloads.
5. Remove a file you added by mistake with the **X** on its row.
6. Click **Upload** (or **Upload 3 files** when there are several).

When every file is uploaded, the dialog closes by itself and the files appear in the list.

## Good to know
- If some files fail, the dialog stays open with the error on each failed row. Click **Upload** again to retry only those files.
- You cannot close the dialog while an upload is running.
- You can rename a file later by clicking its title on the file page.
- Assistants and API clients set the title with the `title` field of `POST /files/upload`.
- Uploading a file to replace an existing one? Use **Upload new version** on the file instead, so its history is kept. See [Upload a new version of a file](/guide/files/upload-a-new-file-version).
