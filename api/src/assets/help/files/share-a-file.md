---
title: Share a file
summary: Share a file with a member, an external email or anyone with a link, with an expiry date and optional password.
order: 50
keywords: [share link, public link, send file, external share, password protect, revoke access, expire link]
permissions: [documents.documents.share]
mcp_tools: [documents_documents_share, documents_shares_list, documents_shares_revoke, documents_share_recipients_search, documents_shares_update]
related: [find-and-open-files, request-a-file-approval, store-credentials-in-the-vault]
---

Share a file with a colleague, or send a secure link to someone outside your organization. Every open of a link is counted and recorded.

## Before you start
- You need permission to share documents.
- The file must not be in the trash.

## Steps
1. Go to [Files](/files) and open the file.
2. Open the **Shares** tab and click **Share**.
3. Under **Share with**, choose:
   - **Anyone with the link** — a public link that works without signing in.
   - **External person (email)** — a link for one person outside your organization.
   - **A member** — someone in your organization. Pick them under **Member**.
4. Choose a **Permission**. Links and external people get **Can view**. Members can also get **Can comment**, **Can edit** or **Can manage**.
5. Optionally set **Expires** (the link stops working after that day) and, for links and external people, a **Password (optional)** of at least 6 characters.
6. Turn **Allow download** off if the person should only view the file.
7. Click **Share**.
8. For a link, copy it with **Copy link** right away. **The link is shown only once.** Click **Done**.

## What the recipient sees
The link opens a public page with your organization's name and the file title. If you set a password, they enter it first and click **Open**. They can then **View** the file and, if allowed, **Download** it. An expired or revoked link shows "This link is not available".

## See and revoke shares
- The **Shares** tab on a file lists every share with its access level, number of opens, expiry and status (**Active**, **Expired** or **Revoked**). Click **Revoke** to end one.
- [Shared](/files/shared) has three tabs: **Shared with me**, **All shares** (every share you can see) and **Links**. You can **Revoke** active shares from **All shares** and **Links**.

## Good to know
- Revoking takes effect immediately.
- Moving a file to the trash stops its shares from working.
- Lost a link? You cannot see it again. Revoke it and create a new share.
- If your organization watermarks customer-facing files (the `watermark_customer_documents` file setting), new links and
  external shares are watermarked.
  PDFs and PNG or JPEG images then open as a PDF stamped with your organization, the recipient and the date. Other file
  types cannot be opened through a watermarked link; the share page shows them without **View** or **Download**. API
  clients can set `watermark` on a share to turn it on or off. The same setting, or a file's own watermark flag, also
  watermarks files your clients download from the Customer Portal, stamped with the client's email address; file types
  that can't be watermarked can't be downloaded there.
