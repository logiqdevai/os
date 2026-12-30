# Market alternatives and what they would cost

> This is a business note, not a product spec. Prices were found by web search on 2026-12-30. They are USD list prices **per month with yearly billing**, before tax. Most numbers come from third-party pricing guides, so check the vendors' own pages before you rely on one. Where sources disagreed, the note says so.

## Summary

The system replaces **26 kinds of apps** (52 well-known products, two per kind). For each kind, one product and plan was priced (the "Priced plan" column).

| | 5-person team | 10-person team |
|---|---|---|
| **Everything below, per month** | **≈ $1,626** | **≈ $2,473** |
| Everything below, per year | ≈ $19,500 | ≈ $29,700 |
| Without the two planned-only kinds (AI meeting notes, recruiting), per month | ≈ $1,287 | ≈ $2,094 |
| Without them, per year | ≈ $15,400 | ≈ $25,100 |

These totals are **conservative**:

* They count seats only for the people who would really use each tool. For example, 2 sales seats for the CRM, 1–2 designer seats for Figma, and 2–3 agent seats for support. If every person got a seat in every tool, the totals would be much higher.
* They leave out usage fees:
  * AI resolutions in Intercom ($0.99 each);
  * e-signature envelope caps;
  * payment card fees;
  * Harvest usage fees;
  * extra email contacts;
  * add-ons such as AI credits.
* They assume yearly billing. Monthly billing is usually 15–25% more.

## Full table

**Status:**

* **built** — the module exists today.
* **partly** — some of it exists, the rest is specced.
* **planned** — spec only.

