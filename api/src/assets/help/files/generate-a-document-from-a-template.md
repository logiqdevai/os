---
title: Generate a document from a template
summary: Turn a text file with {{placeholders}} into a document template, then fill in the fields to create new documents.
order: 70
keywords: [document template, mail merge, placeholders, fill template, statement of work, generate file]
permissions: [documents.templates.read, documents.templates.manage, documents.documents.create]
mcp_tools: [documents_templates_list, documents_templates_get, documents_templates_generate, documents_templates_create, documents_templates_update, documents_templates_archive, documents_templates_restore]
related: [create-folders-from-a-template, upload-files]
---

Document templates save you from copying and editing the same file again and again. A template is a text file (Markdown, plain text, HTML or CSV) with placeholders like `{{client_name}}`. When you generate a document, you fill in each placeholder and get a new file.

## Before you start
- To see templates you need permission to read document templates. To create or archive them you need permission to manage document templates. To generate a document you need permission to create documents.
- Upload the source file first. See [Upload files](/guide/files/upload-files).

## Prepare the source file
- Write each field as `{{field_name}}`.
- Give a field a default value with `{{field_name | default text}}`.

## Create a template
1. Go to [Templates](/files/templates) and open the **Document templates** tab.
2. Click **New document template**.
3. Under **Source document**, search for the uploaded file.
4. Enter a **Name** and, optionally, a **Description**.
5. Under **Save generated documents in**, pick a folder, or leave **Choose each time (top level)**.
6. Click **Create template**.

## Generate a document
1. On the **Document templates** tab, click **Generate** on a template.
2. Enter a **Document title** (or keep the suggested one with today's date).
3. Fill in the fields. Fields marked * are required.
4. If the template has no fixed folder, choose where to **Save in**.
5. Click **Generate**. The new document opens.

## Good to know
- The new document keeps the template's file type and works like any other file: versions, sharing, approvals and retention.
- The list shows how many fields each template has and how often it was used.
- To change a template, open its source with **Open source document** in the **…** menu and upload a new version.
- **Archive** stops a template from generating new documents. Documents already generated are kept. To use it again,
  pick **Archived** in the filter above the document templates and click **Restore** on its row.
