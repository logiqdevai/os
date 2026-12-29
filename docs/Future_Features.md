# Future Features (Pending Work)

One list of the features that the product specs describe but that are **not built yet**. Each line links to the spec section that defines it. The spec stays the source of truth; this file is only the index.

**How this list was made (2026-12-29).**
* Sources:
  1. The new features specced on 2026-12-29.
  2. Every "Phase 2 / Phase 3 / later / future" item in `docs/features/*.md`.
* An item was kept only when no implementation was found in `api/src` or `app/src`. Many old "Phase 2" items are already built and are left out: SCIM, delegated admin, temporary access, access reviews, permission simulation, service accounts, change requests, gates, portfolio, releases, recurring tasks, push and SMS notifications, coalescing, follow and mute, document approvals, retention and legal hold, watermarks, booking links, resources, automation approvals, AI steps, inbound webhooks, dry run and rule templates.
* "Partly built" means some code exists, but the spec asks for more.
* Linear status lines in the specs ("Status: Backlog") are out of date. Use this file, not those lines, to see what is pending.
* When you build an item, delete its line here and remove the "planned" marker in the spec.

Legend: **New** = specced 2026-12-29 · **P2 / P3** = Phase 2 / Phase 3 in the spec · **Later** = marked future or optional in the spec.

---

## New features (specced 2026-12-29)

### Project knowledge bases and client handover: [13 §15](./features/13-customer-support-communication-hub.md#15-project-knowledge-bases--client-handover)
* **MVP:** a knowledge base per project, articles per knowledge base, AI retrieval scoped to the project, portal display, ZIP export, a public read API with a publishable key, and llms.txt.
* **P2:**
  * shared articles (follow latest or pinned version),
  * hosted help center with a custom domain,
  * embeddable widget,
  * Git sync (optional extra: PUSH, then PULL and TWO_WAY),
  * handover to the client.