| # | What it does | Our module (status) | Famous alternatives | Priced plan (yearly billing) | Price | Seats (5 / 10) | 5-person / mo | 10-person / mo |
|---|---|---|---|---|---|---|---|---|
| 1 | Team chat | 12 Messaging (built) | Slack, Microsoft Teams | Slack Pro | $7.25 / user | 5 / 10 | $36.25 | $72.50 |
| 2 | Voice and video calls | 12 §44 (partly) | Zoom, Google Meet | Zoom Pro | $14.16 / host | 2 / 4 hosts | $28.32 | $56.64 |
| 3 | AI meeting notes and summaries | 12 §44.3–44.4 (planned) | Otter.ai, Fireflies.ai | Otter.ai Business | $19.99 / user | 2 / 4 | $39.98 | $79.96 |
| 4 | Voice messages and push-to-talk | 12 §45 (partly) | Zello, Voxer | Zello Core (Voxer Business needs 20 users minimum) | $6.80 / user | 5 / 10 | $34.00 | $68.00 |
| 5 | Task tracking | 06 Tasks (built) | Linear, Asana | Linear Basic | $10 / user | 5 / 10 | $50.00 | $100.00 |
| 6 | Project management | 05 Projects (built) | monday.com, Basecamp | monday.com Standard (3-seat minimum) | $12 / seat | 5 / 10 | $60.00 | $120.00 |
| 7 | CRM and sales pipeline | 02 CRM (built) | HubSpot, Salesforce | HubSpot Sales Hub Starter | $9 / seat (sources range $7–$20) | 2 / 3 | $18.00 | $27.00 |
| 8 | Proposals and quotes | 03 Proposals (built) | PandaDoc, Proposify | PandaDoc Starter (max 2 seats) for 5 people; Business for 10 | $19 / $49 per user | 2 / 3 | $38.00 | $147.00 |
| 9 | Contracts and e-signature | 04 Contracts (built) | DocuSign, Adobe Acrobat Sign | DocuSign Standard (100 envelopes / user / year) | $30 / user | 1 / 2 | $30.00 | $60.00 |
| 10 | Client portal | 07 Customer Portal (built) | Copilot, SuiteDash | Copilot Starter (50 clients) / Professional (500 clients) | $39 / $149 flat | — | $39.00 | $149.00 |
| 11 | Invoices and subscriptions | 08 Finance (built) | FreshBooks, Chargebee | FreshBooks Plus + $11 per extra team member | $43 + $11 / extra | 1 / 2 | $43.00 | $54.00 |
| 12 | Bookkeeping and expenses | 09 Income & Expense (built) | QuickBooks, Xero | QuickBooks Online Essentials (3 users) | $85 flat | — | $85.00 | $85.00 |
| 13 | HR (people, leave, attendance) | 10 Employees (built) | BambooHR, Personio | BambooHR Core (flat fee up to 25 employees) | $250 flat | — | $250.00 | $250.00 |
| 14 | Email and SMS campaigns | 11 Communication Center (built) | Mailchimp, Brevo | Mailchimp Standard, 1,500 contacts | ≈ $45 flat | — | $45.00 | $45.00 |
| 15 | Support inbox and tickets | 13 Support (built) | Intercom, Zendesk | Intercom Essential (+ $0.99 per AI resolution, not counted) | $29 / seat | 2 / 3 | $58.00 | $87.00 |
| 16 | Help center and knowledge base | 13 §6, §15 (partly) | GitBook, Document360 | GitBook Premium ($65 per site + $12 per user). Document360 is quote-only | $65 + $12 / user | 2 / 3 | $89.00 | $101.00 |
| 17 | Wiki and internal docs | 15 Business Docs (built) | Notion, Confluence | Notion Plus | $10 / member | 5 / 10 | $50.00 | $100.00 |
| 18 | Forms | 15 §5 (built) | Typeform, Google Forms | Typeform Basic (1 user) / Plus (3 users) | $28 / $56 flat | — | $28.00 | $56.00 |
| 19 | File storage and sharing | 17 Documents (built) | Dropbox, Google Drive | Dropbox Business Standard (3-user minimum; sources range $14–$18) | $18 / user | 5 / 10 | $90.00 | $180.00 |
| 20 | Password and credential vault | 17 §12 (built) | 1Password, Bitwarden | 1Password Teams Starter Pack (up to 10 users) | $24.95 flat | — | $24.95 | $24.95 |
| 21 | Time tracking and timesheets | 18 Time Tracking (built) | Harvest, Toggl Track | Harvest Teams (+ usage fees, not counted) | $9 / seat | 5 / 10 | $45.00 | $90.00 |
| 22 | Booking links and scheduling | 19 Calendar (built) | Calendly, Cal.com | Calendly Standard | $10 / seat | 2 / 4 | $20.00 | $40.00 |
| 23 | Workflow automation | 20 Automation (built) | Zapier, Make | Zapier Team (25 users) | $69 flat | — | $69.00 | $69.00 |
| 24 | Whiteboards and diagrams | 21 Boards (built) | Miro, Lucidchart | Miro Starter | $8 / member | 5 / 10 | $40.00 | $80.00 |
| 25 | UI design | 21 Boards (built) | Figma, Sketch | Figma Professional, Full seat | $16 / seat | 1 / 2 | $16.00 | $32.00 |
| 26 | Hiring and applicant tracking | 22 Recruitment (planned) | Greenhouse, Workable | Workable Standard (Greenhouse is quote-only, about $6,000+ a year) | $299 flat | — | $299.00 | $299.00 |
| | **Total** | | | | | | **$1,625.50** | **$2,473.05** |

## Prices of the second alternative in each row

