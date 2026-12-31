# Business Docs (Internal Knowledge)

> Linear: [LOG-341](https://linear.app/logiqdev/issue/LOG-341/business-docs-internal-knowledge) · Status: Backlog

> **Canonical for:** the agency's internal knowledge: wiki pages, department handbooks, onboarding and offboarding guides, policies, procedures, project runbooks, custom forms and the internal AI knowledge assistant.
>
> **Boundaries:** [13 Customer Support](./13-customer-support-communication-hub.md) §6 owns the **customer-facing** knowledge base and help center. [17 Documents](./17-documents-file-management.md) owns file storage; Business Docs pages are structured content, and files embedded in them are Documents. [05 Projects](./05-project-management.md) §33–34 owns project notes and project documentation records; a project may link a Business Docs page as its runbook.
>
> **Depends on:** [01](./01-users-organizations-permissions.md) (LOG-406) for Members, Teams, Departments, Branches, permissions and onboarding workflows (01 §129–131) · [17 Documents](./17-documents-file-management.md) (LOG-407) · [10 Employees](./10-employee-management-system.md) (LOG-107) for onboarding/offboarding assignment and employee forms · [06 Tasks](./06-task-management.md) (LOG-102) for form-generated and onboarding tasks · [14 Notifications](./14-notifications-activity-center.md) (LOG-403) · [20 Automation Engine](./20-automation-engine.md) (LOG-410) for assigning forms and checklists.
>
> **Consumed by:** 13 Support (publish an internal article to the customer help center), 07 Customer Portal (project help pages marked customer-visible), AI assistants across modules (knowledge retrieval).

<!-- schema-refs:start -->

## Data model (Prisma)

> Generated from [`api/prisma/schema.prisma`](../../api/prisma/schema.prisma) by `node docs/scripts/sync-feature-schema-refs.mjs` — do not edit by hand.
> Before implementing API or app code for this module, read these models in the schema and reuse the existing
> tables, enums and services of the modules listed under "Reuses". Never redefine a table owned by another module.

**Platform tables to reuse, not rebuild:** `audit_events` (activity & change history, [01](./01-users-organizations-permissions.md)) · `custom_field_definitions` (custom fields, [02](./02-crm-sales-management.md)) · `taggings` (tags, [02](./02-crm-sales-management.md)) · `saved_views` (saved views, [02](./02-crm-sales-management.md)) · `crm_notes` (notes, polymorphic by entity type, [02](./02-crm-sales-management.md)) · `number_sequences` (document numbering, [03](./03-proposal-quotation-generator.md)) · `signature_requests` (e-signatures, [04](./04-contracts.md)) · `provider_webhook_events` (idempotent provider webhooks, [08](./08-financial-management-stripe-integration.md))

### Owned tables (34)

| Model | Table | Schema line | Purpose |
| -- | -- | -- | -- |
| **Spaces** | | | |
| `WikiSpace` | `wiki_spaces` | [L17978](../../api/prisma/schema.prisma#L17978) | 15 §2, §4 — a space groups pages per department, team, branch, project or topic. Exactly one of team_id / branch_id / department_id / project_id is normally … |
| `WikiSpaceMember` | `wiki_space_members` | [L18034](../../api/prisma/schema.prisma#L18034) | 15 §2, §8 — explicit space access: members, teams (user groups), branches, roles or departments with an access level (space managers hold `docs.spaces.manage`). |
| **Templates** | | | |
| `WikiPageTemplate` | `wiki_page_templates` | [L18055](../../api/prisma/schema.prisma#L18055) | 15 §2, §3 — page templates (policy, procedure, runbook, meeting notes, decision record, handbook chapter, onboarding/offboarding guide). organization_id null… |
| **Pages** | | | |
| `WikiPage` | `wiki_pages` | [L18095](../../api/prisma/schema.prisma#L18095) | 15 §2, §4 — a nested page. `content` is a block tree (Notion-style: paragraph, heading, list, checklist, table, code, image/embed → Document (17), record lin… |
| `WikiPageReviewer` | `wiki_page_reviewers` | [L18201](../../api/prisma/schema.prisma#L18201) | 15 §2 — members responsible for reviewing a page on its cadence. |
| `WikiPageVersion` | `wiki_page_versions` | [L18215](../../api/prisma/schema.prisma#L18215) | 15 §2 — immutable snapshot per save (quick autosaves by the same author are coalesced); `WikiPage.current_version_number` points at the latest. |
| `WikiPagePermission` | `wiki_page_permissions` | [L18240](../../api/prisma/schema.prisma#L18240) | 15 §2, §8 — explicit grant on a page to a member, team, branch, role or department (10). Enumerates the principals for BRANCH / TEAM / ROLE / MEMBERS visibil… |
| `WikiPageLink` | `wiki_page_links` | [L18260](../../api/prisma/schema.prisma#L18260) | 15 §2, §4, §6 — link from a page to a platform record (project, customer, task, document, ticket …). Also fed to the AI index as context (15 §6). |
| `WikiPageAttachment` | `wiki_page_attachments` | [L18279](../../api/prisma/schema.prisma#L18279) | 15 §2 — files/images embedded in a page are Documents (17); id only. |
| `WikiPageComment` | `wiki_page_comments` | [L18296](../../api/prisma/schema.prisma#L18296) | 15 §2 — threaded page comments with mentions (14 notifies), optionally anchored to a block, resolvable. |
| `WikiPageFavorite` | `wiki_page_favorites` | [L18326](../../api/prisma/schema.prisma#L18326) | 15 §2 — a member's favorite (starred) pages for the sidebar. |
| `WikiPageAcknowledgement` | `wiki_page_acknowledgements` | [L18342](../../api/prisma/schema.prisma#L18342) | 15 §3 — required-reading acknowledgement tracking: one row per member per page; re-acknowledgement is required when `acknowledged_version_number` falls behin… |
| **Onboarding & offboarding checklists** | | | |
| `WikiChecklist` | `wiki_checklists` | [L18367](../../api/prisma/schema.prisma#L18367) | 15 §3 — onboarding/offboarding checklist definition per department and/or role (01 §130–131). Items generate Tasks (06) when a run starts. |
| `WikiChecklistItem` | `wiki_checklist_items` | [L18407](../../api/prisma/schema.prisma#L18407) | 15 §3 — a step in a checklist: a task to do, a page to read (with acknowledgement) or a form to fill (15 §5). |
| `WikiChecklistRun` | `wiki_checklist_runs` | [L18440](../../api/prisma/schema.prisma#L18440) | 15 §3 — a checklist executed for a member (onboarding: the new hire; progress is tracked per employee, 10) and/or for a business record (client onboarding: t… |
| `WikiChecklistRunItem` | `wiki_checklist_run_items` | [L18478](../../api/prisma/schema.prisma#L18478) | 15 §3 — item state inside a run; `task_id` is the generated Task (06). |
| **Polls** | | | |
| `WikiPoll` | `wiki_polls` | [L18506](../../api/prisma/schema.prisma#L18506) | 15 §5b — a quick one-question poll (single or multiple choice), created in Docs or straight from a chat and shared into messages, where members vote inline. … |
| `WikiPollOption` | `wiki_poll_options` | [L18545](../../api/prisma/schema.prisma#L18545) | 15 §5b — one answer option of a poll, in display order. |
| `WikiPollVote` | `wiki_poll_votes` | [L18560](../../api/prisma/schema.prisma#L18560) | 15 §5b — one member's vote for one option (several rows when the poll allows multiple choices). |
| **Custom forms** | | | |
| `CustomForm` | `custom_forms` | [L18582](../../api/prisma/schema.prisma#L18582) | 15 §5 — form builder definition. `fields_schema` is the editable draft; each publish freezes a CustomFormVersion that submissions reference. Shape: [{ key, t… |
| `CustomFormVersion` | `custom_form_versions` | [L18632](../../api/prisma/schema.prisma#L18632) | 15 §5 — frozen copy of fields_schema at publish time so old submissions stay interpretable. |
| `FormAssignment` | `form_assignments` | [L18650](../../api/prisma/schema.prisma#L18650) | 15 §5 — an assignment of a form to a member, team, department (10), branch or the whole organization, with due date and reminders (14, 20). Recipients are ex… |
| `FormAssignmentRecipient` | `form_assignment_recipients` | [L18682](../../api/prisma/schema.prisma#L18682) | 15 §5 — per-member state of an assignment. For anonymous forms `submission_id` stays null and only `status` moves to SUBMITTED, so completion is trackable wi… |
| `FormSubmission` | `form_submissions` | [L18705](../../api/prisma/schema.prisma#L18705) | 15 §5 — a response. `answers` = { [field_key]: value } (files hold FormSubmissionFile ids). When the form is anonymous, respondent_membership_id, submitted_b… |
| `FormSubmissionFile` | `form_submission_files` | [L18745](../../api/prisma/schema.prisma#L18745) | 15 §5 — uploaded files and signature images for FILE_UPLOAD / SIGNATURE fields; stored as Documents (17). |
| **AI knowledge index** | | | |
| `WikiAiIndexEntry` | `wiki_ai_index_entries` | [L18765](../../api/prisma/schema.prisma#L18765) | 15 §6, §7 — one retrievable chunk of a page, form or submission for the shared AI layer and semantic search. `embedding` is a float vector (switch to pgvecto… |
| `WikiAiSuggestion` | `wiki_ai_suggestions` | [L18811](../../api/prisma/schema.prisma#L18811) | 15 §6 — AI-proposed page drafts/updates (from conversations, meetings, resolved tickets) and stale or contradiction flags, held for human review before they … |
| `WikiPageView` | `wiki_page_views` | [L18854](../../api/prisma/schema.prisma#L18854) | 15 §2 — one row per page open (Recent pages, reader analytics). Retained 180 days, rolled up daily in WikiPageViewDaily. |
| `WikiPageViewDaily` | `wiki_page_view_daily` | [L18874](../../api/prisma/schema.prisma#L18874) | 15 §2 — daily rollup of WikiPageView kept after the raw rows expire (reader analytics, popular pages). |
| `WikiSearchQuery` | `wiki_search_queries` | [L18890](../../api/prisma/schema.prisma#L18890) | 15 §7 — search log: top searches, zero-result tracking, click-through. |
| `WikiPageFeedback` | `wiki_page_feedback` | [L18911](../../api/prisma/schema.prisma#L18911) | 15 §2 — "was this page helpful" feedback, one per member per page (updated in place). |
| `WikiTransferJob` | `wiki_transfer_jobs` | [L18932](../../api/prisma/schema.prisma#L18932) | 15 §2, §10 — import / export job (Markdown, HTML, DOCX, PDF, Notion, Confluence, Google Docs). |
| `WikiPageAckTarget` | `wiki_page_ack_targets` | [L18963](../../api/prisma/schema.prisma#L18963) | 15 §3 — who must acknowledge a page (member, team, branch, role or department). Expanded into WikiPageAcknowledgement rows when acknowledgement is requested … |
| `WikiPageWatcher` | `wiki_page_watchers` | [L18980](../../api/prisma/schema.prisma#L18980) | 15 §2 — member follows a page and is notified (14) on edits and comments. Author, owner, reviewers and mentioned members follow implicitly. |

**Owned enums (28):** `WikiSpaceKind`, `WikiPageType`, `WikiTemplateCategory`, `WikiVisibility`, `WikiPermissionLevel`, `WikiPrincipalType`, `WikiChecklistKind`, `WikiChecklistAssigneeKind`, `WikiChecklistRunStatus`, `WikiChecklistTrigger`, `WikiChecklistItemStatus`, `WikiPollResultsVisibility`, `CustomFormStatus`, `CustomFormKind`, `CustomFormFieldType`, `FormAssignmentTargetType`, `FormAssignmentRecipientStatus`, `FormSubmissionStatus`, `WikiAiSourceType`, `WikiAiIndexStatus`, `WikiAiSuggestionKind`, `WikiAiSuggestionStatus`, `WikiPageViewSource`, `WikiSearchMode`, `WikiTransferKind`, `WikiTransferFormat`, `WikiTransferScope`, `WikiTransferStatus`

### Reuses from other modules (foreign keys)

| Module | Model (table) | Referenced by |
| -- | -- | -- |
| [01](./01-users-organizations-permissions.md) | `Branch` (`branches`) | `WikiSpace.branch` |
| [01](./01-users-organizations-permissions.md) | `Membership` (`memberships`) | `CustomForm.owner`, `FormAssignmentRecipient.membership`, `FormSubmission.respondent`, `WikiChecklistRun.subject` +11 more |
| [01](./01-users-organizations-permissions.md) | `Organization` (`organizations`) | `CustomForm.organization`, `FormAssignment.organization`, `FormSubmission.organization`, `WikiAiIndexEntry.organization` +12 more |
| [01](./01-users-organizations-permissions.md) | `Role` (`roles`) | `WikiChecklist.role` |
| [01](./01-users-organizations-permissions.md) | `Team` (`teams`) | `WikiChecklist.department`, `WikiSpace.department`, `WikiSpace.team` |
| [05](./05-project-management.md) | `Project` (`projects`) | `WikiSpace.project` |
| [06](./06-task-management.md) | `Task` (`tasks`) | `FormSubmission.created_task`, `WikiChecklistRunItem.task` |
| [13](./13-customer-support-communication-hub.md) | `KnowledgeArticle` (`knowledge_articles`) | `WikiAiIndexEntry.knowledge_article` |

**Reused enums:** `RecordEntityType` ([02](./02-crm-sales-management.md))

### Referenced by other modules

- [05](./05-project-management.md): `Project`

### Plain-id references from other modules

Columns in other modules that point at this module by plain string id or JSON (no Prisma relation). Keep them consistent when changing this module.

- `Project.runbook_page_id` ([05](./05-project-management.md), [L6433](../../api/prisma/schema.prisma#L6433)) — Business Docs runbook page (15 §4); id only.
- `SupportChannel.form_id` ([13](./13-customer-support-communication-hub.md), [L15720](../../api/prisma/schema.prisma#L15720)) — FORM: the Docs form (15 CustomForm; id only) whose responses open conversations here.
- `SupportConversation.form_submission_id` ([13](./13-customer-support-communication-hub.md), [L15765](../../api/prisma/schema.prisma#L15765)) — FORM: the Docs form submission (15 FormSubmission; id only) that opened this conversation.

<!-- schema-refs:end -->

<!-- access-channels:start -->

## Access channels & permissions

> Generated by `node docs/scripts/sync-feature-schema-refs.mjs` — do not edit by hand. Standard: [Product Specification §4a](../Product_Specification.md). Rules: `.cursor/rules/roles-and-permissions-in-every-feature.mdc`.

Every capability of this module is built for **all access channels at once**. Each channel goes through the central authorization service ([01 §136](./01-users-organizations-permissions.md)) and the same permission keys, so roles and permissions exist from the first commit and are never added later.

| Channel | Required for this module |
| -- | -- |
| UI | Routes, navigation, buttons and fields gated by permission key; no-access state for `403`/`404` |
| REST API | One endpoint per resource action with `@RequirePermission`, organization taken from the credential, lists filtered by branch/team/project scope |
| MCP | A tool `<module>_<resource>_<action>` per agent-useful action, a thin adapter over the same service and validation, listed only to callers holding the key; sensitive tools need human confirmation when an AI agent calls them |
| API key / service account | Explicit permission keys and scope, never a human's full access; usable on every endpoint and MCP tool of this module; audit actor `SERVICE_ACCOUNT` |
| Webhooks and automation | Events, triggers and actions registered with [20](./20-automation-engine.md); automation runs as a service account or membership with the same checks |

**Permission keys in the catalog today** (`api/prisma/seed/permission-catalog.ts`, 29 keys; `*` = sensitive):

| Resource key prefix | Actions |
| -- | -- |
| `docs.ai` | query |
| `docs.analytics` | read |
| `docs.checklists` | manage |
| `docs.forms` | read, create, update, delete*, archive, export*, assign, review |
| `docs.forms.anonymous_responses` | read* |
| `docs.pages` | read, share_customers*, create, update, archive, delete*, import, export* |
| `docs.polls` | read, create, update, delete*, archive, export*, vote |
| `docs.spaces` | manage |
| `docs.trash` | manage* |

Definition of done for each resource of this module: permission keys in the catalog and in the role templates, seed re-run, REST endpoint, MCP tool, service-account and API-key access verified, webhook events and automation triggers declared, audit events written, tests for allow / deny / wrong scope / wrong organization.

<!-- access-channels:end -->

## 1. Purpose

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Business Docs is the Notion-style internal knowledge system: how the business works, written once and used by people and by AI.

## 2. Pages & Spaces

<!-- schema-section:start -->
> **Schema:** `CustomForm` ([custom_forms](../../api/prisma/schema.prisma#L18582)): `space_id` · `WikiPage` ([wiki_pages](../../api/prisma/schema.prisma#L18095)): `deleted_at`, `stale_flagged_at` · `WikiPageAttachment` ([wiki_page_attachments](../../api/prisma/schema.prisma#L18279)) · `WikiPageComment` ([wiki_page_comments](../../api/prisma/schema.prisma#L18296)) · `WikiPageFavorite` ([wiki_page_favorites](../../api/prisma/schema.prisma#L18326)) · `WikiPageFeedback` ([wiki_page_feedback](../../api/prisma/schema.prisma#L18911)) · `WikiPageLink` ([wiki_page_links](../../api/prisma/schema.prisma#L18260)) · `WikiPagePermission` ([wiki_page_permissions](../../api/prisma/schema.prisma#L18240)) · `WikiPageReviewer` ([wiki_page_reviewers](../../api/prisma/schema.prisma#L18201)) · `WikiPageTemplate` ([wiki_page_templates](../../api/prisma/schema.prisma#L18055)): `default_review_interval_days` · `WikiPageVersion` ([wiki_page_versions](../../api/prisma/schema.prisma#L18215)) · `WikiPageView` ([wiki_page_views](../../api/prisma/schema.prisma#L18854)) · `WikiPageViewDaily` ([wiki_page_view_daily](../../api/prisma/schema.prisma#L18874)) · `WikiPageWatcher` ([wiki_page_watchers](../../api/prisma/schema.prisma#L18980)) · `WikiPoll` ([wiki_polls](../../api/prisma/schema.prisma#L18506)): `space_id` · `WikiSpace` ([wiki_spaces](../../api/prisma/schema.prisma#L17978)): `deleted_at` · `WikiSpaceMember` ([wiki_space_members](../../api/prisma/schema.prisma#L18034)) · `WikiTransferJob` ([wiki_transfer_jobs](../../api/prisma/schema.prisma#L18932)) · enum `WikiPageType` ([L17714](../../api/prisma/schema.prisma#L17714)) · enum `WikiPageViewSource` ([L17929](../../api/prisma/schema.prisma#L17929)) · enum `WikiPermissionLevel` ([L17753](../../api/prisma/schema.prisma#L17753)) · enum `WikiPrincipalType` ([L17761](../../api/prisma/schema.prisma#L17761)) · enum `WikiSpaceKind` ([L17704](../../api/prisma/schema.prisma#L17704)) · enum `WikiTransferFormat` ([L17948](../../api/prisma/schema.prisma#L17948)) · enum `WikiTransferKind` ([L17942](../../api/prisma/schema.prisma#L17942)) · enum `WikiTransferScope` ([L17959](../../api/prisma/schema.prisma#L17959)) · enum `WikiTransferStatus` ([L17966](../../api/prisma/schema.prisma#L17966)) · enum `WikiVisibility` ([L17744](../../api/prisma/schema.prisma#L17744))
<!-- schema-section:end -->

* Spaces per department, team, branch or topic (Engineering, Sales, HR, Finance, Operations)
* Nested pages edited in place like Notion: one always-editable page (read-only for viewers), slash menu, ⋮⋮ block handle (drag, duplicate, turn into), callouts, toggles, tables, images, code, to-dos, `@` mentions, `[[page]]` links and links to platform records (projects, customers, tasks, documents)
* New pages are created instantly as "Untitled" (sidebar +, ⌘⇧N, `/page`) with the title focused; templates are offered inside the empty page
* Cover image (`cover_document_id`, `cover_position`) and icon; images are uploaded through `POST /docs/pages/:id/attachments` (page EDIT level, tracked as `WikiPageAttachment`) and stored in the Markdown as `![alt](attachment:<document_id>)`
* Sidebar page tree with drag-and-drop reordering and nesting (`POST /docs/pages/:id/move`, dense `sort_order`) and a ⋯ menu per page
* Page templates (policy, procedure, runbook, meeting notes, decision record, handbook chapter)
* **Template gallery** (Notion's template gallery, `/docs/templates`): search, category chips (`WikiTemplateCategory`: Company, Projects, Meetings, Engineering, Product, Operations, People, Sales, Marketing, Personal, Other), a Featured row (`is_featured`), the organization's own templates, then one row per category. A card opens a full read-only preview with "Use template" (pick the space → `POST /docs/pages {template_id}`). Built-in templates are platform rows (`organization_id` null, `is_system`) seeded from `api/prisma/seed/docs-templates.ts` and use every block (columns, toggles, callouts, table of contents, Mermaid); they are read-only and "Duplicate to edit" makes an organization copy. `docs.pages.read` browses, `docs.pages.create` uses, `docs.spaces.manage` creates, edits, features and archives. MCP: `docs_templates_list`, `docs_templates_get`, `docs_templates_create_from_page`
* **Save as template** (page ⋯ menu, `POST /docs/templates/from-page`, `docs.spaces.manage` + read access to the page): copies the page's title, icon, type and Markdown into an organization template (audit `wiki_template.saved_from_page`). Bringing a Notion Marketplace template in: duplicate it in Notion → Export "Markdown & CSV" → Import → Save as template
* **Notion import**: the Markdown import detects a Notion "Markdown & CSV" export (also the nested `…Part-1.zip` form) from its block-id file names. Ids are dropped from titles, `<aside>` callouts become callout blocks, images and files are uploaded into their pages, links between pages are rewritten to `/docs/pages/<id>`, and databases (`.csv`) come in as a parent page with one sub-page per row (reported as a warning until database views exist). Job format `NOTION`; up to 100 MB per upload. Importing straight from a live Notion workspace (API, with authors, comments and re-runs) is planned in [23 Data Migration](./23-data-migration-imports.md) §7 and reuses this converter
* Version history, comments and mentions
* Page owner, reviewers and review cadence (stale page detection)
* Every edit is live — there is no draft/publish step. Each save writes a version (quick autosaves by the same person are coalesced); Version history restores any version. Pages can be archived (read-only, hidden from the tree) or moved to Trash
* Visibility: organization, branch, team, role, explicit members; optional customer-visible flag for pages exposed through 07 or 13

**Views, feedback, trash, follow, transfer.** `WikiPageView` logs opens (kept 180 days, rolled up in `WikiPageViewDaily`) for Recent and reader analytics (`docs.analytics.read`); `WikiPageFeedback` stores helpful votes; `WikiPageWatcher` is Follow. Trash is soft delete (`deleted_at`, `deleted_by_membership_id` on pages and spaces, purged after 30 days) and is separate from archiving (`archived_at`). `WikiSpace.allow_customer_visible` sets whether pages of the space may be exposed to customers (`docs.pages.share_customers`). Import and export run as `WikiTransferJob` (`docs.pages.import`, `docs.pages.export*`).

## 3. Onboarding & Offboarding

<!-- schema-section:start -->
> **Schema:** `WikiChecklist` ([wiki_checklists](../../api/prisma/schema.prisma#L18367)) · `WikiChecklistItem` ([wiki_checklist_items](../../api/prisma/schema.prisma#L18407)) · `WikiChecklistRun` ([wiki_checklist_runs](../../api/prisma/schema.prisma#L18440)) · `WikiChecklistRunItem` ([wiki_checklist_run_items](../../api/prisma/schema.prisma#L18478)) · `WikiPage` ([wiki_pages](../../api/prisma/schema.prisma#L18095)): `ack_due_at`, `ack_version_number`, `requires_acknowledgement` · `WikiPageAckTarget` ([wiki_page_ack_targets](../../api/prisma/schema.prisma#L18963)) · `WikiPageAcknowledgement` ([wiki_page_acknowledgements](../../api/prisma/schema.prisma#L18342)) · `WikiPageTemplate` ([wiki_page_templates](../../api/prisma/schema.prisma#L18055)) · enum `WikiChecklistAssigneeKind` ([L17788](../../api/prisma/schema.prisma#L17788)) · enum `WikiChecklistItemStatus` ([L17812](../../api/prisma/schema.prisma#L17812)) · enum `WikiChecklistKind` ([L17771](../../api/prisma/schema.prisma#L17771)) · enum `WikiChecklistRunStatus` ([L17796](../../api/prisma/schema.prisma#L17796)) · enum `WikiChecklistTrigger` ([L17804](../../api/prisma/schema.prisma#L17804)) · enum `WikiPageType` ([L17714](../../api/prisma/schema.prisma#L17714)) · enum `WikiTemplateCategory` ([L17728](../../api/prisma/schema.prisma#L17728))
<!-- schema-section:end -->

Per department and per role:

* Onboarding guides and checklists generated as Tasks (06) and assigned on member onboarding (01 §130)
* Offboarding checklists aligned with 01 §131
* Progress tracking per employee (10)
* Required reading with acknowledgement tracking

**Runs for records, not only members (2026-12-30).** A run is about a member (`subject_membership_id`), a business record (`entity_type` + `entity_id`: CRM_COMPANY, CRM_CONTACT, CRM_DEAL, PROJECT, CONTRACT; plain-id reference) or both, so client onboarding, project kickoff / closeout, release and similar kinds are linked to the customer or project they are for. Employee onboarding / offboarding runs always need a member. Linking a record needs the read permission of its type; the run shows the record's name only to readers who hold it. One open run per checklist and record (or per member when there is no record). Required reading is tracked for the member only. Who may tick items: `docs.checklists.manage`, the run's member, an item's named assignee and the person who started the run. `GET /docs/runs?entity_type&entity_id`, MCP `docs_checklist_runs_list`.

**Required-reading audience.** `WikiPageAckTarget` lists who must acknowledge a page (member, team, branch, role or department, optional due date; `WikiPage.ack_due_at` is the default). Requesting acknowledgement expands targets into `WikiPageAcknowledgement` rows. Because every edit is live, the version to acknowledge is explicit: `WikiPage.ack_version_number` is set when "Readers must acknowledge" is turned on and moved to the current version by "Ask readers to confirm again" (`POST /docs/pages/:id/reacknowledge`, MCP `docs_pages_reacknowledge`); an acknowledgement is current when `acknowledged_version_number >= ack_version_number`.

## 4. Project Help Center

<!-- schema-section:start -->
> **Schema:** `WikiPage` ([wiki_pages](../../api/prisma/schema.prisma#L18095)): `customer_visible` · `WikiPageLink` ([wiki_page_links](../../api/prisma/schema.prisma#L18260)) · `WikiSpace` ([wiki_spaces](../../api/prisma/schema.prisma#L17978)): `allow_customer_visible`, `project_id` · enum `WikiPageType` ([L17714](../../api/prisma/schema.prisma#L17714)) — other modules: `Project` ([projects](../../api/prisma/schema.prisma#L6433)): `runbook_page_id` ([05](./05-project-management.md))
<!-- schema-section:end -->

Project runbooks and FAQs linked from the project workspace (05 §34). Pages marked customer-visible answer portal questions and can be published to the customer help center (13 §6) without duplication: the page is the source and 13 publishes a view.

The customer-facing help content of a client's product lives in that project's **knowledge base** (13 §15, planned). From there it can also be delivered into the client's own product and handed over to the client. Business Docs keeps the internal runbooks. A customer-visible page published to the help center goes into the project's knowledge base.

## 5. Custom Forms

<!-- schema-section:start -->
> **Schema:** `CustomForm` ([custom_forms](../../api/prisma/schema.prisma#L18582)): `is_anonymous` · `CustomFormVersion` ([custom_form_versions](../../api/prisma/schema.prisma#L18632)) · `FormAssignment` ([form_assignments](../../api/prisma/schema.prisma#L18650)) · `FormAssignmentRecipient` ([form_assignment_recipients](../../api/prisma/schema.prisma#L18682)) · `FormSubmission` ([form_submissions](../../api/prisma/schema.prisma#L18705)): `created_task_id` · `FormSubmissionFile` ([form_submission_files](../../api/prisma/schema.prisma#L18745)) · `WikiChecklistItem` ([wiki_checklist_items](../../api/prisma/schema.prisma#L18407)) · `WikiPoll` ([wiki_polls](../../api/prisma/schema.prisma#L18506)) · `WikiPollOption` ([wiki_poll_options](../../api/prisma/schema.prisma#L18545)) · `WikiPollVote` ([wiki_poll_votes](../../api/prisma/schema.prisma#L18560)) · enum `CustomFormFieldType` ([L17848](../../api/prisma/schema.prisma#L17848)) · enum `CustomFormKind` ([L17836](../../api/prisma/schema.prisma#L17836)) · enum `CustomFormStatus` ([L17828](../../api/prisma/schema.prisma#L17828)) · enum `FormAssignmentRecipientStatus` ([L17877](../../api/prisma/schema.prisma#L17877)) · enum `FormAssignmentTargetType` ([L17868](../../api/prisma/schema.prisma#L17868)) · enum `FormSubmissionStatus` ([L17886](../../api/prisma/schema.prisma#L17886)) · enum `WikiPollResultsVisibility` ([L17821](../../api/prisma/schema.prisma#L17821))
<!-- schema-section:end -->

* Form builder: text, choice, scale, date, file upload (17), signature
* Layout entries (no answer): section heading (`SECTION`), separator line (`DIVIDER`) and step break (`PAGE_BREAK`). Step breaks make a **multi-step form**: respondents get one step at a time with Back / Next and a progress bar; each step is validated before the next; the step break's label is the step title (2026-12-30)
* Assign forms to employees, teams, departments or branches with due dates and reminders (14, 20)
* Anonymous responses where the form enables it; anonymity is enforced at storage, not only in the UI
* Response review, export and aggregation
* Typical forms: feedback surveys, check-ins, equipment requests, incident reports, compliance acknowledgements, exit interviews
* Form responses can create Tasks (06) or Tickets (13) through 20 rules

### Form templates, job applications and public uploads (planned, spec only, 2026-12-29)

* **New kind `JOB_APPLICATION`** in `CustomFormKind`, used by [22 Recruitment](./22-recruitment.md) §3.
* **Ready-made templates for every kind.**
  * **System templates.** The platform ships one or more templates per kind, with `organization_id` null like other system templates. The kinds are feedback survey, check-in, equipment request, incident report, compliance acknowledgement, exit interview and job application, plus a few general ones such as contact and event registration.
  * **Choosing.** **New form** shows a template gallery filtered by kind, with a preview. Picking a template **copies** its fields into a new draft form that the organization can fully edit. Later changes to the template never change forms already made from it (`CustomForm.created_from_template_id` is kept for reference).
  * **Own templates.** **Save as template** turns any form into an organization template (name, kind, description), and organization templates appear next to the system ones. This needs `docs.forms.templates.manage`. Using a template needs the normal create permission.
  * **Proposed schema.** `CustomFormTemplate`: `organization_id?`, `kind`, `name`, `description`, `fields_schema`, `is_system`, `sort_order`, `archived_at`. `CustomForm` gains `created_from_template_id?`.
* **Named public submissions.** Today the public link (`/public/forms/:id`) accepts only **anonymous** forms.
  * `CustomForm.public_access` (enum: NONE, ANONYMOUS, NAMED) lets a published form collect identified answers from people without an account, such as job applicants.
  * Submissions store no membership. The person's identity is in the answers, through field roles.
  * Protection: per-IP rate limit, a honeypot field, a 64 KB answers cap, and optional email confirmation.
* **Public file upload.** `FILE_UPLOAD` fields work on the public link through **upload tokens**:
  1. The browser asks `POST /public/forms/:id/uploads` for a short-lived signed upload slot (per field, size and type checked against the field's `accept` and `max_size_mb`).
  2. It uploads straight to storage (17).
  3. It submits the token with the answers.

  Other rules:
  * Files go through 17's virus scan before anyone can open them.
  * Files that are never submitted are deleted after 24 h.
  * Per-field options: `accept` (MIME list), `max_size_mb` (default 10), `max_files`, and `analyze_with_ai` (used by 22 for CVs).
* **Field roles.** A field may carry an optional `role` that other modules read, for example `candidate_role` in 22 §3 (FIRST_NAME, EMAIL, CV …). The form builder shows a role picker only for kinds that define roles.

## 5b. Polls

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

One-question polls with live results (2026-12-30). Created in Docs (`/docs/polls`) or from a chat composer, and shared into messages as a `WIKI_POLL` record where members vote inline (12 §24).

* 2–20 options, single or multiple choice (optional `max_choices`), optional closing time (`closes_at`; closed when `closed_at` is set or `closes_at` passed).
* `results_visibility`: ALWAYS, AFTER_VOTE or AFTER_CLOSE. The owner and `docs.polls.update` holders always see the counts.
* `is_anonymous`: voter names are never returned or exported. Votes still store the member, only to keep one vote per member and allow changing it; the audit trail records that a vote happened, not the option. Locked after the first vote, like the choice mode.
* `allow_vote_change` (default on): voters may change or take back their vote while the poll is open.
* Permissions: `docs.polls.read`, `create`, `vote` for everyone (self-service); the owner edits, closes, archives and deletes their own poll; `docs.polls.update` / `docs.polls.delete` manage anyone's; `docs.polls.export` exports results (CSV; counts only for anonymous polls).
* Live updates: every change sends `docs.poll_updated` (`{ id }` only) to the organization over realtime; clients refetch through REST with their own permissions.
* API: `GET/POST /docs/polls`, `GET/PATCH/DELETE /docs/polls/:id`, `PUT /docs/polls/:id/vote`, `POST /docs/polls/:id/close|reopen|archive|unarchive|export`. MCP: `docs_polls_list`, `docs_polls_get`, `docs_polls_create`, `docs_polls_vote`, `docs_polls_close`. Events: `docs.poll.created|closed|reopened|deleted`.
* Messaging integration (share a poll, create one from the composer, vote inside the message) follows once the record-share work in 12 lands.

## 6. Internal AI Knowledge

<!-- schema-section:start -->
> **Schema:** `FormSubmission` ([form_submissions](../../api/prisma/schema.prisma#L18705)): `exclude_from_ai_index` · `WikiAiIndexEntry` ([wiki_ai_index_entries](../../api/prisma/schema.prisma#L18765)) · `WikiAiSuggestion` ([wiki_ai_suggestions](../../api/prisma/schema.prisma#L18811)) · `WikiPage` ([wiki_pages](../../api/prisma/schema.prisma#L18095)): `ai_generated`, `stale_flagged_at` · `WikiPageLink` ([wiki_page_links](../../api/prisma/schema.prisma#L18260)) · `WikiPageVersion` ([wiki_page_versions](../../api/prisma/schema.prisma#L18215)): `ai_suggestion_id` · enum `WikiAiIndexStatus` ([L17905](../../api/prisma/schema.prisma#L17905)) · enum `WikiAiSourceType` ([L17895](../../api/prisma/schema.prisma#L17895)) · enum `WikiAiSuggestionKind` ([L17913](../../api/prisma/schema.prisma#L17913)) · enum `WikiAiSuggestionStatus` ([L17921](../../api/prisma/schema.prisma#L17921))
<!-- schema-section:end -->

* Pages, forms and linked records are indexed for retrieval by the shared AI layer
* The AI assistant answers "how do we…" questions with citations to pages, respecting the asking user's permissions
* AI drafts and updates pages from conversations, meetings and resolved tickets, subject to review
* Stale or contradicting pages are flagged

## 7. Search

<!-- schema-section:start -->
> **Schema:** `WikiAiIndexEntry` ([wiki_ai_index_entries](../../api/prisma/schema.prisma#L18765)) · `WikiPage` ([wiki_pages](../../api/prisma/schema.prisma#L18095)): `search_vector` · `WikiSearchQuery` ([wiki_search_queries](../../api/prisma/schema.prisma#L18890)) · enum `WikiSearchMode` ([L17936](../../api/prisma/schema.prisma#L17936))
<!-- schema-section:end -->

Full-text and semantic search across pages and forms, permission-checked, integrated into the platform global search.

**Search log.** `WikiSearchQuery` records each query (mode, filters, result count, clicked page) for top and zero-result searches.

## 8. Permissions

<!-- schema-section:start -->
> **Schema:** `WikiPagePermission` ([wiki_page_permissions](../../api/prisma/schema.prisma#L18240)) · `WikiSpaceMember` ([wiki_space_members](../../api/prisma/schema.prisma#L18034)) · enum `WikiPermissionLevel` ([L17753](../../api/prisma/schema.prisma#L17753)) — other modules: `Permission` ([permissions](../../api/prisma/schema.prisma#L1819)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

Keys follow 01 §46: `docs.pages.read / create / update / archive / share_customers`, `docs.spaces.manage`, `docs.forms.create / assign / review`, `docs.forms.anonymous_responses.read` (restricted).

## 9. Audit

<!-- schema-section:start -->
> **Schema:** `WikiPage` ([wiki_pages](../../api/prisma/schema.prisma#L18095)): `customer_visible` — other modules: `AuditEvent` ([audit_events](../../api/prisma/schema.prisma#L2893)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

Audit edits (versions), visibility changes, re-acknowledgement requests, customer-visible flags, form assignments and access to anonymous response sets.

## 10. API & Webhooks

<!-- schema-section:start -->
> **Schema:** `WikiTransferJob` ([wiki_transfer_jobs](../../api/prisma/schema.prisma#L18932)) — other modules: `OutboundWebhook` ([outbound_webhooks](../../api/prisma/schema.prisma#L23099)) ([20](./20-automation-engine.md))
<!-- schema-section:end -->

API: CRUD pages and spaces, search, forms and responses. Webhooks: `docs.page_updated`, `docs.form_assigned`, `docs.form_submitted`.

## 11. Recommended MVP

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

* Spaces, pages, templates, versions, comments
* Visibility and permissions
* Onboarding checklists to Tasks
* Search
* AI question answering over pages

## 12. Phase 2

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

* Custom forms and anonymous responses
* Review cadence and stale detection
* Publishing to the customer help center
* AI page drafting