* **P3:** co-managed editing by portal users, and staleness detection from releases.
* Related notes: [05 §34](./features/05-project-management.md#34-project-documentation) project Help center tab · [07 §5](./features/07-customer-portal.md#5-requests) portal project help · [15 §4](./features/15-notion-business-docs.md#4-project-help-center).

### Calls: larger calls, transcription, AI summaries, AI agent: [12 §44](./features/12-messaging-team-communication.md#44-voice--video-calls)
1. **Replace the 6-person WebRTC mesh with LiveKit.** Remove the mesh entirely, with no fallback (removal list in §44.1). Start on the LiveKit Cloud free tier; self-host later.
2. **Larger calls** (up to about 100 people): host controls, lobby, raise hand, in-call chat, recording to 17, calendar join links. Calls in encrypted conversations use end-to-end encrypted media (§44.2).
3. **Transcription and live captions** with OpenAI `gpt-4o-mini-transcribe` on the organization's AI key, plus consent policy (§44.3).
4. **AI summaries and suggested follow-ups:** tasks, reminders, meetings, tickets, CRM activity, decisions, time entries and notes pages, each accepted by a person (§44.4).
5. **AI agent as a call participant,** with real-time MCP tools, the speaker's permissions and on-screen confirmations (§44.5).
* **Later:** phone dial-in (Twilio), breakout rooms, webinar mode, translated captions, Deepgram for faster captions (needs your approval to add a new provider).

### Push-to-talk (walkie-talkie): [12 §45.2](./features/12-messaging-team-communication.md#45-audio--voice-messages--push-to-talk)
* Live, one-at-a-time voice in a conversation over LiveKit, with floor control.
* A listen mode per conversation, a radio panel, keyboard and headset buttons.
* Transmissions saved as voice messages with transcripts.
* Push-to-talk to the AI agent.

### Recruitment and AI candidate screening: [22](./features/22-recruitment.md)
1. **Intake:** jobs with a rich-text public post on a public link, the application form (15 `JOB_APPLICATION`), candidates and applications, pipeline board, consent and retention (12 months by default) (§2–§5, §8).
2. **AI screening:** internal criteria, weights, knock-outs and instructions; CV extraction; scores calculated by code; proposals, compare, reviewer feedback and cost tracking (§6).
3. **Interviews, scorecards and offers** with 19 calendar and 04 e-signature; stage emails through 11 and 20 (§5).
4. **Hire wizard:** application → Member and Employee with pre-filled data; talent pool, analytics and blind mode, off by default (§7, §9, §10, §14).

### Form templates, job applications and public uploads: [15 §5](./features/15-notion-business-docs.md#5-custom-forms)
* Form kind `JOB_APPLICATION`.
* System and organization **templates for every form kind** (copy, then edit; "Save as template").
* **Named** public submissions (today only anonymous forms work on the public link).
* **Public file upload** with upload tokens, virus scan, and type and size limits.
* Field roles (for example the CV and email fields of a job application).

### Elorus invoicing and myDATA: [08 "Elorus Invoicing & myDATA"](./features/08-financial-management-stripe-integration.md#elorus-invoicing--mydata)
* An `ELORUS` provider in Admin → Integrations, using an API key and the Elorus organization id. **TEST mode = Elorus demo** (`X-Elorus-Demo: 1`) for development and testing; LIVE mode = real myDATA. See also [01 §156](./features/01-users-organizations-permissions.md#156-integrations--organization-credentials-bring-your-own-keys).
* A mapping setup: document types, taxes, myDATA classifications, payment methods and customers.
* Issuing an invoice in the OS creates it in Elorus. The OS stores the legal number, the MARK, the myDATA status and the legal PDF. Payments, credit notes and voids are synced to Elorus.
* A queue with rate-limit handling, no duplicate creates, myDATA status polling and handling of the monthly demo reset.
* **Later:** importing from Elorus, supplier invoices received through myDATA into 09, B2C retail receipts, and two-way sync.

### Accountant role: [01 §111](./features/01-users-organizations-permissions.md#111-role-templates)
* A read-only finance role for an in-house or outside accountant, who signs in as a member (no export package).
* Optional switches for payroll, exports and VAT filing.

### Recruitment note in HR: [10](./features/10-employee-management-system.md#recruitment-and-hiring-see-22)
* Hired candidates become Employees through 22 §7.

### Data migration and sync with Slack, Linear and Notion (Composio): [23](./features/23-data-migration-imports.md)
* One-way imports through Composio-managed OAuth: Slack → Messaging (§5), Linear → Projects & Tasks (§6), Notion → Docs (§7).
* Wizard with scan, people and field mapping, dry run, report, delta re-run, undo and disconnect (§3, §8, §10).
* BullMQ background jobs with a "running in the background" notice, a top-bar Background tasks indicator and a done notification (§9).
* Phase 2: ongoing sync one way or both ways per chosen item: Slack channels and personal chats, Linear teams and projects, Notion page trees (one way) and databases as tasks (both ways) (§18). Also personal Slack DM import, Notion databases → tasks, and the Jira, Asana, ClickUp, Trello, Confluence, HubSpot, Pipedrive, Google Drive and Intercom sources (§12, §17).
* Phase 3: other Composio sources and their sync, file-based fallbacks (Slack export ZIP, Linear CSV, Jira XML) (§13).

---

## Users, Organizations & Permissions (01)
* **P2 — Create an organization from an existing one,** choosing which data to copy: [01 §149](./features/01-users-organizations-permissions.md#149-create-an-organization-from-an-existing-one)
* **P2 — Branch dashboards:** [01 §151](./features/01-users-organizations-permissions.md#151-phase-2)
* **P2 — Separation of duties** as a general rule across modules. Partly built: finance approvals already block self-approval. [01 §151](./features/01-users-organizations-permissions.md#151-phase-2)
* **P3** — [01 §152](./features/01-users-organizations-permissions.md#152-phase-3):
  * enterprise identity governance and automated access certification,
  * risk-based access controls,
  * advanced identity-provider integrations,
  * legal-entity support,
  * cross-organization federation,
  * an advanced policy engine,
  * AI-assisted access reviews.

## Contracts (04)
* **P2** — [04 §89](./features/04-contracts.md#89-phase-2): advanced negotiation, bulk contract generation.
* **P3** — [04 §90](./features/04-contracts.md#90-phase-3):
  * jurisdiction-aware clause systems,
  * advanced obligation monitoring and organization-wide obligation dashboards,
  * contract-to-project orchestration,
  * cross-contract risk analysis,
  * legal-system integrations.

## Project Management (05)
* **P3** — [05 §122](./features/05-project-management.md#122-phase-3):
  * capacity forecasting and resource optimization,
  * advanced portfolio planning,
  * cross-organization collaboration,
  * enterprise governance and compliance workflows,
  * workflow orchestration,
  * AI-assisted project forecasting and risk detection.

## Customer Portal (07)
* **P2 — Calendar and booking in the portal:** the portal has no calendar page yet. [07 §20](./features/07-customer-portal.md#20-phase-2) · [19 §14](./features/19-calendar.md#14-phase-2)
* **P2 — Portal AI assistant:** the assistant is for members only for now. [07 §20](./features/07-customer-portal.md#20-phase-2)
* **P2 — Vault access from the portal:** partly built. The vault API exists, but the portal has no vault page. [07 §20](./features/07-customer-portal.md#20-phase-2) · [17 §19](./features/17-documents-file-management.md#19-phase-2)

## Messaging (12)
* **Later — Sensitive information controls:** sensitive data detection, external sharing warnings, restricted file types, prevent external forwarding, DLP integrations. Partly built: confidential channel handling. [12 §85](./features/12-messaging-team-communication.md#85-sensitive-information-controls)
* **Later — Cross-organization messaging** (agency ↔ partner, contractor, customer organization): [12 §96](./features/12-messaging-team-communication.md#96-cross-organization-messaging)

## Automation Engine (20)
* **P2 — Quorum approval** (several approvers must agree; today the first decision wins): [20 §6](./features/20-automation-engine.md#6-execution-semantics)

## Boards (21)
The MVP is being built now (uncommitted work in the tree).
* **P2** — [21 §27](./features/21-boards-whiteboard-design.md#27-phase-2):
  * variables, styles and published libraries,
  * prototyping, presentation mode, slides and PPTX export,
  * inspect mode with CSS, Tailwind and JSX, plus design review,
  * Figma REST import and plugin scripts,
  * AI generation,
  * facilitation tools,
  * Excalidraw, draw.io and CSV import.
* **P3** — [21 §28](./features/21-boards-whiteboard-design.md#28-phase-3):
  * organization plugins and widgets,
  * a WebGPU renderer.
