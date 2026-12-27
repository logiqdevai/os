# Writing Guide articles

This folder is the product documentation of Logiqdev OS. One Markdown file per article, in a folder per category
(`_categories.json`). Files and folders starting with `_` are not articles. The same files feed:

- the public help center at `/guide` (the web app),
- the in-app AI assistant (tools `help_articles_search` / `help_articles_get`),
- MCP clients such as Claude and ChatGPT (the same tools, plus `guide://` resources),
- the downloadable Agent Skill and `llms.txt` (`GET /guide/skill.md`, `GET /guide/llms.txt`, `GET /guide/llms-full.txt`, and per page `GET /guide/:category/llms.txt` and `GET /guide/:category/:slug/llms.txt`, which the app domain also serves at any Guide page URL + `/llms.txt`).

Check your work with `npm run help:check` (from `api/`). It fails on unknown links, permission keys, MCP tools,
categories, related slugs and duplicate slugs. Run `npm run help:app-map` first when app navigation or routes changed.

## File format

```markdown
---
title: Issue an invoice to a lead
summary: Convert the lead to a contact and company, then invoice the company.
order: 20
keywords: [bill, charge, prospect, invoice lead]
permissions: [crm.leads.convert, finance.invoices.create]
mcp_tools: [crm_leads_convert, finance_invoices_create]
related: [convert-a-lead, create-an-invoice]
---

Short intro: what this does and when to use it (1–3 sentences).

## Before you start
- What must exist first, and the permission names in plain words.

## Steps
1. Go to [Leads](/crm/leads) and open the lead.
2. Click **Convert**. ...

## Good to know
- Edge cases, limits, what happens next.
```

Frontmatter (one line per key; lists in `[a, b]` form):

| key | required | meaning |
| -- | -- | -- |
| `title` | yes | Task-shaped, starts with a verb when it's a how-to ("Create an invoice"). |
| `summary` | yes | One sentence, shown in lists and search results. |
| `order` | no | Sort order inside the category (default 100). |
| `keywords` | no | Synonyms users might type ("bill" for invoice). |
| `permissions` | no | Permission keys the steps need (from `api/prisma/seed/permission-catalog.ts`). |
| `mcp_tools` | no | MCP tools that do the same thing (from `api/src/**/*.mcp.ts`), so agents can act instead of explaining. |
| `related` | no | Slugs of related articles (any category). |

The slug is the file name without `.md`; slugs are unique across all categories.

## Writing rules

- Write for the person using the app, not for developers. Plain words, short sentences, active voice.
- Use real screen names and button labels exactly as the app shows them, in **bold**.
- Link every screen you mention with a root-relative app link: `[Invoices](/billing/invoices)`. Only routes that exist
  in `_app-map.json` are allowed. Use list pages, not detail pages with ids (write "open the invoice" instead).
- Link other articles as `[Create an invoice](/guide/billing/create-an-invoice)`.
- Say which permission is needed in plain words ("You need permission to create invoices") and list the key in frontmatter.
- Cross-module flows (lead → company → invoice) are the most valuable articles. Write them as recipes.
- Never invent features. If you are not sure a button exists, check the page in `app/src/pages/**` first.
- No screenshots or HTML. Markdown only: headings (##, ###), lists, **bold**, `code`, links, tables, > notes.
