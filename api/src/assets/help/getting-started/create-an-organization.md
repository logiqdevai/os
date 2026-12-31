---
title: Create an organization
summary: Start a new, separate workspace for your business and become its owner.
order: 35
keywords: [new organization, new workspace, sign up, start, company, agency, owner, create workspace, copy organization, duplicate organization, clone organization, template organization]
permissions: [organizations.organization.copy]
related: [set-up-your-workspace, switch-organization-or-client-portal, manage-your-organizations, invite-members]
---

An organization is your business's workspace in Logiqdev OS. Everything in it (clients, projects, invoices, members) is separate from any other organization.

## Steps
1. Open the account menu from your avatar at the bottom of the rail and click **New organization**. You can also click **New organization** on [Organizations](/admin/organizations).
2. Enter the **Organization name**, for example `Acme Studio`.
3. Pick the **Country**. It is used for your default tax rates and you can change it later.
4. Click **Create**. The new organization opens on [Home](/home).

## Copy from an existing organization
Start with the setup of one of your organizations instead of an empty one, for example a second brand or a new country.

1. In the **New organization** form, turn on **Copy from an existing organization**.
2. In **Copy from**, pick the organization. Only organizations where you can copy are listed.
3. Under **What to copy**, tick what you want:
   - **Settings and branding**: profile, regional defaults, logos and colors, numbering, enabled modules, security policy, custom fields, tags and module settings.
   - **Branches, departments and teams**: the structure, without its members.
   - **Roles and permissions**: custom roles and your changes to the system roles.
   - **Members**: everyone is invited again by email and joins when they accept.
   - **CRM**: companies, contacts, pipelines and stages, lead sources, statuses and loss reasons.
   - **Projects and tasks**: project types and statuses, projects, milestones, tasks and task workflows.
   - **Templates**: proposal, contract, project, folder, notification and email templates.
   - **Docs and knowledge pages**: docs spaces and pages, and knowledge base articles.
   - **Automation rules**: rules and automation templates.
4. Click **Create and copy**. The copy runs in the background and the form shows its progress, then what was copied.
5. Click **Open organization** to go to the new organization.

Some choices suggest others they depend on, for example **Members** suggests **Roles and permissions**, so members get their role back.

If you just signed up and are not part of any organization yet, you see **You're not part of an organization yet** with a **Create organization** button. It opens the same form.

## Good to know
- You become the owner of the new organization, with full access.
- Your other organizations are not affected. Switch between them from the account menu.
- Next, follow [Set up your workspace](/guide/getting-started/set-up-your-workspace).
- A copy needs the permission to copy the organization (Owner and Admin roles have it) and access to each part you copy. Parts you cannot see are not offered.
- A copy never takes financial records, invoices, time entries, messages, tickets, files, the audit history, integrations or saved credentials.
- Copied automation rules arrive turned off. Review them and turn them on.
- What you copy replaces the matching defaults of the new organization, for example its default task statuses.
- Both organizations' audit logs record the copy.
- If your company already uses Logiqdev OS, do not create a new organization. Ask an administrator to invite you instead.
