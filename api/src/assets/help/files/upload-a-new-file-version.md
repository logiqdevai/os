---
title: Upload a new version of a file
summary: Replace a file with a newer version while keeping every older version, and restore an old one if needed.
order: 40
keywords: [version history, replace file, update file, previous version, rollback, revert]
permissions: [documents.documents.update]
mcp_tools: [documents_versions_list, documents_documents_download_url, documents_versions_restore]
related: [upload-files, request-a-file-approval, find-and-open-files]
---

Every file keeps its full version history. Uploading a new version makes it the current one; older versions stay available to download or restore.

## Before you start
- You need permission to update documents.

## Upload a new version
1. Go to [Files](/files) and open the file.
2. On the **Versions** tab, click **Upload new version**.
3. Drop one file on the dialog or **browse** for it.
4. Click **Upload**. The new file becomes the current version.

## Download or restore an older version
1. Open the file and go to the **Versions** tab. Each row shows the version number, file name, size, author and date. The current one is marked **Current**.
2. Click **Download** on a row to get that version.
3. Click **Restore** on an older version to make it current again.

## Good to know
- A new upload supersedes any approval that is still pending on the previous version. Approvers then need a new request. See [Request approval for a file](/guide/files/request-a-file-approval).
- A version marked **Infected** failed the virus scan.
- Files in the trash cannot get new versions until they are restored.
