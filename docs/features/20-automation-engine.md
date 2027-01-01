# Automation Engine

> Linear: [LOG-410](https://linear.app/logiqdev/issue/LOG-410/automation-engine) · Status: Backlog

> **Pricing (proposal, 2026-12-31):** automation runs per month per plan (`automation.runs_per_month`: Free 100, Starter 1,000, Pro 10,000), the AI cost cap and extra runs as an add-on; the graph builder with AI agents is Pro and above: [Pricing plans and billing features](https://claude.ai/artifact/6iVCtoaZDAPkRNYat2SFUt).

> **Canonical for:** the platform rules and workflow engine: triggers, conditions, actions, scheduled jobs, execution history and the event bus modules publish to. Modules declare their triggers and actions; they do not implement their own automation runtimes.
>
> **Depends on:** [01 Users, Organizations & Permissions](./01-users-organizations-permissions.md) (LOG-406) for permissions, service accounts (§76) and isolation · [14 Notifications](./14-notifications-activity-center.md) (LOG-403) for the notify action.
>
> **Consumed by:** 02 CRM (§31 sales automation), 03 Proposals (follow-ups), 04 Contracts (§87 lifecycle automation, §52 expiration monitoring), 05 Projects (§70, §91, §116), 06 Tasks (recurring tasks, status rules), 08 Finance (automation section), 09 Income & Expense (recurring expenses, automation section), 10 Employees (leave workflows), 11 Communication Center (automation section), 12 Messaging (§95 channel lifecycle, §92 system events), 13 Support (§7 workflows, §4 ticket-to-task rules), 17 Documents (retention), 18 Time Tracking (reminders).

<!-- schema-refs:start -->

## Data model (Prisma)

> Generated from [`api/prisma/schema.prisma`](../../api/prisma/schema.prisma) by `node docs/scripts/sync-feature-schema-refs.mjs` — do not edit by hand.
> Before implementing API or app code for this module, read these models in the schema and reuse the existing
> tables, enums and services of the modules listed under "Reuses". Never redefine a table owned by another module.

**Platform tables to reuse, not rebuild:** `audit_events` (activity & change history, [01](./01-users-organizations-permissions.md)) · `custom_field_definitions` (custom fields, [02](./02-crm-sales-management.md)) · `taggings` (tags, [02](./02-crm-sales-management.md)) · `saved_views` (saved views, [02](./02-crm-sales-management.md)) · `crm_notes` (notes, polymorphic by entity type, [02](./02-crm-sales-management.md)) · `number_sequences` (document numbering, [03](./03-proposal-quotation-generator.md)) · `signature_requests` (e-signatures, [04](./04-contracts.md)) · `provider_webhook_events` (idempotent provider webhooks, [08](./08-financial-management-stripe-integration.md))

### Owned tables (19)

| Model | Table | Schema line | Purpose |
| -- | -- | -- | -- |
| **Organization settings** | | | |
| `AutomationSettings` | `automation_settings` | [L22263](../../api/prisma/schema.prisma#L22263) | 20 §6, §8, §10 — per-organization engine guardrails: rate limits, loop depth, retention, destructive-action enablement and the default service account rules … |
| **Trigger & action catalog** | | | |
| `AutomationTriggerDefinition` | `automation_trigger_definitions` | [L22310](../../api/prisma/schema.prisma#L22310) | 20 §3, §12 — a trigger a module registers (platform-wide, not tenant-scoped). `key` is the stable event key modules publish, e.g. `crm.deal.stage_changed`, `… |
| `AutomationActionDefinition` | `automation_action_definitions` | [L22347](../../api/prisma/schema.prisma#L22347) | 20 §4, §12 — an action a module exposes with its input schema and required permission. `key` e.g. `tasks.create`, `crm.deal.change_status`, `notifications.no… |
| **Rules** | | | |
| `AutomationRuleTemplate` | `automation_rule_templates` | [L22389](../../api/prisma/schema.prisma#L22389) | 20 §5, §14 — rule templates / recipes library ("Deal won → create project from template"). organization_id null = system template shipped by the platform; ot… |
| `AutomationRule` | `automation_rules` | [L22420](../../api/prisma/schema.prisma#L22420) | 20 §2, §5, §6 — a rule: trigger + conditions + ordered actions, owned by an organization, versioned, enabled/disabled, scoped. The live definition is on the … |
| `AutomationRuleVersion` | `automation_rule_versions` | [L22553](../../api/prisma/schema.prisma#L22553) | 20 §5 — immutable snapshot of a rule at each publish; editing a live rule creates a new version. Runs reference the version they executed (20 §8). |
| **Event bus** | | | |
| `PlatformEvent` | `platform_events` | [L22591](../../api/prisma/schema.prisma#L22591) | 20 §2, §6, §12 — the event bus log: a domain fact published by a module, the API, an inbound webhook or a scheduled job. Consumed by rules (20), 14 Notificat… |
| **Runs** | | | |
| `AutomationRun` | `automation_runs` | [L22675](../../api/prisma/schema.prisma#L22675) | 20 §2, §6, §8 — one execution of a rule: trigger, inputs, conditions evaluated, status, duration, errors and retries. Steps hold each action result. |
| `AutomationRunStep` | `automation_run_steps` | [L22774](../../api/prisma/schema.prisma#L22774) | 20 §4, §6, §8 — one action (step) inside a run with its inputs, result, retries and timing. |
| `AutomationApproval` | `automation_approvals` | [L22827](../../api/prisma/schema.prisma#L22827) | 20 §4, §6, §9, §14 — human approval gate: a run pauses until a member approves or rejects. |
| `AutomationApprovalPolicy` | `automation_approval_policies` | [L22872](../../api/prisma/schema.prisma#L22872) | 20 §4, §6 — reusable approver policy referenced by `approval.policy_id` in a rule step (e.g. "any of the finance leads, escalate to the CFO after 24 h, hand … |
| `AutomationAiStep` | `automation_ai_steps` | [L22904](../../api/prisma/schema.prisma#L22904) | 20 §4, §9, §14 — AI step record: structured output with confidence, threshold gate and the approval it may require. Never executes irreversible actions by it… |
| `AutomationRunWaiter` | `automation_run_waiters` | [L22947](../../api/prisma/schema.prisma#L22947) | 20 §4 — a run paused on a "Wait for event" step (also "Wait for task", "Run workflow"): resumes when a matching event is published on the bus (event key in e… |
| `AutomationRunLock` | `automation_run_locks` | [L22979](../../api/prisma/schema.prisma#L22979) | 20 §6 — serialization lock: runs for the same record are executed one at a time when the rule requires it. Rows are short-lived; expired locks are reclaimed … |
| **Scheduled jobs** | | | |
| `ScheduledJob` | `scheduled_jobs` | [L23009](../../api/prisma/schema.prisma#L23009) | 20 §7 — module-owned recurring job hosted by the engine (04 expiration monitoring, 08 billing/dunning, 09 recurring expenses, 12 channel archival, 13 SLA tim… |
| `ScheduledJobRun` | `scheduled_job_runs` | [L23073](../../api/prisma/schema.prisma#L23073) | 20 §7, §8 — one execution of a scheduled job. |
| **Webhooks** | | | |
| `OutboundWebhook` | `outbound_webhooks` | [L23121](../../api/prisma/schema.prisma#L23121) | 20 §12 — outbound webhook endpoint subscribed to platform events (and the target of the CALL_WEBHOOK action). `secret` is stored encrypted and used for HMAC … |
| `WebhookDelivery` | `webhook_deliveries` | [L23175](../../api/prisma/schema.prisma#L23175) | 20 §6, §12 — one delivery of an event (or a CALL_WEBHOOK step) to an endpoint, with attempts, response code and retry state. |
| `AutomationInboundWebhook` | `automation_inbound_webhooks` | [L23219](../../api/prisma/schema.prisma#L23219) | 20 §12, §14 — inbound webhook endpoint: external systems trigger rules with a signed payload. The request is logged as a PlatformEvent (source INBOUND_WEBHOO… |

**Owned enums (18):** `AutomationTriggerKind`, `AutomationActionKind`, `AutomationAssignStrategy`, `AutomationRuleScopeType`, `AutomationRuleStatus`, `AutomationRunMode`, `AutomationRunStatus`, `AutomationStepStatus`, `AutomationApprovalDecision`, `AutomationAiStepKind`, `PlatformEventSource`, `ScheduledJobKind`, `ScheduledJobStatus`, `ScheduledJobRunStatus`, `OutboundWebhookStatus`, `WebhookDeliveryStatus`, `InboundWebhookStatus`, `InboundWebhookAuthScheme`

### Reuses from other modules (foreign keys)

| Module | Model (table) | Referenced by |
| -- | -- | -- |
| [01](./01-users-organizations-permissions.md) | `Branch` (`branches`) | `AutomationRule.branch`, `ScheduledJob.branch` |
| [01](./01-users-organizations-permissions.md) | `Membership` (`memberships`) | `AutomationApproval.approver`, `AutomationApproval.requested_from_member`, `AutomationInboundWebhook.created_by`, `AutomationRule.owner` +6 more |
| [01](./01-users-organizations-permissions.md) | `Organization` (`organizations`) | `AutomationAiStep.organization`, `AutomationApproval.organization`, `AutomationApprovalPolicy.organization`, `AutomationInboundWebhook.organization` +11 more |
| [01](./01-users-organizations-permissions.md) | `ServiceAccount` (`service_accounts`) | `AutomationRule.run_as`, `AutomationRun.run_as`, `AutomationSettings.default_service_account`, `PlatformEvent.actor_service_account` |
| [01](./01-users-organizations-permissions.md) | `Team` (`teams`) | `AutomationRule.team` |
| [01](./01-users-organizations-permissions.md) | `User` (`users`) | `PlatformEvent.actor_user` |
| [02](./02-crm-sales-management.md) | `CrmReportSchedule` (`crm_report_schedules`) | `ScheduledJob.crm_report_schedule` |
| [05](./05-project-management.md) | `Project` (`projects`) | `AutomationRule.project` |
| [05](./05-project-management.md) | `ProjectType` (`project_types`) | `AutomationRule.project_type` |
| [12](./12-messaging-team-communication.md) | `Channel` (`channels`) | `OutboundWebhook.channel` |

**Reused enums:** `AuditActorType` ([01](./01-users-organizations-permissions.md)), `ModuleKey` ([01](./01-users-organizations-permissions.md)), `RecordEntityType` ([02](./02-crm-sales-management.md))

### Referenced by other modules

- [01](./01-users-organizations-permissions.md): `Organization`
- [02](./02-crm-sales-management.md): `CrmActivity`, `CrmReportSchedule`
- [06](./06-task-management.md): `Task`

### Plain-id references from other modules

Columns in other modules that point at this module by plain string id or JSON (no Prisma relation). Keep them consistent when changing this module.

- `ApiCall.automation_run_id` ([01](./01-users-organizations-permissions.md), [L2521](../../api/prisma/schema.prisma#L2521)) — 20 AutomationRun when an automation step invoked the tool; id only.
- `CrmActivity.automation_rule_id` ([02](./02-crm-sales-management.md), [L3929](../../api/prisma/schema.prisma#L3929)) — Automation rule id (20) when created by a rule.
- `Task.automation_rule_id` ([06](./06-task-management.md), [L7544](../../api/prisma/schema.prisma#L7544)) — Recurring task instance: schedule rule lives in the Automation Engine (20); the template task is linked.
- `InvoiceReminder.automation_run_id` ([08](./08-financial-management-stripe-integration.md), [L8537](../../api/prisma/schema.prisma#L8537)) — 08 "Automation" — 20 AutomationRun / ScheduledJobRun that produced this reminder (null = sent manually); ids only.
- `FinanceReportSchedule.scheduled_job_id` ([08](./08-financial-management-stripe-integration.md), [L9176](../../api/prisma/schema.prisma#L9176)) — 20 ScheduledJob that runs it; id only.
- `LedgerRecord.automation_run_id` ([09](./09-income-expense-management.md), [L9559](../../api/prisma/schema.prisma#L9559)) — 20 AutomationRule / ScheduledJob that generated the record; id only.
- `RecurringExpense.scheduled_job_id` ([09](./09-income-expense-management.md), [L9851](../../api/prisma/schema.prisma#L9851)) — 20 ScheduledJob registered for this template; id only.
- `PayrollSchedule.scheduled_job_id` ([09](./09-income-expense-management.md), [L9926](../../api/prisma/schema.prisma#L9926)) — 20 ScheduledJob; id only.
- `LeaveRequest.automation_run_id` ([10](./10-employee-management-system.md), [L11479](../../api/prisma/schema.prisma#L11479)) — 20 AutomationRun driving the approval workflow.
- `CommMessage.automation_rule_id` ([11](./11-communication-center.md), [L12870](../../api/prisma/schema.prisma#L12870)) — 11 "Automation" — 20 AutomationRule / AutomationRun that triggered this send; ids only.
- `CommMessage.scheduled_job_id` ([11](./11-communication-center.md), [L12870](../../api/prisma/schema.prisma#L12870)) — 20 ScheduledJob backing the schedule; id only.
- `Campaign.scheduled_job_id` ([11](./11-communication-center.md), [L13340](../../api/prisma/schema.prisma#L13340)) — 20 ScheduledJob driving the schedule; id only.
- `MessagingIntegration.automation_rule_id` ([12](./12-messaging-team-communication.md), [L15137](../../api/prisma/schema.prisma#L15137)) — 20 OutboundWebhook / AutomationRule backing this integration when managed by the Automation Engine; id only.
- `SupportSettings.auto_close_after_days` ([13](./13-customer-support-communication-hub.md), [L15644](../../api/prisma/schema.prisma#L15644)) — 13 §7 — auto-close resolved tickets after N days (null = never); registered as a scheduled job (20).
- `SupportInbox.routing_strategy` ([13](./13-customer-support-communication-hub.md), [L15697](../../api/prisma/schema.prisma#L15697)) — 13 §2 — routing strategy; LOAD_BALANCED / SKILL_BASED use SupportAgentProfile; automation rules (20) may override.
- `SlaPolicy.escalation_rule_ids` ([13](./13-customer-support-communication-hub.md), [L16056](../../api/prisma/schema.prisma#L16056)) — 13 §7 — automation rules (20) run on at-risk / breach; ids only.
- `Ticket.auto_close_at` ([13](./13-customer-support-communication-hub.md), [L16108](../../api/prisma/schema.prisma#L16108)) — 13 §7 — scheduled auto-close (20 ScheduledJob id).
- `TicketSlaTimer.scheduled_job_id` ([13](./13-customer-support-communication-hub.md), [L16305](../../api/prisma/schema.prisma#L16305)) — 20 ScheduledJob id for the breach check; id only.
- `NotificationEvent.platform_event_id` ([14](./14-notifications-activity-center.md), [L17026](../../api/prisma/schema.prisma#L17026)) — 20 PlatformEvent id when the event came from the event bus.
- `NotificationEvent.automation_rule_id` ([14](./14-notifications-activity-center.md), [L17026](../../api/prisma/schema.prisma#L17026)) — 20 AutomationRule id when a rule published the event (14 §16).
- `NotificationOrgSettings.webhook_events_enabled` ([14](./14-notifications-activity-center.md), [L17269](../../api/prisma/schema.prisma#L17269)) — 14 §14 — emit notification.* webhook events through 20 OutboundWebhook.
- `NotificationDeliveryRule.automation_rule_id` ([14](./14-notifications-activity-center.md), [L17558](../../api/prisma/schema.prisma#L17558)) — 20 AutomationRule id when managed by the Automation Engine.
- `WikiChecklistRun.automation_run_id` ([15](./15-notion-business-docs.md), [L18462](../../api/prisma/schema.prisma#L18462)) — Automation run (20) that started it; id only.
- `FormAssignment.automation_rule_id` ([15](./15-notion-business-docs.md), [L18672](../../api/prisma/schema.prisma#L18672)) — Automation rule (20) that created the assignment; id only.
- `CalendarEvent.automation_rule_id` ([19](./19-calendar.md), [L21389](../../api/prisma/schema.prisma#L21389)) — 20 AutomationRule when created by a rule.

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

**Permission keys in the catalog today** (`api/prisma/seed/permission-catalog.ts`, 19 keys; `*` = sensitive):

| Resource key prefix | Actions |
| -- | -- |
| `automation.actions.destructive` | enable* |
| `automation.approval_policies` | manage* |
| `automation.jobs` | read, manage* |
| `automation.rules` | manage*, read, create, update, delete*, enable*, run |
| `automation.runs` | read, manage* |
| `automation.service_accounts` | manage* |
| `automation.settings` | manage* |
| `automation.templates` | manage |
| `automation.trash` | manage* |
| `automation.webhooks` | manage*, read |

Definition of done for each resource of this module: permission keys in the catalog and in the role templates, seed re-run, REST endpoint, MCP tool, service-account and API-key access verified, webhook events and automation triggers declared, audit events written, tests for allow / deny / wrong scope / wrong organization.

<!-- access-channels:end -->

## 1. Purpose

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

The Automation Engine lets organizations define "when X happens, if Y, do Z" across the whole Agency Operating System without code, and gives modules a single reliable place to run scheduled and event-driven work.

Core rule:

**Modules publish events and expose actions. The engine evaluates rules and executes actions. Business logic that must always run (for example contract immutability) stays in the module and is never an optional rule.**

## 2. Core Concepts

<!-- schema-section:start -->
> **Schema:** `AutomationRule` ([automation_rules](../../api/prisma/schema.prisma#L22420)): `conditions`, `graph` · `AutomationRun` ([automation_runs](../../api/prisma/schema.prisma#L22675)) · `AutomationSettings` ([automation_settings](../../api/prisma/schema.prisma#L22263)): `event_retention_days` · `AutomationTriggerDefinition` ([automation_trigger_definitions](../../api/prisma/schema.prisma#L22310)): `notifiable` · `PlatformEvent` ([platform_events](../../api/prisma/schema.prisma#L22591)) · enum `AutomationTriggerKind` ([L22082](../../api/prisma/schema.prisma#L22082)) · enum `PlatformEventSource` ([L22192](../../api/prisma/schema.prisma#L22192))
<!-- schema-section:end -->

### Event

A domain fact published by a module to the event bus, with a stable key, organization, actor, record references and payload. The same events feed 14 Notifications and module webhooks.

### Trigger

What starts a rule: an event, a schedule (cron or interval), a date on a record ("30 days before contract end"), a manual run, or an inbound webhook.

### Condition

A predicate on the event payload, the related records, custom fields, scope (branch, team) and time.

### Action

An operation exposed by a module: update field, change status, assign, create record (task, ticket, milestone, expense), send notification (14), send communication (11), post message (12), call webhook, run AI step, wait, branch.

### Rule

Trigger + trigger conditions + a **workflow graph** of blocks (`graph`), owned by an organization, versioned, enabled or disabled.

### Run

One execution of a rule with its inputs, each block result (one `AutomationRunStep` per block and loop iteration), duration, status and errors.

## 3. Trigger Catalog

<!-- schema-section:start -->
> **Schema:** `AutomationRule` ([automation_rules](../../api/prisma/schema.prisma#L22420)): `next_run_at`, `trigger_config` · `AutomationTriggerDefinition` ([automation_trigger_definitions](../../api/prisma/schema.prisma#L22310)): `config_schema`, `date_fields` · `ScheduledJob` ([scheduled_jobs](../../api/prisma/schema.prisma#L23009)): `rule_id` · enum `AutomationTriggerKind` ([L22082](../../api/prisma/schema.prisma#L22082))
<!-- schema-section:end -->

Triggers are declared by modules. Examples by module:

* 02 CRM: lead created, deal stage changed, deal inactive for N days, proposal accepted (from 03)
* 03 Proposals: proposal sent, viewed, accepted, expiring
* 04 Contracts: approved, fully signed, expiring in N days, renewal due, terminated, amendment signed
* 05 Projects: created, status changed, milestone completed, health changed, change request approved, completed
* 06 Tasks: created, status changed, overdue, recurrence due
* 08 Finance: invoice created, paid, overdue, payment failed, subscription renewing
* 09 Income & Expense: recurring expense due, invoice uploaded, duplicate detected
* 10 Employees: leave requested, leave approved, employee joined, employee left
* 12 Messaging: project created (channel creation), project completed (archive), customer inactive
* 13 Support: ticket created, SLA at risk, ticket inactive, AI classification completed
* Schedule: hourly, daily, weekly, monthly, cron
* Date-relative: N days before or after any date field on a record

## 4. Action Catalog

<!-- schema-section:start -->
> **Schema:** `AutomationActionDefinition` ([automation_action_definitions](../../api/prisma/schema.prisma#L22347)): `input_schema`, `is_engine_builtin`, `output_schema`, `required_permission` · `AutomationAiStep` ([automation_ai_steps](../../api/prisma/schema.prisma#L22904)) · `AutomationApproval` ([automation_approvals](../../api/prisma/schema.prisma#L22827)): `policy_id` · `AutomationApprovalPolicy` ([automation_approval_policies](../../api/prisma/schema.prisma#L22872)) · `AutomationRule` ([automation_rules](../../api/prisma/schema.prisma#L22420)): `graph`, `run_as_service_account_id` · `AutomationRun` ([automation_runs](../../api/prisma/schema.prisma#L22675)): `output`, `parent_run_step_id`, `run_as_service_account_id` · `AutomationRunStep` ([automation_run_steps](../../api/prisma/schema.prisma#L22774)) · `AutomationRunWaiter` ([automation_run_waiters](../../api/prisma/schema.prisma#L22947)) · `AutomationSettings` ([automation_settings](../../api/prisma/schema.prisma#L22263)): `default_service_account_id` · enum `AutomationActionKind` ([L22091](../../api/prisma/schema.prisma#L22091)) · enum `AutomationAiStepKind` ([L22183](../../api/prisma/schema.prisma#L22183)) · enum `AutomationApprovalDecision` ([L22174](../../api/prisma/schema.prisma#L22174)) · enum `AutomationAssignStrategy` ([L22117](../../api/prisma/schema.prisma#L22117))
<!-- schema-section:end -->

Actions are declared by modules with their input schema and required permission. Examples:

* Update record field, add tag, set custom field
* Change status (respecting module transition rules)
* Assign to Member, Team, or by round-robin / load
* Create Task (06), Ticket (13), Milestone (05), Project from template (05), Expense record (09), Contract from template (04), Proposal follow-up (03), Calendar event (19)
* Notify recipients (14)
* Send email or SMS from template (11)
* Post message to channel (12)
* Create or archive channel (12)
* Call outbound webhook
* Run AI step (classify, summarize, extract, draft) through the shared AI layer; results are inputs to later actions
* Wait for duration or until date
* Require human approval before continuing
* Conditional branch

**Blocks.** In the builder every action is a block (`catalog/block-catalog.ts`, served by `GET /automation/blocks`):

* Built-in blocks: `logic.if` (ports true/false), `logic.switch` (case:<key>, default), `logic.loop` (each, done; `{{item}}`, `{{index}}`; max 1000 items), `logic.merge` (joins the paths that fired), `logic.filter`, `logic.aggregate`, `data.set`, `logic.stop`, `flow.wait` (duration or until a date), `flow.wait_event` (out, timeout), `flow.approval` (approved, rejected), `flow.run_workflow` (sub-workflow, optionally waits for its result), `human.task` (creates a task, waits for `tasks.task.completed`; out, timeout), `ai.step` (SUMMARIZE / CLASSIFY / EXTRACT / DRAFT; out, low_confidence), `ai.agent` (tool loop over chosen MCP tools, max 20 calls), `notifications.notify`, `comm.send`, `messaging.message.post`, `webhook.call`.
* Curated module blocks (tasks, CRM, support, projects, docs) map friendly fields onto MCP tools.
* **Every MCP tool is a block** (`tool.<name>`): input fields come from the tool's JSON schema (`GET /automation/blocks/tools/:name`), with record pickers backed by `GET /automation/lookup?kind=` (company, contact, deal, lead, project, task, ticket, channel, space, contract, proposal, invoice — run with the caller's permissions). The tool's permission, module and `sensitive` flag apply as for any action.
* Any block can set `on_error`: `stop` (retry, dead-letter), `continue`, or `route` (adds an `error` port).
* Inputs are templates: `{{event.payload.x}}`, `{{steps.<node id>.output.x}}`, `{{item}}`, `{{now}}`, with filters `{{x | upper}}`, `| default:…`, `| add_days:3 | date`, `| pluck:title | join:, `, `| length` and more.

Actions execute with the permissions of the rule's owner or a designated service account (01 §76), never with elevated implicit rights.

## 5. Rule Builder

<!-- schema-section:start -->
> **Schema:** `AutomationRule` ([automation_rules](../../api/prisma/schema.prisma#L22420)): `current_version`, `enabled`, `imported_from` · `AutomationRuleTemplate` ([automation_rule_templates](../../api/prisma/schema.prisma#L22389)) · `AutomationRuleVersion` ([automation_rule_versions](../../api/prisma/schema.prisma#L22553)) · `AutomationTriggerDefinition` ([automation_trigger_definitions](../../api/prisma/schema.prisma#L22310)): `payload_schema`, `sample_payload` · enum `AutomationRuleScopeType` ([L22125](../../api/prisma/schema.prisma#L22125)) · enum `AutomationRuleStatus` ([L22134](../../api/prisma/schema.prisma#L22134)) · enum `AutomationRunMode` ([L22141](../../api/prisma/schema.prisma#L22141))
<!-- schema-section:end -->

* Visual canvas builder (xyflow): block library (built-in blocks and every MCP tool), drag to connect ports, per-block settings panel generated from the block's fields or the tool's JSON schema, variable picker with filters, auto-layout
* Graph shape: `{ nodes: [{ id, type, name?, inputs, position, on_error?, disabled?, sample? }], edges: [{ id, source, source_port?, target }] }`; node `trigger` (type `trigger`) is the start; validated on save (single trigger, known ports, no cycles, loop bodies closed, required inputs, permissions of the run-as principal)
* Test one block with sample data (`POST /automation/rules/:id/nodes/:nodeId/test`): reads run as the caller, writes only with `execute` and `automation.rules.update`; the output can be pinned as `sample` for later blocks and the variable picker (samples are stripped from templates and exports)
* "Run workflow" button on records: MANUAL trigger with `trigger_config.entity_type` (CRM_DEAL, CRM_COMPANY, CRM_CONTACT, CRM_LEAD, TICKET, PROJECT, TASK); `GET /automation/rules/for-record`, `POST /automation/rules/:id/run-for-record` (automation.rules.run)
* Test mode with sample events
* Dry run showing what would happen
* Versioning; editing a live rule creates a new version
* Editing a live rule never changes what runs: edits are saved as an unpublished draft (`draft_definition`); Publish copies the draft to the live definition, writes a new version and clears the draft, Discard drops it.
* Enable, disable, duplicate, export, import
* Templates per module (for example "Deal won → create project from template")
* Scope: organization, branch, team, project type

## 6. Execution Semantics

<!-- schema-section:start -->
> **Schema:** `AutomationActionDefinition` ([automation_action_definitions](../../api/prisma/schema.prisma#L22347)): `is_customer_facing`, `is_destructive`, `is_idempotent`, `retryable` · `AutomationApproval` ([automation_approvals](../../api/prisma/schema.prisma#L22827)) · `AutomationApprovalPolicy` ([automation_approval_policies](../../api/prisma/schema.prisma#L22872)) · `AutomationRule` ([automation_rules](../../api/prisma/schema.prisma#L22420)): `allow_destructive_actions`, `max_trigger_depth`, `rate_limit_per_hour`, `require_approval_for_destructive`, `serialize_per_record`, `timeout_seconds` · `AutomationRun` ([automation_runs](../../api/prisma/schema.prisma#L22675)): `idempotency_key`, `performed_destructive_action` · `AutomationRunLock` ([automation_run_locks](../../api/prisma/schema.prisma#L22979)) · `AutomationRunStep` ([automation_run_steps](../../api/prisma/schema.prisma#L22774)): `idempotency_key`, `is_destructive` · `AutomationSettings` ([automation_settings](../../api/prisma/schema.prisma#L22263)): `dead_letter_alert_membership_ids`, `dead_letter_alerts_enabled`, `default_max_retries`, `default_rule_rate_limit_per_hour`, `destructive_actions_enabled`, `destructive_requires_approval`, `max_trigger_depth`, `org_rate_limit_per_hour` · `PlatformEvent` ([platform_events](../../api/prisma/schema.prisma#L22591)): `trigger_depth` · `ScheduledJob` ([scheduled_jobs](../../api/prisma/schema.prisma#L23009)): `max_retries` · `WebhookDelivery` ([webhook_deliveries](../../api/prisma/schema.prisma#L23175)) · enum `AutomationApprovalDecision` ([L22174](../../api/prisma/schema.prisma#L22174)) · enum `AutomationRunStatus` ([L22148](../../api/prisma/schema.prisma#L22148)) · enum `AutomationStepStatus` ([L22162](../../api/prisma/schema.prisma#L22162)) · enum `WebhookDeliveryStatus` ([L22236](../../api/prisma/schema.prisma#L22236))
<!-- schema-section:end -->

* At-least-once event delivery with idempotent actions; each run carries an idempotency key.
* Graph execution within a run: a topological walk per scope; a block runs when any incoming connection fired (Merge waits for every path that can still fire); loop bodies run once per item with an iteration key (`loopId:i`, nested with `/`). At most 2000 block executions per run.
* Durable by replay: step rows are unique on (run, step_key, iteration). When a run resumes (wait over, event arrived, approval decided, child run finished) or is retried, it walks the graph again and blocks that already succeeded return their stored output.
* Waits for events, tasks and sub-workflows are `AutomationRunWaiter` rows (event keys, entity id, conditions, expiry), resolved from the event bus and timed out by the minute tick (`timeout` port).
* Runs for the same record are serialized when the rule requires it.
* Retries with backoff for transient failures; dead-letter queue with alerting (14) for permanent failures.
* Loop protection: a rule cannot re-trigger itself through its own actions beyond a configurable depth.
* Rate limits per organization and per rule.
* Dead-letter alerts go to the rule owner (optional) and to `dead_letter_alert_membership_ids`, and optionally to a Messaging (12) channel.
* Approval steps can use a reusable `AutomationApprovalPolicy`: approvers by member, team or role, expiry, escalation after N hours and delegation while an approver is out of office. The first decision wins; quorum approval is Phase 2.
* Guardrails: destructive actions (delete, payment, external send to customers) require explicit enablement and can require human approval.
* Mandatory module logic (contract signed-version immutability, finance ledger rules, permission checks) is enforced by the module, not by rules, and cannot be bypassed by a rule.

## 7. Scheduled Jobs

<!-- schema-section:start -->
> **Schema:** `AutomationSettings` ([automation_settings](../../api/prisma/schema.prisma#L22263)): `job_run_retention_days` · `ScheduledJob` ([scheduled_jobs](../../api/prisma/schema.prisma#L23009)): `branch_id`, `max_retries` · `ScheduledJobRun` ([scheduled_job_runs](../../api/prisma/schema.prisma#L23073)) · enum `ScheduledJobKind` ([L22203](../../api/prisma/schema.prisma#L22203)) · enum `ScheduledJobRunStatus` ([L22218](../../api/prisma/schema.prisma#L22218)) · enum `ScheduledJobStatus` ([L22210](../../api/prisma/schema.prisma#L22210)) — other modules: `CrmReportSchedule` ([crm_report_schedules](../../api/prisma/schema.prisma#L4319)) ([02](./02-crm-sales-management.md))
<!-- schema-section:end -->

The engine also hosts module-owned recurring jobs that are not user rules:

* 04 expiration and renewal monitoring
* 08 recurring billing, dunning and reminders
* 09 recurring expense generation, monthly summaries
* 12 channel archival
* 13 SLA timers, auto-close of inactive tickets
* 14 digests
* 17 retention enforcement

Modules register these jobs; the engine schedules, runs, retries and logs them.

## 8. Execution History

<!-- schema-section:start -->
> **Schema:** `AutomationRuleVersion` ([automation_rule_versions](../../api/prisma/schema.prisma#L22553)) · `AutomationRun` ([automation_runs](../../api/prisma/schema.prisma#L22675)): `conditions_result`, `input` · `AutomationRunStep` ([automation_run_steps](../../api/prisma/schema.prisma#L22774)) · `AutomationSettings` ([automation_settings](../../api/prisma/schema.prisma#L22263)): `run_retention_days` · `ScheduledJobRun` ([scheduled_job_runs](../../api/prisma/schema.prisma#L23073)) · enum `AutomationRunStatus` ([L22148](../../api/prisma/schema.prisma#L22148)) · enum `AutomationStepStatus` ([L22162](../../api/prisma/schema.prisma#L22162))
<!-- schema-section:end -->

Every run is stored with trigger, inputs, conditions evaluated, each action and result, actor, duration and status. History is searchable by rule, record, status and date. Retention is configurable.

## 9. AI in Automations

<!-- schema-section:start -->
> **Schema:** `AutomationActionDefinition` ([automation_action_definitions](../../api/prisma/schema.prisma#L22347)): `output_schema` · `AutomationAiStep` ([automation_ai_steps](../../api/prisma/schema.prisma#L22904)): `confidence_threshold` · `AutomationApproval` ([automation_approvals](../../api/prisma/schema.prisma#L22827)) · `AutomationSettings` ([automation_settings](../../api/prisma/schema.prisma#L22263)): `ai_default_confidence_threshold` · enum `AutomationAiStepKind` ([L22183](../../api/prisma/schema.prisma#L22183))
<!-- schema-section:end -->

AI steps use the shared AI integration layer (`docs/Product_Specification.md` §6). Output is structured, carries a confidence score and can gate the next step on a threshold or human approval. AI steps never execute irreversible actions on their own.

## 10. Permissions

<!-- schema-section:start -->
> **Schema:** `AutomationActionDefinition` ([automation_action_definitions](../../api/prisma/schema.prisma#L22347)): `required_permission` · `AutomationSettings` ([automation_settings](../../api/prisma/schema.prisma#L22263)): `destructive_actions_enabled` · `AutomationTriggerDefinition` ([automation_trigger_definitions](../../api/prisma/schema.prisma#L22310)): `required_permission` — other modules: `Permission` ([permissions](../../api/prisma/schema.prisma#L1819)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

* `automation.rules.read / create / update / delete / enable`
* `automation.runs.read`
* `automation.runs.manage` (retry, cancel, reprocess events, replay as a test); the event log with payloads is part of `automation.runs.read`, payloads redacted by the reader's permissions
* `automation.rules.run` (run a MANUAL rule), `automation.templates.manage` (publish organization templates), `automation.approval_policies.manage`
* `automation.actions.destructive.enable`
* `automation.service_accounts.manage` (with 01)

A user can only build rules whose actions they are themselves permitted to perform, or that run under a service account they manage.

## 11. Audit

<!-- schema-section:start -->
> **Schema:** `AutomationRun` ([automation_runs](../../api/prisma/schema.prisma#L22675)): `performed_destructive_action` — other modules: `AuditEvent` ([audit_events](../../api/prisma/schema.prisma#L2915)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

Audit rule creation, edits, enable/disable, service account changes and every run that performs a destructive or customer-facing action.

## 12. API & Webhooks

<!-- schema-section:start -->
> **Schema:** `AutomationActionDefinition` ([automation_action_definitions](../../api/prisma/schema.prisma#L22347)) · `AutomationInboundWebhook` ([automation_inbound_webhooks](../../api/prisma/schema.prisma#L23219)) · `AutomationRun` ([automation_runs](../../api/prisma/schema.prisma#L22675)): `actor_membership_id` · `AutomationTriggerDefinition` ([automation_trigger_definitions](../../api/prisma/schema.prisma#L22310)) · `OutboundWebhook` ([outbound_webhooks](../../api/prisma/schema.prisma#L23121)): `subscribed_events` · `PlatformEvent` ([platform_events](../../api/prisma/schema.prisma#L22591)): `webhooks_processed_at` · `WebhookDelivery` ([webhook_deliveries](../../api/prisma/schema.prisma#L23175)) · enum `InboundWebhookAuthScheme` ([L22252](../../api/prisma/schema.prisma#L22252)) · enum `InboundWebhookStatus` ([L22245](../../api/prisma/schema.prisma#L22245)) · enum `OutboundWebhookStatus` ([L22229](../../api/prisma/schema.prisma#L22229)) · enum `WebhookDeliveryStatus` ([L22236](../../api/prisma/schema.prisma#L22236)) — other modules: `ApiCall` ([api_calls](../../api/prisma/schema.prisma#L2521)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

API: publish event (internal and external), CRUD rules, run rule manually, list runs, register trigger and action schemas (modules).

Inbound webhooks: external systems can trigger rules with a signed payload.

MCP: every tool call (OAuth-connected MCP clients acting for a member, automation service accounts) is logged as an `ApiCall` row with channel `MCP` (01 §75, §136) with status, permission checked and the human confirmation of sensitive tools; REST calls made outside the app land in the same log with channel `API` (Admin → Agent & API activity). `organizations.api_activity.read` opens the call statistics of the agent overview.

Plan quotas (runs per month, AI cost cap) are `OrganizationEntitlement` rows (`automation.runs_per_month`, `automation.ai_cost_cap_cents`, 01 §56). The engine counts usage; a HARD limit pauses new runs with a visible status, a SOFT limit notifies.

Outbound: `automation.rule_run_started`, `automation.rule_run_completed`, `automation.rule_run_failed`.

## 13. Recommended MVP

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

* Event bus with the module trigger catalog
* Rule builder with event triggers, simple conditions and these actions: update field, change status, assign, create task, notify, send template email, call webhook
* Scheduled jobs host for modules
* Run history and retries
* Loop protection and rate limits

## 14. Phase 2

<!-- schema-section:start -->
> **Schema:** `AutomationAiStep` ([automation_ai_steps](../../api/prisma/schema.prisma#L22904)) · `AutomationApproval` ([automation_approvals](../../api/prisma/schema.prisma#L22827)) · `AutomationInboundWebhook` ([automation_inbound_webhooks](../../api/prisma/schema.prisma#L23219)) · `AutomationRule` ([automation_rules](../../api/prisma/schema.prisma#L22420)): `run_as_service_account_id` · `AutomationRuleTemplate` ([automation_rule_templates](../../api/prisma/schema.prisma#L22389)) · `AutomationRun` ([automation_runs](../../api/prisma/schema.prisma#L22675)): `run_as_service_account_id` · `AutomationSettings` ([automation_settings](../../api/prisma/schema.prisma#L22263)): `default_service_account_id` · enum `InboundWebhookAuthScheme` ([L22252](../../api/prisma/schema.prisma#L22252)) · enum `InboundWebhookStatus` ([L22245](../../api/prisma/schema.prisma#L22245))
<!-- schema-section:end -->

* Date-relative triggers
* Wait and approval steps
* AI steps
* Rule templates library
* Inbound webhooks
* Service account execution
* Dry run and test mode