| # | Alternative | Price found (yearly billing) |
|---|---|---|
| 1 | Microsoft Teams Essentials | $4 / user |
| 2 | Google Meet (Google Workspace Business Starter) | $7 / user (includes Gmail and Drive) |
| 3 | Fireflies.ai Business | $19 / seat |
| 4 | Voxer Business | $6 / user, 20-user minimum |
| 5 | Asana Starter | $10.99 / user |
| 6 | Basecamp | Sources disagree: flat $79 (Pro) or $299 (Pro Unlimited) per month |
| 7 | Salesforce Starter Suite | $25 / user |
| 8 | Proposify Team | ≈ $49 / user (one older page says $41) |
| 9 | Adobe Acrobat for teams (Pro, with Sign) | $23.99 / user |
| 10 | SuiteDash Start / Thrive | ≈ $15 / $40 flat (unlimited users) |
| 11 | Chargebee Performance | $599 flat (up to $100K monthly recurring revenue) |
| 12 | Xero Growing | $59 flat, unlimited users ($55 before Oct 2026) |
| 13 | Personio | Quote-only; estimates about €5–€20 per employee |
| 14 | Brevo Starter / Standard | From $9 / $18, priced by emails sent |
| 15 | Zendesk Suite Team | $55 / agent |
| 16 | Document360 | Quote-only |
| 17 | Confluence Standard | ≈ $7.15 / user |
| 18 | Google Forms | Included with Google Workspace |
| 19 | Google Workspace Business Standard (Drive) | $14 / user (includes Gmail and Meet) |
| 20 | Bitwarden Teams | $4 / user |
| 21 | Toggl Track Starter | $9 / user |
| 22 | Cal.com Teams | $12 / seat |
| 23 | Make Teams | ≈ $29–$38 flat |
| 24 | Lucidchart Team | $10 / user (3-user minimum) |
| 25 | Sketch Standard | $12 / editor |
| 26 | Greenhouse | Quote-only, about $6,000+ a year for small companies |

## Notes

