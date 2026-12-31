# Customer Support

> Linear: [LOG-342](https://linear.app/logiqdev/issue/LOG-342/customer-support) · Status: Backlog · Assignee: Anna Zoi

> **Canonical for:** customer support: the unified support inbox and support Conversations (live chat, inbound email, widget, portal requests), Tickets and SLAs, support automation rules, ticket-to-task conversion, the customer-facing knowledge base and help center, support analytics and the AI support agent. Every **customer request** from the portal is a Ticket here.
>
> **Boundaries:** [12 Messaging](./12-messaging-team-communication.md) owns internal chat and project customer channels. [11 Communication Center](./11-communication-center.md) owns outbound email/SMS and campaigns. [06 Task Management](./06-task-management.md) owns the Task a ticket converts into. [02 CRM](./02-crm-sales-management.md) owns the customer record and the Customer 360 timeline. [15 Business Docs](./15-notion-business-docs.md) owns internal knowledge; this module owns the customer-facing knowledge base.
>
> **Depends on:** [01](./01-users-organizations-permissions.md) (LOG-406) for Members, Teams, Customer Portal Users, permissions, isolation, branch-level support (01 §38) · [02 CRM](./02-crm-sales-management.md) (LOG-404) · [05 Projects](./05-project-management.md) (LOG-405) · [06 Tasks](./06-task-management.md) (LOG-102) · [07 Customer Portal](./07-customer-portal.md) (LOG-103) as the customer surface · [17 Documents](./17-documents-file-management.md) (LOG-407) for attachments · [14 Notifications](./14-notifications-activity-center.md) (LOG-403) · [20 Automation Engine](./20-automation-engine.md) (LOG-410) for support workflows and SLA timers · [11 Communication Center](./11-communication-center.md) (LOG-106) for outbound email replies · [18 Time Tracking](./18-time-tracking.md) (LOG-408) for time on tickets.
>
> **Consumed by:** 07 Customer Portal (requests, chat, knowledge base), 05 Projects (§61 support activity), 02 CRM (timeline events), 06 Tasks (linked tickets, affected customers on releases).

Build a comprehensive, AI-powered customer support platform inspired by
Intercom. It is the single entry point for customer support requests,
connecting customers, Members, projects, tasks and all existing
application entities.

**Core principle: Do not duplicate existing functionality or entities.**
Reuse the existing customer records, organizations, contacts, users,
projects, tasks, files, notifications, and permission systems. The
support module should reference and extend these entities rather than
creating separate versions of them.

The system should provide a unified inbox for customer communication,
ticket management, live chat, automation, AI assistance, and customer
self-service.

<!-- schema-refs:start -->

## Data model (Prisma)

> Generated from [`api/prisma/schema.prisma`](../../api/prisma/schema.prisma) by `node docs/scripts/sync-feature-schema-refs.mjs` — do not edit by hand.
> Before implementing API or app code for this module, read these models in the schema and reuse the existing
> tables, enums and services of the modules listed under "Reuses". Never redefine a table owned by another module.

**Platform tables to reuse, not rebuild:** `audit_events` (activity & change history, [01](./01-users-organizations-permissions.md)) · `custom_field_definitions` (custom fields, [02](./02-crm-sales-management.md)) · `taggings` (tags, [02](./02-crm-sales-management.md)) · `saved_views` (saved views, [02](./02-crm-sales-management.md)) · `crm_notes` (notes, polymorphic by entity type, [02](./02-crm-sales-management.md)) · `number_sequences` (document numbering, [03](./03-proposal-quotation-generator.md)) · `signature_requests` (e-signatures, [04](./04-contracts.md)) · `provider_webhook_events` (idempotent provider webhooks, [08](./08-financial-management-stripe-integration.md))

### Owned tables (30)

| Model | Table | Schema line | Purpose |
| -- | -- | -- | -- |
| **Settings** | | | |
| `SupportSettings` | `support_settings` | [L15550](../../api/prisma/schema.prisma#L15550) | 13 §2, §3, §7 — per-organization support configuration: ticket numbering, auto-close / inactivity periods, CSAT, AI thresholds and approval requirements. Rul… |
| **Inboxes & channels** | | | |
| `SupportInbox` | `support_inboxes` | [L15603](../../api/prisma/schema.prisma#L15603) | 13 §1 — team / shared inbox. Conversations and tickets are routed into an inbox; an inbox can belong to a Team (01 §42) and to a Branch for branch-level supp… |
| `SupportChannel` | `support_channels` | [L15648](../../api/prisma/schema.prisma#L15648) | 13 §1, §5 — a connected channel feeding an inbox: inbound email address, website/in-app widget, live chat, portal request form, API. Widget appearance lives … |
| **Conversations** | | | |
| `SupportConversation` | `support_conversations` | [L15693](../../api/prisma/schema.prisma#L15693) | 13 §1, §14 — the communication thread between a customer and the team (chat, email, widget, portal). Identity resolves to a CRM Contact/Company (02) and/or a… |
| `SupportConversationParticipant` | `support_conversation_participants` | [L15792](../../api/prisma/schema.prisma#L15792) | 13 §1 — internal members collaborating on a conversation (assignee, collaborators, @mentioned); `last_read_at` drives agent-side read receipts and unread cou… |
| `SupportMessage` | `support_messages` | [L15809](../../api/prisma/schema.prisma#L15809) | 13 §1, §2, §3 — one message in a conversation: customer message, agent reply, private internal note, AI agent answer or system event. Outbound email replies … |
| `SupportMessageAttachment` | `support_message_attachments` | [L15875](../../api/prisma/schema.prisma#L15875) | 13 §1 — file and image attachments on a message are Documents (17 §2). |
| **Ticket configuration** | | | |
| `TicketStatus` | `ticket_statuses` | [L15895](../../api/prisma/schema.prisma#L15895) | 13 §2, §13 — configurable ticket statuses with workflow transitions (organization-wide). |
| `TicketCategory` | `ticket_categories` | [L15925](../../api/prisma/schema.prisma#L15925) | 13 §2, §3 — custom ticket categories (hierarchical) with routing defaults used by AI categorization and automation rules (20). |
| **SLA** | | | |
| `SlaPolicy` | `sla_policies` | [L15962](../../api/prisma/schema.prisma#L15962) | 13 §2, §7 — SLA policy: response/resolution targets per priority, business-hours handling and escalation. Timers and auto-escalation are executed by 20 sched… |
| `SlaPolicyTarget` | `sla_policy_targets` | [L15994](../../api/prisma/schema.prisma#L15994) | 13 §2 — targets per priority within a policy (minutes; null = not tracked). |
| **Ticket** | | | |
| `Ticket` | `tickets` | [L16014](../../api/prisma/schema.prisma#L16014) | 13 §2, §5, §14 — the structured support case: priority, SLA, status, ownership, resolution. Requester is a CRM Contact/Company (02) and/or a Customer Portal … |
| `TicketConversation` | `ticket_conversations` | [L16169](../../api/prisma/schema.prisma#L16169) | 13 §14 — additional conversations attached to a ticket (one conversation ↔ many tickets and vice versa). |
| `TicketStatusHistory` | `ticket_status_history` | [L16183](../../api/prisma/schema.prisma#L16183) | 13 §2, §9 — queryable status history for resolution-time, SLA and agent metrics. |
| `TicketSlaTimer` | `ticket_sla_timers` | [L16211](../../api/prisma/schema.prisma#L16211) | 13 §2, §7 — one SLA timer per metric per ticket; paused while the status pauses SLA. The due reminder / breach check is a 20 ScheduledJob. |
| `TicketRelation` | `ticket_relations` | [L16242](../../api/prisma/schema.prisma#L16242) | 13 §2, §3 — related / duplicate / blocking / same-incident relationships between tickets. |
| `TicketTaskLink` | `ticket_task_links` | [L16264](../../api/prisma/schema.prisma#L16264) | 13 §4, §14 — permanent link between a ticket and a Task (06): many tickets ↔ many tasks. Creation is idempotent via `idempotency_key`; status sync follows Su… |
| `TicketFollower` | `ticket_followers` | [L16291](../../api/prisma/schema.prisma#L16291) | 13 §2, §10 — members following a ticket for notifications (14). |
| `TicketAttachment` | `ticket_attachments` | [L16305](../../api/prisma/schema.prisma#L16305) | 13 §2, §5 — attachments on a ticket (beyond message attachments) are Documents (17); id only. |
| `SupportIncident` | `support_incidents` | [L16326](../../api/prisma/schema.prisma#L16326) | 13 §3, §9 — a grouped incident / recurring problem spanning several tickets (detected by AI or declared by an agent). Tickets point at it via Ticket.incident… |
| **CSAT** | | | |
| `SupportCsatRating` | `support_csat_ratings` | [L16364](../../api/prisma/schema.prisma#L16364) | 13 §9 — customer satisfaction rating requested on resolution (ticket or conversation). |
| **Canned responses** | | | |
| `SupportCannedResponse` | `support_canned_responses` | [L16399](../../api/prisma/schema.prisma#L16399) | 13 §1 — saved replies / response templates / macros with optional field actions. |
| **Knowledge base** | | | |
| `KnowledgeCategory` | `knowledge_categories` | [L16439](../../api/prisma/schema.prisma#L16439) | 13 §6 — categories / collections of the customer-facing help center (hierarchical). |
| `KnowledgeArticle` | `knowledge_articles` | [L16467](../../api/prisma/schema.prisma#L16467) | 13 §6 — help-center article (rich text, versions, feedback). Public articles are served by the help center and the portal (07); INTERNAL ones only to agents.… |
| `KnowledgeArticleVersion` | `knowledge_article_versions` | [L16540](../../api/prisma/schema.prisma#L16540) | 13 §6 — immutable article version history. |
| `KnowledgeArticleFeedback` | `knowledge_article_feedback` | [L16559](../../api/prisma/schema.prisma#L16559) | 13 §6 — ratings and feedback on an article from portal users, anonymous visitors or agents. |
| **AI** | | | |
| `SupportAiSession` | `support_ai_sessions` | [L16586](../../api/prisma/schema.prisma#L16586) | 13 §3 — an AI support-agent session on a conversation: first-line answers from the knowledge base and authorized data, information collection, ticket creatio… |
| `SupportAiSuggestion` | `support_ai_suggestions` | [L16621](../../api/prisma/schema.prisma#L16621) | 13 §3 — one AI output awaiting / past human review: classification, priority, assignment, reply draft, summary, translation, article recommendation, duplicat… |
| `SupportIncidentUpdate` | `support_incident_updates` | [L16662](../../api/prisma/schema.prisma#L16662) | 13 §5 — status-page style timeline entry of an incident. customer_visible entries are shown in the customer portal (07) and mirrored by the incident's Announ… |
| `SupportAgentProfile` | `support_agent_profiles` | [L16683](../../api/prisma/schema.prisma#L16683) | 13 §2 — per-member support routing profile: presence, capacity, skills and languages used by ROUND_ROBIN / LOAD_BALANCED / SKILL_BASED inboxes. Members edit … |

**Owned enums (27):** `SupportChannelType`, `SupportConversationStatus`, `SupportMessageKind`, `SupportCallDirection`, `SupportMessageDeliveryStatus`, `SupportParticipantRole`, `TicketPriority`, `TicketStatusCategory`, `TicketType`, `TicketSource`, `TicketRelationType`, `TicketTaskLinkKind`, `SlaMetric`, `SlaTimerStatus`, `SupportSentiment`, `KnowledgeArticleStatus`, `KnowledgeVisibility`, `SupportCannedResponseScope`, `SupportAiSessionStatus`, `SupportAiSuggestionKind`, `SupportAiSuggestionStatus`, `SupportIncidentStatus`, `SupportIncidentSeverity`, `SupportIncidentUpdateStatus`, `SupportRoutingStrategy`, `SupportAgentAvailability`, `SupportCsatScale`

### Reuses from other modules (foreign keys)

| Module | Model (table) | Referenced by |
| -- | -- | -- |
| [01](./01-users-organizations-permissions.md) | `Branch` (`branches`) | `SupportInbox.branch`, `Ticket.branch` |
| [01](./01-users-organizations-permissions.md) | `Membership` (`memberships`) | `KnowledgeArticle.author`, `SupportAgentProfile.membership`, `SupportAiSuggestion.reviewed_by`, `SupportCannedResponse.owner` +8 more |
| [01](./01-users-organizations-permissions.md) | `Organization` (`organizations`) | `KnowledgeArticle.organization`, `KnowledgeCategory.organization`, `SlaPolicy.organization`, `SupportAgentProfile.organization` +14 more |
| [01](./01-users-organizations-permissions.md) | `Team` (`teams`) | `SupportCannedResponse.team`, `SupportConversation.team`, `SupportInbox.team`, `Ticket.team` |
| [01](./01-users-organizations-permissions.md) | `User` (`users`) | `KnowledgeArticleFeedback.user`, `SupportConversation.customer`, `SupportCsatRating.rated_by`, `SupportMessage.author_user` +1 more |
| [02](./02-crm-sales-management.md) | `CrmCompany` (`crm_companies`) | `SupportConversation.company`, `Ticket.company` |
| [02](./02-crm-sales-management.md) | `CrmContact` (`crm_contacts`) | `SupportConversation.contact`, `SupportCsatRating.contact`, `Ticket.requester` |
| [05](./05-project-management.md) | `Project` (`projects`) | `KnowledgeArticle.project`, `SupportInbox.project`, `Ticket.project` |
| [05](./05-project-management.md) | `ProjectChangeRequest` (`project_change_requests`) | `Ticket.change_request` |
| [06](./06-task-management.md) | `Task` (`tasks`) | `TicketTaskLink.task` |
| [12](./12-messaging-team-communication.md) | `Message` (`messages`) | `Ticket.source_message` |

### Referenced by other modules

- [01](./01-users-organizations-permissions.md): `Membership`, `Organization`
- [05](./05-project-management.md): `ProjectIssue`
- [14](./14-notifications-activity-center.md): `Announcement`
- [15](./15-notion-business-docs.md): `WikiAiIndexEntry`
- [18](./18-time-tracking.md): `TimeEntry`, `Timer`

### Plain-id references from other modules

Columns in other modules that point at this module by plain string id or JSON (no Prisma relation). Keep them consistent when changing this module.

- `ProjectIssue.ticket_id` ([05](./05-project-management.md), [L6815](../../api/prisma/schema.prisma#L6815)) — Linked support ticket (13) when the issue originated from support; id only.
- `Release.notes` ([06](./06-task-management.md), [L7722](../../api/prisma/schema.prisma#L7722)) — Release notes (markdown), publishable to the portal (07) and knowledge base (13 §6).
- `Release.affected_company_ids` ([06](./06-task-management.md), [L7722](../../api/prisma/schema.prisma#L7722)) — Customers affected, derived from linked tickets (13 §4); CRM company ids.
- `CustomerPortalSettings.widget_settings` ([07](./07-customer-portal.md), [L7786](../../api/prisma/schema.prisma#L7786)) — Embedded widget configuration (support chat, request form) for customer sites (13 §5).
- `CommThread.support_conversation_id` ([11](./11-communication-center.md), [L12740](../../api/prisma/schema.prisma#L12740)) — 13 SupportConversation holding inbound replies; id only.
- `Channel.entity_type` ([12](./12-messaging-team-communication.md), [L14072](../../api/prisma/schema.prisma#L14072)) — 12 §7, §25 — associated business record for RECORD conversations (task, deal, ticket (13), proposal …).
- `Announcement.incident_id` ([14](./14-notifications-activity-center.md), [L17522](../../api/prisma/schema.prisma#L17522)) — 13 SupportIncident this announcement reports on, when any.
- `WikiPage.customer_visible` ([15](./15-notion-business-docs.md), [L18023](../../api/prisma/schema.prisma#L18023)) — 15 §4 — exposed through the Customer Portal (07) / help center (13 §6). Audited (15 §9).
- `WikiPage.help_center_article_id` ([15](./15-notion-business-docs.md), [L18023](../../api/prisma/schema.prisma#L18023)) — 13 §6 KnowledgeArticle view published from this page (13 owns the article; the page is the source); id only.
- `CustomForm.opens_at` ([15](./15-notion-business-docs.md), [L18510](../../api/prisma/schema.prisma#L18510)) — Automatic 06 Task / 13 Ticket creation is configured in 20 rules; this is the default hint shown there.
- `WikiAiIndexEntry.knowledge_article_id` ([15](./15-notion-business-docs.md), [L18693](../../api/prisma/schema.prisma#L18693)) — 13 §6 — source help-center article when source_type = KNOWLEDGE_ARTICLE; only PUBLISHED articles are indexed.
- `TimeEntry.ticket_id` ([18](./18-time-tracking.md), [L20410](../../api/prisma/schema.prisma#L20410)) — Support ticket (13 §4, 18 §8); the time spent on it is shown on the ticket.
- `Timer.ticket_id` ([18](./18-time-tracking.md), [L20540](../../api/prisma/schema.prisma#L20540)) — Support ticket (13 §4, 18 §4).
- `TimeSuggestion.ticket_id` ([18](./18-time-tracking.md), [L20623](../../api/prisma/schema.prisma#L20623)) — Support ticket (13); id only.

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

**Permission keys in the catalog today** (`api/prisma/seed/permission-catalog.ts`, 38 keys; `*` = sensitive):

| Resource key prefix | Actions |
| -- | -- |
| `support.ai` | configure*, use |
| `support.analytics` | read |
| `support.automation` | manage |
| `support.canned_responses` | manage |
| `support.conversations` | read, create, update, delete*, archive, export*, assign, reply, close |
| `support.csat` | read |
| `support.inboxes` | manage, read |
| `support.incidents` | publish* |
| `support.knowledge` | read, create, update, delete*, archive, export*, publish* |
| `support.settings` | manage |
| `support.sla_policies` | manage |
| `support.tickets` | merge, escalate, convert_to_task, read, create, update, delete*, archive, export*, assign |
| `support.trash` | manage* |

Definition of done for each resource of this module: permission keys in the catalog and in the role templates, seed re-run, REST endpoint, MCP tool, service-account and API-key access verified, webhook events and automation triggers declared, audit events written, tests for allow / deny / wrong scope / wrong organization.

<!-- access-channels:end -->

## 1. Unified Inbox & Conversations

<!-- schema-section:start -->
> **Schema:** `SupportCannedResponse` ([support_canned_responses](../../api/prisma/schema.prisma#L16399)) · `SupportChannel` ([support_channels](../../api/prisma/schema.prisma#L15648)) · `SupportConversation` ([support_conversations](../../api/prisma/schema.prisma#L15693)): `customer_last_read_at`, `merged_into_conversation_id`, `snoozed_until`, `split_from_conversation_id` · `SupportConversationParticipant` ([support_conversation_participants](../../api/prisma/schema.prisma#L15792)) · `SupportInbox` ([support_inboxes](../../api/prisma/schema.prisma#L15603)): `signature` · `SupportMessage` ([support_messages](../../api/prisma/schema.prisma#L15809)): `canned_response_id`, `mentions`, `organization_id`, `read_by_customer_at`, `search_vector` · `SupportMessageAttachment` ([support_message_attachments](../../api/prisma/schema.prisma#L15875)) · `SupportSettings` ([support_settings](../../api/prisma/schema.prisma#L15550)): `default_signature` · `Ticket` ([tickets](../../api/prisma/schema.prisma#L16014)): `search_vector` · enum `SupportCallDirection` ([L15337](../../api/prisma/schema.prisma#L15337)) · enum `SupportCannedResponseScope` ([L15456](../../api/prisma/schema.prisma#L15456)) · enum `SupportChannelType` ([L15309](../../api/prisma/schema.prisma#L15309)) · enum `SupportConversationStatus` ([L15320](../../api/prisma/schema.prisma#L15320)) · enum `SupportMessageDeliveryStatus` ([L15343](../../api/prisma/schema.prisma#L15343)) · enum `SupportMessageKind` ([L15328](../../api/prisma/schema.prisma#L15328)) · enum `SupportParticipantRole` ([L15352](../../api/prisma/schema.prisma#L15352))
<!-- schema-section:end -->

Create an Intercom-style unified inbox where all customer conversations
are accessible from one place.

* Unified conversation inbox
* Real-time live chat
* Website and in-app messaging
* Email conversations
* Email-to-ticket conversion
* Customer conversation history
* Conversation assignment to team members
* Team inboxes and shared inboxes
* Conversation ownership
* Internal team collaboration
* Private internal notes
* @mentions and team notifications
* Conversation tagging
* Conversation prioritization
* Conversation status (Open, Pending, Snoozed, Resolved)
* Conversation merging
* Conversation splitting
* Conversation transfers between teams
* Saved replies and response templates
* Canned responses
* Customer typing indicators
* Read receipts
* File and image attachments
* Conversation search and filters
* Full communication timeline per customer

All communication channels must connect to the same customer identity
and conversation history.

## 2. Support Ticket Management

<!-- schema-section:start -->
> **Schema:** `SlaPolicy` ([sla_policies](../../api/prisma/schema.prisma#L15962)) · `SlaPolicyTarget` ([sla_policy_targets](../../api/prisma/schema.prisma#L15994)) · `SupportAgentProfile` ([support_agent_profiles](../../api/prisma/schema.prisma#L16683)) · `SupportInbox` ([support_inboxes](../../api/prisma/schema.prisma#L15603)): `default_assignee_membership_id` · `SupportMessage` ([support_messages](../../api/prisma/schema.prisma#L15809)) · `SupportSettings` ([support_settings](../../api/prisma/schema.prisma#L15550)) · `Ticket` ([tickets](../../api/prisma/schema.prisma#L16014)): `number`, `search_vector` · `TicketAttachment` ([ticket_attachments](../../api/prisma/schema.prisma#L16305)) · `TicketCategory` ([ticket_categories](../../api/prisma/schema.prisma#L15925)) · `TicketFollower` ([ticket_followers](../../api/prisma/schema.prisma#L16291)) · `TicketRelation` ([ticket_relations](../../api/prisma/schema.prisma#L16242)) · `TicketSlaTimer` ([ticket_sla_timers](../../api/prisma/schema.prisma#L16211)) · `TicketStatus` ([ticket_statuses](../../api/prisma/schema.prisma#L15895)): `pauses_sla` · `TicketStatusHistory` ([ticket_status_history](../../api/prisma/schema.prisma#L16183)) · enum `SlaMetric` ([L15417](../../api/prisma/schema.prisma#L15417)) · enum `SlaTimerStatus` ([L15424](../../api/prisma/schema.prisma#L15424)) · enum `SupportAgentAvailability` ([L15534](../../api/prisma/schema.prisma#L15534)) · enum `SupportMessageKind` ([L15328](../../api/prisma/schema.prisma#L15328)) · enum `SupportRoutingStrategy` ([L15526](../../api/prisma/schema.prisma#L15526)) · enum `TicketPriority` ([L15359](../../api/prisma/schema.prisma#L15359)) · enum `TicketRelationType` ([L15403](../../api/prisma/schema.prisma#L15403)) · enum `TicketSource` ([L15389](../../api/prisma/schema.prisma#L15389)) · enum `TicketStatusCategory` ([L15367](../../api/prisma/schema.prisma#L15367))
<!-- schema-section:end -->

Implement a complete ticket management system integrated with the
unified inbox.

* Automatic ticket number generation
* Ticket creation from conversations, emails, forms, and customer
  portal
* Ticket status and lifecycle management
* Priority levels (Low, Normal, High, Urgent)
* Custom ticket categories
* Custom ticket fields
* Ticket assignment to users and teams
* Ticket ownership and reassignment
* SLA policies and tracking
* First response time tracking
* Resolution time tracking
* Time spent on the ticket (18 §8): agents start a timer or log time on the ticket; the ticket shows the total and billable time logged by everyone (`time_spent` on the ticket detail and on `support_tickets_get`)
* Escalation rules
* Customer replies
* Internal notes
* Attachments
* Ticket history and audit trail
* Ticket relationships and dependencies
* Related tickets
* Duplicate ticket detection
* Ticket merging
* Bulk ticket operations
* Automated ticket routing
* Custom views and saved filters

Tickets must be connected to the existing Customer, Contact,
Organization, Project, and Task entities wherever applicable.

**Routing and agent profile.** `SupportInbox.routing_strategy` is the enum `SupportRoutingStrategy` (MANUAL, ROUND_ROBIN, LOAD_BALANCED, SKILL_BASED). `SupportAgentProfile` holds per member availability (ONLINE, AWAY, OFFLINE), `max_open_conversations`, skills, languages and `last_assigned_at`; members edit their own, managers need `support.inboxes.manage`. Pickers read inboxes with `support.inboxes.read`.

## 3. AI-Powered Support (JEV -- Typesafe AI Model)

<!-- schema-section:start -->
> **Schema:** `SupportAiSession` ([support_ai_sessions](../../api/prisma/schema.prisma#L16586)) · `SupportAiSuggestion` ([support_ai_suggestions](../../api/prisma/schema.prisma#L16621)) · `SupportChannel` ([support_channels](../../api/prisma/schema.prisma#L15648)): `ai_agent_enabled` · `SupportConversation` ([support_conversations](../../api/prisma/schema.prisma#L15693)): `ai_summary`, `language` · `SupportIncident` ([support_incidents](../../api/prisma/schema.prisma#L16326)) · `SupportMessage` ([support_messages](../../api/prisma/schema.prisma#L15809)): `ai_suggestion_id`, `language` · `SupportSettings` ([support_settings](../../api/prisma/schema.prisma#L15550)): `ai_agent_enabled`, `ai_auto_classify_threshold`, `ai_handover_after_turns`, `ai_model`, `ai_require_task_approval` · `Ticket` ([tickets](../../api/prisma/schema.prisma#L16014)): `ai_complexity` · `TicketCategory` ([ticket_categories](../../api/prisma/schema.prisma#L15925)): `ai_hints` · `TicketRelation` ([ticket_relations](../../api/prisma/schema.prisma#L16242)): `detected_by_ai` · `TicketTaskLink` ([ticket_task_links](../../api/prisma/schema.prisma#L16264)): `ai_suggestion_id` · enum `SupportAiSessionStatus` ([L15463](../../api/prisma/schema.prisma#L15463)) · enum `SupportAiSuggestionKind` ([L15472](../../api/prisma/schema.prisma#L15472)) · enum `SupportAiSuggestionStatus` ([L15494](../../api/prisma/schema.prisma#L15494)) · enum `SupportIncidentStatus` ([L15503](../../api/prisma/schema.prisma#L15503)) · enum `SupportSentiment` ([L15433](../../api/prisma/schema.prisma#L15433)) · enum `TicketRelationType` ([L15403](../../api/prisma/schema.prisma#L15403)) · enum `TicketType` ([L15377](../../api/prisma/schema.prisma#L15377))
<!-- schema-section:end -->

Integrate the JEV model from Typesafe AI as the primary AI intelligence
layer for support operations.

AI should assist both customers and support agents, with human oversight
and configurable automation.

### AI ticket categorization

* Automatically identify ticket categories.
* Classify the issue type and subcategory.
* Detect technical bugs, feature requests, billing questions, account
  issues, and general inquiries.
* Identify urgency and suggested priority.
* Detect sentiment and customer frustration.
* Extract relevant entities, products, projects, and affected
  features.
* Identify duplicate or related tickets.
* Suggest the appropriate team and assignee.
* Estimate issue complexity.
* Detect potential SLA breaches.
* Provide confidence scores for classifications.

### AI conversation assistance

* Generate suggested customer replies.
* Summarize long conversations.
* Generate conversation summaries when transferring ownership.
* Suggest relevant knowledge-base articles.
* Identify missing information and ask follow-up questions.
* Translate customer messages.
* Detect language automatically.
* Improve and rewrite agent responses.
* Recommend troubleshooting steps.
* Extract action items from conversations.
* Identify feature requests and product feedback.

### AI customer support agent

* Provide automated first-line customer support.
* Answer questions using the knowledge base and authorized application
  data.
* Guide customers through troubleshooting.
* Retrieve relevant customer, project, and task information according
  to permissions.
* Collect information before escalating to a human.
* Automatically create tickets when human assistance is required.
* Escalate sensitive, uncertain, or complex issues.
* Maintain conversation context when handing over to a human agent.

### AI automation and intelligence

* Automatically categorize incoming tickets.
* Recommend or execute ticket assignments based on configurable rules.
* Detect recurring problems.
* Identify emerging product issues.
* Group tickets related to the same incident.
* Suggest task creation for technical issues.
* Generate structured bug reports.
* Identify potential knowledge-base gaps.
* Analyze customer feedback.
* Generate support performance insights.

All AI actions should support configurable confidence thresholds,
permissions, human approval, and audit logging.

## 4. Automatic Ticket-to-Task & Issue Creation

<!-- schema-section:start -->
> **Schema:** `SupportSettings` ([support_settings](../../api/prisma/schema.prisma#L15550)): `ai_require_task_approval`, `default_task_type_id`, `task_priority_mapping`, `task_status_sync_mapping` · `TicketCategory` ([ticket_categories](../../api/prisma/schema.prisma#L15925)): `default_project_id` · `TicketStatusHistory` ([ticket_status_history](../../api/prisma/schema.prisma#L16183)): `changed_via` · `TicketTaskLink` ([ticket_task_links](../../api/prisma/schema.prisma#L16264)): `idempotency_key`, `last_synced_task_status`, `sync_status` · enum `TicketTaskLinkKind` ([L15411](../../api/prisma/schema.prisma#L15411)) — other modules: `Release` ([releases](../../api/prisma/schema.prisma#L7722)): `affected_company_ids` ([06](./06-task-management.md)) · `TaskLink` ([task_links](../../api/prisma/schema.prisma#L7665)) ([06](./06-task-management.md)) · `TimeEntry` ([time_entries](../../api/prisma/schema.prisma#L20410)): `ticket_id` ([18](./18-time-tracking.md)) · `Timer` ([timers](../../api/prisma/schema.prisma#L20540)): `ticket_id` ([18](./18-time-tracking.md))
<!-- schema-section:end -->

This is a critical integration with the existing Task Manager.

Allow support tickets to be converted into actionable tasks or technical
issues without manually recreating information.

### Automatic issue creation workflow

 1. A customer reports a bug through live chat, email, or the support
    portal.
 2. JEV analyzes the conversation and identifies it as a potential
    technical issue.
 3. AI extracts the problem description, reproduction steps, expected
    behavior, actual behavior, affected functionality, and relevant
    attachments.
 4. The system checks the existing Task Manager for duplicate or related
    issues.
 5. AI recommends the appropriate project, task type, priority, and
    development team.
 6. Based on automation settings, the system either requests approval or
    automatically creates the task.
 7. The task is created in the existing Task Manager.
 8. The task maintains a permanent relationship with the original
    support ticket and customer.
 9. Developers work on the issue using the existing task management
    functionality.
10. Task status changes synchronize with the support ticket.
11. When the issue is fixed, the support team is notified.
12. The customer receives an update and the ticket can be resolved.

### Ticket-to-task integration capabilities

* One-click conversion of tickets into tasks.
* Automatic issue creation based on AI classification.
* Configurable automatic creation rules.
* Manual approval before task creation.
* Duplicate issue detection.
* Link multiple tickets to one task.
* Link multiple tasks to one ticket.
* Create tasks inside existing projects.
* Select existing project automatically using AI.
* Map ticket priority to task priority.
* Transfer descriptions, attachments, and relevant conversation
  context.
* Preserve customer and ticket references.
* Synchronize task and ticket statuses.
* Notify agents when development updates occur.
* Notify customers when fixes are released.
* Track which customers are affected by an issue.
* Reopen support tickets when necessary.

**Important:** Creating a task must use the existing Task Manager
entities and workflows. Do not implement a second task management system
inside Support.

## 5. Customer Portal Integration

<!-- schema-section:start -->
> **Schema:** `SupportChannel` ([support_channels](../../api/prisma/schema.prisma#L15648)) · `SupportConversation` ([support_conversations](../../api/prisma/schema.prisma#L15693)): `external_user_id` · `SupportIncident` ([support_incidents](../../api/prisma/schema.prisma#L16326)): `affected_services` · `SupportIncidentUpdate` ([support_incident_updates](../../api/prisma/schema.prisma#L16662)) · `Ticket` ([tickets](../../api/prisma/schema.prisma#L16014)): `customer_visible` · `TicketAttachment` ([ticket_attachments](../../api/prisma/schema.prisma#L16305)): `added_by_user_id` · `TicketStatus` ([ticket_statuses](../../api/prisma/schema.prisma#L15895)): `customer_label` · enum `SupportChannelType` ([L15309](../../api/prisma/schema.prisma#L15309)) · enum `SupportIncidentSeverity` ([L15511](../../api/prisma/schema.prisma#L15511)) · enum `SupportIncidentUpdateStatus` ([L15518](../../api/prisma/schema.prisma#L15518)) · enum `TicketType` ([L15377](../../api/prisma/schema.prisma#L15377)) — other modules: `Announcement` ([announcements](../../api/prisma/schema.prisma#L17522)) ([14](./14-notifications-activity-center.md)) · `CustomerPortalSettings` ([customer_portal_settings](../../api/prisma/schema.prisma#L7786)): `widget_settings` ([07](./07-customer-portal.md))
<!-- schema-section:end -->

> Surface defined by → [07 Customer Portal](./07-customer-portal.md) §5 · Linear LOG-103. Identity defined by → 01 §79.

Support defines the request and ticket capabilities; the Customer Portal
surfaces them. Customers never create Tasks directly: every portal
request (feature request, bug report, change request, question) is a
Ticket here, and the agency converts it to a Task (06) or Project Change
Request (05 §45).

* Submit support requests.
* Create and view tickets.
* Track ticket status.
* Reply to existing tickets.
* Upload attachments.
* View conversation history.
* Access knowledge-base articles.
* Search FAQs.
* View announcements and service updates.
* Submit feature requests.
* View relevant project updates where authorized.
* Receive notifications about ticket changes.
* Access support through an embedded messaging widget.

Customer access must respect existing organization membership, roles,
permissions, and data isolation.

**Incidents and service announcements.** `SupportIncident` carries `severity` (MINOR, MAJOR, CRITICAL) and `affected_services`. Status-page style entries are `SupportIncidentUpdate` rows (INVESTIGATING, IDENTIFIED, MONITORING, RESOLVED, `customer_visible`). The portal announcement is a 14 `Announcement` with `portal_visible` and `incident_id`; publishing customer-visible updates or the announcement needs `support.incidents.publish*`.

## 6. Knowledge Base & Help Center

<!-- schema-section:start -->
> **Schema:** `KnowledgeArticle` ([knowledge_articles](../../api/prisma/schema.prisma#L16467)): `ai_generated`, `is_faq`, `search_vector`, `translation_group_id`, `view_count` · `KnowledgeArticleFeedback` ([knowledge_article_feedback](../../api/prisma/schema.prisma#L16559)) · `KnowledgeArticleVersion` ([knowledge_article_versions](../../api/prisma/schema.prisma#L16540)) · `KnowledgeCategory` ([knowledge_categories](../../api/prisma/schema.prisma#L16439)) · `SupportIncident` ([support_incidents](../../api/prisma/schema.prisma#L16326)): `knowledge_article_id` · enum `KnowledgeArticleStatus` ([L15441](../../api/prisma/schema.prisma#L15441)) · enum `KnowledgeVisibility` ([L15449](../../api/prisma/schema.prisma#L15449)) — other modules: `Release` ([releases](../../api/prisma/schema.prisma#L7722)): `notes` ([06](./06-task-management.md)) · `WikiAiIndexEntry` ([wiki_ai_index_entries](../../api/prisma/schema.prisma#L18693)): `knowledge_article_id` ([15](./15-notion-business-docs.md)) · `WikiPage` ([wiki_pages](../../api/prisma/schema.prisma#L18023)): `customer_visible`, `help_center_article_id` ([15](./15-notion-business-docs.md))
<!-- schema-section:end -->

Build an integrated knowledge management system.

* Public and private articles.
* Categories and collections.
* Article version history.
* Rich-text editor.
* Images, videos, and attachments.
* Search functionality.
* Article ratings and feedback.
* Frequently asked questions.
* Related article suggestions.
* AI-generated article drafts.
* AI-powered semantic search.
* Automatic article recommendations during conversations.
* Identify knowledge gaps from recurring tickets.
* Suggest new documentation based on resolved issues.
* Control public and internal article visibility.

JEV should use approved knowledge-base content as a primary source for
customer-facing answers.

**Translations.** Articles that translate each other share `KnowledgeArticle.translation_group_id`; it is unique together with `locale`.

**Knowledge bases per project (planned, §15).** Articles will belong to a knowledge base: the organization's own, or one per client project. One article can be shared into several knowledge bases. It can be delivered into the client's own product (hosted help center, widget, read API, llms.txt, Git sync) and handed over to the client. The AI support agent retrieves only from the knowledge bases of the conversation's project. See §15.

## 7. Automation & Workflows

<!-- schema-section:start -->
> **Schema:** `SlaPolicy` ([sla_policies](../../api/prisma/schema.prisma#L15962)): `at_risk_threshold_percent`, `escalation_rule_ids` · `SupportInbox` ([support_inboxes](../../api/prisma/schema.prisma#L15603)): `auto_reply_body` · `SupportMessage` ([support_messages](../../api/prisma/schema.prisma#L15809)): `is_auto_reply` · `SupportSettings` ([support_settings](../../api/prisma/schema.prisma#L15550)): `auto_close_after_days`, `inactivity_after_hours`, `reopen_window_days` · `Ticket` ([tickets](../../api/prisma/schema.prisma#L16014)): `auto_close_at`, `inactive_since` · `TicketSlaTimer` ([ticket_sla_timers](../../api/prisma/schema.prisma#L16211)) · `TicketStatusHistory` ([ticket_status_history](../../api/prisma/schema.prisma#L16183)): `changed_via` · enum `SlaTimerStatus` ([L15424](../../api/prisma/schema.prisma#L15424))
<!-- schema-section:end -->

> Engine defined by → [20 Automation Engine](./20-automation-engine.md) · Linear LOG-410. Support declares its triggers (ticket created, SLA at risk, inactivity, AI classification completed) and actions (assign, route, respond, close, reopen, create task) and registers SLA timers and auto-close as scheduled jobs. It does not implement its own rules runtime.

Support-specific rules should cover:

* Automatic ticket categorization.
* Assignment rules.
* Priority-based routing.
* SLA escalation.
* Automatic responses.
* Follow-up reminders.
* Ticket status automation.
* Customer notification workflows.
* Inactivity detection.
* Automatic ticket closure after configurable periods.
* Reopen rules.
* Duplicate ticket detection.
* AI-triggered workflows.
* Event-based automation.
* Conditional workflows.
* Time-based workflows.
* Workflow execution history.

Allow administrators to create custom automation rules without writing
code.

## 8. Customer Timeline & Unified Activity

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

> Defined by → [02 CRM](./02-crm-sales-management.md) §18 (Customer 360 view) and §34 · Linear LOG-404.

The unified customer timeline is the CRM Customer 360 view. Support
contributes its events to it and displays it inside the support inbox;
it does not build a second timeline. Support contributes:

* Support conversations.
* Support tickets.
* Emails.
* Internal notes.
* Customer interactions.
* Related projects.
* Related tasks.
* Feature requests.
* Meetings and relevant activities.
* Notifications.
* Important status changes.

Use existing customer and organization records as the source of truth.

Support agents should be able to understand the customer's history,
active projects, outstanding tasks, and previous issues without
switching between disconnected modules.

## 9. Support Analytics & Reporting

<!-- schema-section:start -->
> **Schema:** `KnowledgeArticle` ([knowledge_articles](../../api/prisma/schema.prisma#L16467)): `view_count` · `SupportAiSuggestion` ([support_ai_suggestions](../../api/prisma/schema.prisma#L16621)): `was_correct` · `SupportChannel` ([support_channels](../../api/prisma/schema.prisma#L15648)): `csat_enabled` · `SupportCsatRating` ([support_csat_ratings](../../api/prisma/schema.prisma#L16364)) · `SupportIncident` ([support_incidents](../../api/prisma/schema.prisma#L16326)) · `SupportMessage` ([support_messages](../../api/prisma/schema.prisma#L15809)): `is_first_response` · `SupportSettings` ([support_settings](../../api/prisma/schema.prisma#L15550)): `csat_enabled` · `Ticket` ([tickets](../../api/prisma/schema.prisma#L16014)): `resolved_by_ai` · `TicketStatusHistory` ([ticket_status_history](../../api/prisma/schema.prisma#L16183)) · enum `SupportCsatScale` ([L15541](../../api/prisma/schema.prisma#L15541)) · enum `SupportIncidentStatus` ([L15503](../../api/prisma/schema.prisma#L15503))
<!-- schema-section:end -->

Provide dashboards and reports for support operations.

* Total conversations.
* Total tickets.
* Open and unresolved tickets.
* Ticket volume over time.
* Average first response time.
* Average resolution time.
* SLA compliance.
* SLA breach rate.
* Customer satisfaction (CSAT).
* Agent performance.
* Team performance.
* Ticket distribution by category.
* Ticket distribution by priority.
* Ticket sources and channels.
* AI resolution rate.
* AI classification accuracy.
* Automated versus manual ticket handling.
* Recurring problems.
* Most reported product bugs.
* Feature request trends.
* Customer sentiment trends.
* Development issues generated from support tickets.
* Time from ticket creation to development resolution.

Provide filters by date, team, agent, customer, organization, project,
and ticket category.

**CSAT survey definition.** `SupportSettings.csat_scale` (STARS_5 or THUMBS), `csat_question`, `csat_thank_you` and `csat_follow_up_threshold` define the survey; `SupportChannel.csat_enabled` switches it per channel. Thumbs are stored in `SupportCsatRating.rating` as 1 or 5.

## 10. Notifications & Communication

<!-- schema-section:start -->
> **Schema:** `TicketFollower` ([ticket_followers](../../api/prisma/schema.prisma#L16291)) · enum `SupportMessageDeliveryStatus` ([L15343](../../api/prisma/schema.prisma#L15343))
<!-- schema-section:end -->

> Engine defined by → [14 Notifications & Activity Center](./14-notifications-activity-center.md) · Linear LOG-403. Outbound email replies are sent through [11 Communication Center](./11-communication-center.md).

Support emits these events:

* New ticket notifications.
* New customer replies.
* Assignment notifications.
* Internal mentions.
* SLA warnings.
* Escalation notifications.
* Task creation notifications.
* Developer updates.
* Task completion notifications.
* Customer resolution notifications.
* Follow-up reminders.

Support configurable in-app, email, and other existing notification
channels.

## 11. Integrations & Shared Application Entities

<!-- schema-section:start -->
> **Schema:** other modules: `OutboundWebhook` ([outbound_webhooks](../../api/prisma/schema.prisma#L23027)) ([20](./20-automation-engine.md))
<!-- schema-section:end -->

The Support module must be fully interconnected with the rest of the
application.

Reuse existing entities and services:

* **Customers & CRM:** Shared customer profiles, contacts,
  organizations, and customer history.
* **Task Manager:** Direct ticket-to-task conversion and bidirectional
  status synchronization.
* **Projects:** Link tickets to existing projects and their
  development work.
* **Users & Teams:** 01 Members, roles, permissions, Teams, Customer
  Portal Users.
* **Files & Attachments:** 17 Documents & File Management.
* **Notifications:** 14 Notifications & Activity Center.
* **Communication:** 11 Communication Center for outbound email/SMS;
  12 Messaging for internal discussion of a ticket (12 §60).
* **AI Infrastructure:** the shared AI integration layer
  (`docs/Product_Specification.md` §6). Support uses JEV from Typesafe
  AI as its model through that layer; other modules may use other
  models behind the same layer.
* **Knowledge Base:** this module owns the customer-facing knowledge
  base (§6); internal knowledge is 15 Business Docs.
* **Automation Engine:** 20 Automation Engine.
* **Analytics:** support metrics are exposed to platform reporting.

Avoid creating duplicate customer records, task entities, project
entities, user records, file storage, notification systems, or AI
infrastructure.

## 12. Example End-to-End Workflow

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

**Customer reports a bug → AI identifies the issue → Support ticket →**
**Duplicate detection → Existing project identified → Development task**
**automatically created → Developer assigned → Fix implemented → Task**
**completed → Support ticket updated → Customer notified → Ticket**
**resolved.**

The customer, support agent, and developer should all see the relevant
information and status updates from their respective application
modules.

## 13. Architecture & Implementation Requirements

<!-- schema-section:start -->
> **Schema:** `TicketStatus` ([ticket_statuses](../../api/prisma/schema.prisma#L15895)) · `TicketTaskLink` ([ticket_task_links](../../api/prisma/schema.prisma#L16264)): `idempotency_key` · enum `TicketStatusCategory` ([L15367](../../api/prisma/schema.prisma#L15367)) — other modules: `Permission` ([permissions](../../api/prisma/schema.prisma#L1818)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

* Treat Support as a first-class application module.
* Build the unified inbox around conversations, with tickets as
  structured support records.
* Maintain shared entity references rather than duplicating existing
  records.
* Use the existing authentication, authorization, and organization
  isolation systems.
* Use real-time event-driven communication where appropriate.
* Maintain a complete audit trail.
* Support configurable custom fields and statuses.
* Provide APIs and webhooks for external integrations.
* Design for multiple support teams and organizations.
* Make AI functionality modular and configurable.
* Use JEV from Typesafe AI for classification, extraction,
  recommendations, and AI-assisted workflows.
* Make all AI operations observable, permission-aware, and auditable.
* Support human approval for sensitive or high-impact actions.
* Ensure ticket-to-task conversion is transactional and prevents
  accidental duplicate task creation.
* Synchronize related entities through explicit events and
  relationships rather than creating competing sources of truth.

## 14. Core Data Model & Relationship Principles

<!-- schema-section:start -->
> **Schema:** `SupportConversation` ([support_conversations](../../api/prisma/schema.prisma#L15693)) · `Ticket` ([tickets](../../api/prisma/schema.prisma#L16014)) · `TicketConversation` ([ticket_conversations](../../api/prisma/schema.prisma#L16169)) · `TicketTaskLink` ([ticket_task_links](../../api/prisma/schema.prisma#L16264))
<!-- schema-section:end -->

Keep three distinct concepts:

* **Conversation:** The communication thread between the customer and
  your team.
* **Ticket:** The structured support case, with priority, SLA, status,
  ownership, and resolution.
* **Task/Issue:** The actual work required to solve the problem,
  managed exclusively by the existing Task Manager.

One conversation can have multiple tickets, and multiple tickets can
point to the same development issue. A ticket may also be associated
with multiple conversations or tasks when the workflow requires it.

Use references to existing customer, contact, organization, project,
task, user, team, and file records. Do not create parallel versions of
those entities.

Ticket-to-task creation should be idempotent and protected against
duplicate submissions. Store the relationship and source references so
that updates can be traced in both modules. Synchronization should use
explicit, auditable events and clearly defined status mappings; avoid
uncontrolled update loops.

## 15. Project Knowledge Bases & Client Handover

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

> **Status:** planned, spec only. The tables below are proposed and not yet in `schema.prisma`. Building this extends `KnowledgeArticle` / `KnowledgeCategory` (§6). It does not create a parallel article store.

### Problem

We build and run software for clients. Every client product needs help articles: how-tos, FAQs, troubleshooting and release notes. Today these articles have three homes that drift apart:

* **Our side.** Support agents and the AI support agent (§3) need the articles to answer tickets for that client's product.
* **The client's side.** The client wants the same articles inside their own product, for example a help page, an in-app widget or their own chatbot. Some clients take the product over and keep the help content up to date themselves.
* **The portal.** Customer users read the articles in the Customer Portal (07).

One article must serve all three places. Nobody should copy text between systems, and the client must be able to take the articles with them.

### Core concepts

* **Knowledge base (`KnowledgeBase`).** A named collection of categories and articles with one owner scope:
  * `ORGANIZATION`: our own help content (today's single help center, §6). Each organization has exactly one, created automatically.
  * `PROJECT`: help content for one client product. It is linked to a 05 Project and through it to the 02 customer Company. A project has at most one knowledge base. It can be created from the project workspace (05 §34) or from a project template.
* **Article home.** Every `KnowledgeArticle` belongs to exactly one knowledge base (`knowledge_base_id`, required). `KnowledgeCategory` gets the same column.
* **Shared articles (`KnowledgeArticleShare`).** One article can appear in other knowledge bases without being copied. A typical case is a generic "Reset your password" or "Invite a teammate" article that is the same for every client built on our stack. A share is either:
  * `FOLLOW_LATEST`: the target always shows the source's current published version, or
  * `PINNED`: the target shows one version (`pinned_version`) until someone moves the pin. This suits a client that must review changes before they go live.
  The target knowledge base can override the title, category and sort order. The body always comes from the source. **Fork** turns a share into a separate copy that the target owns (for example before handover), and the copy keeps `forked_from_article_id`.
* **Audience inside an article.** Articles keep `visibility` (PUBLIC, CUSTOMERS, INTERNAL). Inside a public article, `:::internal` blocks hold agent-only notes, such as known causes, log locations or links to runbooks. Those blocks are stripped from every external output: portal, public API, widget, export, Git sync and llms.txt. They stay visible to agents and to our AI.

### Where the articles go (delivery channels)

All channels read the same published versions. A knowledge base turns each channel on separately.

| Channel | For | How |
| -- | -- | -- |
| Support inbox and AI agent (§3) | Our agents and JEV | Retrieval is scoped automatically (see "Data for support AI" below) |
| In-app assistant and MCP | Our members and their agents | MCP tools `support_knowledge_*` with a `knowledge_base_id` filter |
| Customer Portal (07) | The client's portal users | The project's knowledge base appears under the project. CUSTOMERS-visibility articles need a portal login |
| Hosted help center | The client's end users | `/help/:orgSlug/:kbSlug`, or a custom domain such as `help.client.com` (verified CNAME, automatic TLS). The client's logo, colors and light/dark theme. SEO metadata per article |
| Embeddable widget | The client's end users, inside the client's app | One script tag with a **publishable key**: search, article view, "Was this helpful?" and an optional "Contact support" button that opens a §1 conversation on the project's inbox |
| Headless read API | The client's developers | `GET /public/kb/:kbId/articles…` with a publishable key. Read-only, PUBLIC articles only, CORS limited to the allowed origins, rate-limited, ETag/`If-None-Match`, `updated_since` for incremental sync |
| `llms.txt` / `llms-full.txt` | The client's own AI agents | Served per hosted help center and per article (`…/llms.txt`), the same convention as our Guide |
| Webhooks (20) | The client's systems | `support.knowledge_article.published`, `.updated`, `.archived` with the knowledge base id, so the client can rebuild a static site or reindex their own bot |
| Git sync (optional extra) | The client's repo (docs-as-code) | Optional, like the widget: only for clients whose developers want the articles as Markdown files in their own repository. See below |
| Export | Handover or backup | ZIP of Markdown with frontmatter (same format as our `api/src/assets/help/_authoring.md`), images in `assets/`, plus `manifest.json`. Also JSON and a static HTML site |

**Publishable key.** This is a read-only credential for one knowledge base (01 §75 API key, kind `KNOWLEDGE_PUBLISHABLE`, scope = that knowledge base, permission `support.knowledge.read` limited to PUBLIC articles). It is safe to put in browser code. It can be rotated and revoked, and its usage is counted.

### Git sync (docs-as-code, optional)

Git sync is an **optional extra delivery channel**, turned on per knowledge base like the widget or the hosted help center. Most clients never need it: the portal, widget, read API and ZIP export already let them use and take the articles. It is for clients whose developers want help content next to the code, usually after handover. A project knowledge base can link one Git repository and path (for example `docs/help/**`). The repository access token (GitHub or GitLab, fine-grained and limited to that repo) is a credential vault entry (17 §12) of the project. It is never stored in plain text, never returned by the API and never given to the AI.

* **Mode `PUSH`.** Publishing in the OS commits the Markdown to a branch and opens a pull request (or commits directly, if configured).
* **Mode `PULL`.** A push to the repo, through a webhook or a 15-minute poll, imports changed files as new article versions. They land as `IN_REVIEW` or as `PUBLISHED`, depending on `auto_publish_from_git`.
* **Mode `TWO_WAY`.** Both directions. Every article stores `git_path` and `git_last_sha`. When both sides changed since the last sync, the article is marked `SYNC_CONFLICT`. An editor resolves it in a side-by-side diff, and nothing is overwritten silently.
* Frontmatter carries `id`, `title`, `slug`, `category`, `visibility`, `locale`, `translation_of`, `keywords` and `related`. Unknown keys are kept and round-tripped.
* Shared articles (`FOLLOW_LATEST`) are written to the repo as read-only copies with `source: shared`. A change to them in the repo is rejected with a clear message until the share is forked.

### Ownership modes and handover

`KnowledgeBase.management_mode` says who edits:

* **`MANAGED`** (default). Our members edit. The client reads, rates and comments from the portal.
* **`CO_MANAGED`.** Portal users with the portal permission `portal.knowledge.edit` can propose edits, which arrive as `IN_REVIEW` versions, and optionally publish. Our members review in the same queue as AI drafts.
* **`CLIENT_OWNED`.** After handover, the client is the editor. Git sync usually becomes `PULL` from the client's repo. Our members become readers by default.

**Handover flow** (part of project handover, 05 §72, and closeout, 05 §103):

1. An admin with `support.knowledge.handover*` starts the handover from the knowledge base settings or from the project closeout checklist.
2. Checklist: forks every `FOLLOW_LATEST` share that the client must keep, flags INTERNAL articles and `:::internal` blocks (they are **not** handed over unless explicitly included), shows the publishable keys and the custom domain, and shows the repo target.
3. Choose what we keep after handover:
   * **Keep support access** (default when a 04 support or maintenance contract is active): we keep read access, and the AI support agent keeps answering from the client-owned articles through PULL sync.
   * **Detach**: final export, publishable keys rotated or revoked, hosted help center switched off or redirected, and the knowledge base archived on our side after `retention_days`.
4. Result: a final export (ZIP), a signed handover record (04 e-signature optional), audit `support.knowledge_base.handed_over`, and a timeline event on the project (05) and the customer (02).

When a 04 support contract ends, a 20 automation rule can propose **Detach**.

### Data for support AI (scoped retrieval)

* Articles are chunked and embedded through the existing AI index (`WikiAiIndexEntry.knowledge_article_id`, 15 §6). Each chunk records `knowledge_base_id`, `visibility` and its version.
* Each request retrieves from a fixed set of sources:
  * A conversation or ticket linked to a project (or to a customer with exactly one active project) retrieves from that **project's knowledge base**, the **organization knowledge base**, and articles **shared into** that project.
  * Without a project link, it retrieves from the organization knowledge base only. The agent is asked to pick the project when the customer has several.
  * **Another customer's project knowledge base is never retrieved**, not even internal chunks. This is a hard filter in the query, not a prompt instruction, and it is tested like tenant isolation.
* Customer-facing AI answers use PUBLIC and CUSTOMERS chunks without `:::internal` blocks. Agent-assist suggestions (§3) may also use INTERNAL content, labeled "internal".
* Every AI answer cites its articles. The citations link to the right channel: portal, hosted help center or agent view.
* **Knowledge gaps per project.** Recurring tickets on a project without a matching article raise a suggestion: draft article from resolved tickets (`ai_generated`, `source_ticket_id`), shown in the project's review queue.
* **Staleness.** When a 06 Release on the project ships tasks tagged with a feature, articles with that feature keyword are flagged "may be outdated" for review.
* When the AI support agent answers from a CLIENT_OWNED knowledge base, it uses the latest synced version. If sync has failed for more than 24 h, the agent view shows a warning.

### Proposed schema

* `KnowledgeBase`: `id`, `organization_id`, `scope` (enum `KnowledgeBaseScope`: ORGANIZATION, PROJECT), `project_id?` (05, FK), `company_id?` (02, plain id copied from the project), `name`, `slug`, `management_mode` (enum `KnowledgeBaseManagementMode`: MANAGED, CO_MANAGED, CLIENT_OWNED), `branding` Json (logo document id, colors, theme), `custom_domain?`, `custom_domain_status`, `hosted_enabled`, `widget_enabled`, `public_api_enabled`, `allowed_origins` String[], `ai_support_access` (bool, default true), `handed_over_at?`, `handed_over_by_membership_id?`, `archived_at?`. Unique (`organization_id`, `slug`). Unique `project_id`.
* `KnowledgeArticle` and `KnowledgeCategory`: add `knowledge_base_id` (required, FK). On `KnowledgeArticle` also add `forked_from_article_id?`, `git_path?`, `git_last_sha?` and `sync_state` (enum: IN_SYNC, PENDING_PUSH, SYNC_CONFLICT, SYNC_ERROR). Article slugs become unique per knowledge base.
* `KnowledgeArticleShare`: `source_article_id`, `target_knowledge_base_id`, `mode` (enum `KnowledgeShareMode`: FOLLOW_LATEST, PINNED), `pinned_version?`, `title_override?`, `category_id?`, `sort_order`. Unique (source, target).
* `KnowledgeBaseGitSync`: `knowledge_base_id` (unique), `provider` (GITHUB, GITLAB), `repo`, `branch`, `path`, `mode` (PUSH, PULL, TWO_WAY), `vault_entry_id` (17), `auto_publish_from_git`, `open_pull_requests`, `last_synced_at`, `last_error`.
* `KnowledgeBaseHandover`: `knowledge_base_id`, `kind` (KEEP_SUPPORT_ACCESS, DETACH), `checklist` Json, `export_document_id` (17), `signature_request_id?` (04), `completed_at`, `completed_by_membership_id`.
* Seed: one ORGANIZATION knowledge base per organization, with every existing article attached to it. Destructive migration is fine (dev stage).

### Permissions, API, MCP, audit

* **Permission keys** (new): `support.knowledge_bases.read`, `support.knowledge_bases.manage`, `support.knowledge_bases.share` (share or fork into another knowledge base), `support.knowledge_bases.sync*` (Git connect, change mode, resolve conflicts), `support.knowledge_bases.handover*`, `support.knowledge_bases.keys*` (publishable keys, custom domain). Existing `support.knowledge.*` keys still govern articles, scoped by knowledge base: a member scoped to a project (01 scope) only edits that project's knowledge base. Portal permission (07): `portal.knowledge.read` and `portal.knowledge.edit`. Role templates: Support Agent gets read/share, Support Manager gets manage/sync, Admin gets everything. Handover, sync and keys are sensitive and need recent MFA.
* **REST:** `/support/knowledge-bases` (CRUD), `/support/knowledge-bases/:id/shares`, `/…/git-sync` (connect, `POST …/sync-now`, `GET …/conflicts`, `POST …/conflicts/:articleId/resolve`), `/…/export` (async, result in 17), `/…/handover` (start, checklist, complete), `/…/keys`. Public: `/public/kb/:kbId/{articles,articles/:slug,categories,search}`.
* **MCP:** `support_knowledge_bases_list`, `support_knowledge_bases_get`, `support_knowledge_articles_search` (gains `knowledge_base_id` and `project_id`), `support_knowledge_articles_share`, `support_knowledge_bases_export`. Handover, sync and keys have **no** MCP write tools: they are human-only, like integration secrets.
* **Audit:** `support.knowledge_base.created|updated|archived|handed_over`, `support.knowledge_article.shared|unshared|forked|synced|sync_conflict_resolved`, `support.knowledge_base.key_created|key_revoked`, `support.knowledge_base.exported`.
* **Automation (20):** triggers `knowledge_article.published`, `knowledge_base.sync_failed`, `knowledge_base.gap_detected`. Action "create knowledge base for project" (for example on project kickoff).

### UI

* **Support → Knowledge.** A knowledge base switcher (Organization + one entry per project). Each knowledge base has the tabs Articles, Categories, Shared with me, Review queue, Delivery (hosted, widget, API, llms.txt, keys, domain), Git sync and Handover.
* **Project workspace → Help center tab** (05 §34): the same editor, pre-filtered to the project's knowledge base. A sync badge and "Open in client repo" link when Git sync is on.
* **Article editor:** the "Also appears in" list (shares) with a version pin per target, the `:::internal` block button, and the sync state and last commit.
* **Portal (07):** a project help page. In CO_MANAGED mode it also has a "Suggest an edit" button.
* Every screen supports light and dark themes. The hosted help center and widget follow the client's branding and support `prefers-color-scheme`.

### MVP and later

* **MVP:** `KnowledgeBase` with PROJECT scope, articles per knowledge base, scoped AI retrieval, portal display, ZIP export, the headless read API with publishable key, and llms.txt.
* **Phase 2:** shares (follow and pin), and the optional delivery extras: hosted help center with custom domain, embeddable widget, and Git sync. Git sync starts with PUSH, then adds PULL and TWO_WAY with conflict resolution. Also the handover flow.
* **Phase 3:** CO_MANAGED editing by portal users, and staleness detection from releases.

## Final Objective

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Deliver an Intercom-like customer communication and support experience
that feels native to the application. Customers communicate through one
unified interface, support teams manage everything through one inbox, AI
handles classification and repetitive work, and technical problems flow
directly into the existing Task Manager and Project Management systems.
