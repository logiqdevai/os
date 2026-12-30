---
title: Connect email (Resend, SendGrid or SMTP)
summary: Send invitations, proposals, contracts, notifications, support replies and campaigns from your own address through Resend, SendGrid or your mail server.
order: 20
keywords: [email, smtp, resend, sendgrid, twilio sendgrid, sender, from address, mail server, gmail, google workspace, microsoft 365, outlook, ses, mailgun, emails not sending]
permissions: [organizations.integrations.read, organizations.integrations.manage]
related: [manage-an-integration, connect-a-support-email-address, connect-sms, set-organization-notification-settings, set-up-your-workspace]
---

Every email your organization sends (invitations, proposals, contracts, notifications and campaigns without their own sender) goes through your email connection, from your own address.

Choose one:

| | Resend | SendGrid | SMTP |
| -- | -- | -- | -- |
| What it is | Email service with an API | Twilio SendGrid email API | Your own mail server (Google Workspace, Microsoft 365, Mailgun, Amazon SES…) |
| Delivery tracking | Yes | Sent only | No |
| Sending domains | Managed in Resend | Authenticated in SendGrid | Not needed |
| Receiving support email | Inbound webhook | Inbound Parse | — |

## Before you start
You need permission to manage integrations.

## Connect Resend
1. In Resend, create an API key (starts with `re_`) and verify your sending domain.
2. Go to [Integrations](/admin/integrations), pick the **Email** tab, and click **Connect** on **Resend**.
3. Enter a **Name**, the **API key** and, optionally, the **Webhook signing secret** (`whsec_…`).
4. Enter the **From address**, for example `Agency <hello@agency.com>`.
5. Leave **Use as the default Email connection** as it is (your first Email connection always becomes the default; if you already have one, turn it on only to replace it) and click **Connect & verify**.
6. Open the new connection and copy the **Webhook URL**. Paste it in the Resend dashboard so delivery events come back to Logiqdev OS.

## Connect SendGrid
1. In SendGrid, create an API key (starts with `SG.`) with **Mail Send** access, and authenticate your domain under **Settings → Sender Authentication**.
2. Go to [Integrations](/admin/integrations), pick the **Email** tab, and click **Connect** on **SendGrid**.
3. Enter a **Name**, the **API key** and the **From address**, for example `Agency <hello@agency.com>`. It must be a verified sender or on the authenticated domain.
4. Leave **Use as the default Email connection** as it is (your first Email connection always becomes the default; if you already have one, turn it on only to replace it) and click **Connect & verify**. Logiqdev OS checks that the key can send email.

To receive support email through SendGrid, see [Connect a support email address](/guide/support/connect-a-support-email-address).

## Connect SMTP
1. Go to [Integrations](/admin/integrations), pick the **Email** tab, and click **Connect** on **SMTP**.
2. Enter the **Host** (for example `smtp.example.com`), **Port** and **Security**: **STARTTLS** for port 587, **TLS** for port 465.
3. Enter the **Username** and **Password**. For Google or Microsoft accounts, use an app password.
4. Enter the **From address**.
5. Leave **Use as the default Email connection** as it is (your first Email connection always becomes the default; if you already have one, turn it on only to replace it) and click **Connect & verify**. Logiqdev OS tries to log in to the server.

## Good to know
- If no email connection is active, emails are not sent. Notification emails show as skipped with **No provider connected** in the [Delivery log](/notifications/admin/log).
- Password-reset emails are sent by Logiqdev OS itself and do not need your connection.