* **What we still pay for:** our system itself uses Stripe / Viva Wallet (payments), Elorus (legal invoicing and myDATA), OpenAI or Anthropic (AI), Resend / Twilio (email and SMS sending), LiveKit (calls), Google Cloud Storage (files) and Composio (imports). Those costs are not in this comparison.
* **Overlaps:** a team that already pays for Google Workspace gets Meet, Drive and Forms in it. In that case, rows 2, 18 and 19 shrink, but email (which we don't replace) is then part of that bill.
* **Small-team price traps:**
  * BambooHR is a flat $250 a month up to 25 people.
  * Voxer requires 20 users.
  * monday.com and Dropbox require 3 seats.
  * PandaDoc Starter allows only 2 seats.

## Sources

* Chat and calls: [Slack Pro](https://slack.com/pricing/pro) · [Slack vs Teams 2026 (Vendr)](https://www.vendr.com/blog/slack-vs-microsoft-teams-pricing-what-companies-actually-pay-in-2026) · [Zoom pricing 2026 (eesel)](https://www.eesel.ai/en/blog/zoom-pricing) · [Google Workspace pricing](https://workspace.google.com/intl/en/pricing/)
* Meeting notes: [Otter pricing (tl;dv)](https://tldv.io/blog/otter-pricing/) · [Otter vs Fireflies (Costbench)](https://costbench.com/compare/otter-ai-vs-fireflies-ai/)
* Push-to-talk: [Zello pricing](https://zello.com/pricing/) · [Voxer review 2026 (Makerstack)](https://makerstack.co/reviews/voxer-review/)
* Tasks and projects: [Linear pricing](https://linear.app/pricing) · [Asana pricing](https://asana.com/pricing) · [monday.com pricing](https://monday.com/pricing) · [Basecamp vs monday (Costbench)](https://costbench.com/compare/basecamp-vs-monday/)
* CRM: [HubSpot Sales Hub pricing](https://www.hubspot.com/pricing/sales) · [HubSpot Sales Hub pricing (HubSpot blog)](https://blog.hubspot.com/sales/hubspot-sales-hub-pricing) · [HubSpot vs Salesforce 2026 (Enrich Labs)](https://www.enrichlabs.ai/blog/hubspot-vs-salesforce)
* Proposals and signatures: [PandaDoc pricing](https://pandadoc.com/pricing/) · [PandaDoc pricing (Peony)](https://www.peony.ink/blog/pandadoc-pricing) · [Proposify pricing overview](https://launchspace.net/product/proposify-pricing-overview/) · [DocuSign vs Adobe Sign 2026 (Superdupr)](https://superdupr.com/blog/docusign-vs-adobe-sign) · [Adobe Acrobat business plans](https://adobe.com/acrobat/business/pricing-plans.html)
* Client portal: [Copilot pricing](https://copilot.com/pricing) · [Copilot review (Agiled)](https://agiled.app/blog/copilot-review) · [SuiteDash pricing (Assembly)](https://assembly.com/blog/suitedash-pricing)
* Finance: [FreshBooks pricing (SaaS CRM Review)](https://saascrmreview.com/freshbooks-pricing/) · [Chargebee pricing (Capterra)](https://www.capterra.com/p/131433/Chargebee/pricing) · [QuickBooks pricing 2026 (NerdWallet)](https://www.nerdwallet.com/article/small-business/quickbooks-pricing) · [QuickBooks price increase (Workforce)](https://www.workforce.com/news/quickbooks-online-price-increase) · [Xero vs QuickBooks 2026 (Beancount)](https://beancount.io/blog/2026/08/21/xero-vs-quickbooks-online-2026-comparison-guide)
* HR and recruiting: [BambooHR pricing (Gusto)](https://gusto.com/resources/guides/switch-payroll-providers/bamboohr-pricing) · [BambooHR pricing (Lilach Bullock)](https://www.lilachbullock.com/bamboohr-pricing/) · [Personio vs BambooHR (Costbench)](https://costbench.com/compare/personio-vs-bamboohr/) · [Greenhouse pricing (100Hires)](https://100hires.com/greenhouse-pricing.html) · [Workable pricing (Pin)](https://www.pin.com/blog/workable-pricing/)
* Marketing: [Mailchimp pricing 2026 (Email Vendor Selection)](https://www.emailvendorselection.com/mailchimp-pricing/) · [Brevo pricing 2026 (Automation Atlas)](https://automationatlas.io/answers/brevo-pricing-explained-2026/)
* Support and help center: [Intercom pricing](https://www.intercom.com/pricing?tab=suite) · [Intercom pricing 2026 (Featurebase)](https://www.featurebase.app/blog/intercom-pricing) · [Zendesk pricing (Intercom)](https://www.intercom.com/learning-center/zendesk-pricing) · [GitBook pricing](https://www.gitbook.com/pricing) · [Document360 pricing (eesel)](https://eesel.ai/blog/document360-pricing)
* Docs, forms, files, vault: [Notion pricing](https://www.notion.com/pricing/us) · [Confluence pricing (SaaS CRM Review)](https://saascrmreview.com/confluence-pricing/) · [Typeform pricing (Growform)](https://www.growform.co/typeform-pricing/) · [Dropbox pricing (Vendr)](https://www.vendr.com/marketplace/dropbox) · [Dropbox pricing (Cloudwards)](https://www.cloudwards.net/dropbox-pricing) · [1Password business pricing](https://1password.com/pricing/business) · [Bitwarden plans](https://go.bitwarden.com/pricing/)
* Time and scheduling: [Harvest price increase 2026 (Productive)](https://productive.io/blog/harvest-price-increase/) · [Toggl Track pricing](https://toggl.com/track/pricing/) · [Calendly plans (help center)](https://calendly.com/help/choose-the-right-calendly-plan-for-your-team.html) · [Cal.com pricing teardown (DEV)](https://dev.to/beton/calcom-pricing-teardown-2026-4j40)
* Automation, boards, design: [Zapier pricing](https://zapier.com/pricing) · [Make pricing (G2)](https://www.g2.com/products/make-formerly-integromat/pricing) · [Miro pricing](https://miro.com/pricing) · [Lucidchart pricing (Capterra)](https://www.capterra.com/p/146136/Lucidchart/pricing/) · [Figma pricing](https://www.figma.com/pricing/) · [Sketch pricing](https://sketch.com/pricing)
