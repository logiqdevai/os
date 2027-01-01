# Messaging & Team Communication

> Linear: [LOG-313](https://linear.app/logiqdev/issue/LOG-313/messaging-and-team-communication) · Status: Backlog

> **Canonical for:** internal real-time messaging: direct messages, channels (public, private, project, customer, announcement), threads, reactions, mentions, record sharing and previews, contextual conversations on business records, presence, voice and video calls (with transcripts, AI call summaries and the in-call AI agent), voice messages and push-to-talk, saved messages, pinning, search inside messaging, moderation, retention and export of messages.
>
> **Boundaries:** [13 Customer Support](./13-customer-support-communication-hub.md) owns customer support conversations, live chat and inbound email. [11 Communication Center](./11-communication-center.md) owns outbound email/SMS and campaigns. [14 Notifications](./14-notifications-activity-center.md) owns notification channels, preferences and the inbox. [17 Documents](./17-documents-file-management.md) owns attachments. [01](./01-users-organizations-permissions.md) owns identity, Teams, guests, external collaborators and Customer Portal Users.
>
> **Depends on:** 01 (LOG-406) · 14 (LOG-403) · 17 (LOG-407) · [20 Automation Engine](./20-automation-engine.md) (LOG-410) for channel lifecycle rules and system events · [19 Calendar](./19-calendar.md) (LOG-409) for calls and huddles · [13 Support](./13-customer-support-communication-hub.md) §6, §15 knowledge the call agent may answer from · 01 §159 AI connection for transcription, summaries and the call agent.
>
> **Consumed by:** 05 Projects (§62 project channels), 06 Tasks (§7 task discussions), 07 Customer Portal (§6 project communication), 13 Support (§11 internal discussion of tickets), 02 CRM (§58 record conversations).

<!-- schema-refs:start -->

## Data model (Prisma)

> Generated from [`api/prisma/schema.prisma`](../../api/prisma/schema.prisma) by `node docs/scripts/sync-feature-schema-refs.mjs` — do not edit by hand.
> Before implementing API or app code for this module, read these models in the schema and reuse the existing
> tables, enums and services of the modules listed under "Reuses". Never redefine a table owned by another module.

**Platform tables to reuse, not rebuild:** `audit_events` (activity & change history, [01](./01-users-organizations-permissions.md)) · `custom_field_definitions` (custom fields, [02](./02-crm-sales-management.md)) · `taggings` (tags, [02](./02-crm-sales-management.md)) · `saved_views` (saved views, [02](./02-crm-sales-management.md)) · `crm_notes` (notes, polymorphic by entity type, [02](./02-crm-sales-management.md)) · `number_sequences` (document numbering, [03](./03-proposal-quotation-generator.md)) · `signature_requests` (e-signatures, [04](./04-contracts.md)) · `provider_webhook_events` (idempotent provider webhooks, [08](./08-financial-management-stripe-integration.md))

### Owned tables (39)

| Model | Table | Schema line | Purpose |
| -- | -- | -- | -- |
| **Organization settings** | | | |
| `MessagingSettings` | `messaging_settings` | [L14020](../../api/prisma/schema.prisma#L14020) | 12 §13, §14, §43, §53, §80, §85, §94 — organization-wide messaging configuration (one row per organization). Global notification channels/DND/digest live in … |
| `MessagingRetentionPolicy` | `messaging_retention_policies` | [L14090](../../api/prisma/schema.prisma#L14090) | 12 §54 — message retention policy. Scope precedence: CHANNEL > CHANNEL_KIND > TEAM > BRANCH > ORGANIZATION. |
| `ChannelTemplate` | `channel_templates` | [L14124](../../api/prisma/schema.prisma#L14124) | 12 §93 — templates for recurring communication spaces (new project channel, customer onboarding). |
| **Channels** | | | |
| `Channel` | `channels` | [L14166](../../api/prisma/schema.prisma#L14166) | 12 §5–8, §25–29, §48 — every conversation: channels, DMs (DIRECT/GROUP_DIRECT), project and customer channels, announcement channels and record conversations… |
| `ChannelMember` | `channel_members` | [L14291](../../api/prisma/schema.prisma#L14291) | 12 §9, §27, §82–83 — a participant of a channel: an internal Member (membership_id) or an external participant (external_user_id — Customer Portal User 01 §7… |
| `ChannelNotificationSetting` | `channel_notification_settings` | [L14335](../../api/prisma/schema.prisma#L14335) | 12 §17, §79, §90 — per-channel / per-conversation notification settings layered on the global preferences of 14 §6 (DND, quiet hours and delivery channels ar… |
| `ChannelMemberRestriction` | `channel_member_restrictions` | [L14361](../../api/prisma/schema.prisma#L14361) | 12 §49–50 — moderation restrictions: mute or ban a participant in one channel (channel_id set) or across the whole organization (channel_id null). Target is … |
| **Messages** | | | |
| `Message` | `messages` | [L14392](../../api/prisma/schema.prisma#L14392) | 12 §10–13, §28, §29, §38, §75, §91 — the message. Thread replies set parent_message_id (root only, one level). Author is a Member, an external User, or an in… |
| `MessageVersion` | `message_versions` | [L14515](../../api/prisma/schema.prisma#L14515) | 12 §13 — edit history (previous bodies) when the organization preserves it. |
| `MessageReaction` | `message_reactions` | [L14536](../../api/prisma/schema.prisma#L14536) | 12 §14 — emoji reactions; one per (message, emoji, reactor). Reactor is a Member or an external user. |
| `MessageMention` | `message_mentions` | [L14556](../../api/prisma/schema.prisma#L14556) | 12 §15 — mentions extracted from a message; drives notifications (14) and mention counts (12 §19). |
| `MessageAttachment` | `message_attachments` | [L14589](../../api/prisma/schema.prisma#L14589) | 12 §22, §45 — link between a message and a Document (17). File bytes, versions and access permissions are owned by 17; metadata is denormalized here for list… |
| `MessageLinkPreview` | `message_link_previews` | [L14621](../../api/prisma/schema.prisma#L14621) | 12 §23 — unfurled link previews. Internal application links resolve to a record (entity_type/entity_id) and are rendered with a permission check at view time. |
| `MessageRecordShare` | `message_record_shares` | [L14646](../../api/prisma/schema.prisma#L14646) | 12 §24, §58–60 — a business record shared into a conversation with a preview snapshot. Record access is re-checked when rendered; the snapshot is only a disp… |
| `MessageAcknowledgement` | `message_acknowledgements` | [L14666](../../api/prisma/schema.prisma#L14666) | 12 §29 — acknowledgement of an announcement that requires it. |
| **Read state, threads, personal items** | | | |
| `ChannelReadState` | `channel_read_states` | [L14683](../../api/prisma/schema.prisma#L14683) | 12 §19, §43 — per-participant read position in a channel (unread state for channels, read state for DMs). Participant is a Member or an external user (id only). |
| `MessageReadReceipt` | `message_read_receipts` | [L14709](../../api/prisma/schema.prisma#L14709) | 12 §43 — per-message read receipts for DMs, group conversations and (when configured) customer conversations. |
| `MessageThreadFollower` | `message_thread_followers` | [L14725](../../api/prisma/schema.prisma#L14725) | 12 §12, §88 — members following a thread (root message) without subscribing to the channel. |
| `ChannelPin` | `channel_pins` | [L14745](../../api/prisma/schema.prisma#L14745) | 12 §47 — pinned messages per channel. |
| `SavedMessage` | `saved_messages` | [L14763](../../api/prisma/schema.prisma#L14763) | 12 §20 — personal saved/bookmarked messages with an optional note. |
| `MessageReminder` | `message_reminders` | [L14780](../../api/prisma/schema.prisma#L14780) | 12 §20–21 — "remind me" on a message; triggers a notification (14) linking back to the message. |
| `MessageDraft` | `message_drafts` | [L14808](../../api/prisma/schema.prisma#L14808) | 12 §46, §74 — unsent messages, private to the author, one per channel (+ thread) per author. |
| `ChannelSection` | `channel_sections` | [L14839](../../api/prisma/schema.prisma#L14839) | 12 §33, §72 — a member's custom sidebar sections (My Projects, Sales, …). Built-in groups (favorites, DMs, channels, projects, customers, archived, unread) a… |
| `ChannelSectionItem` | `channel_section_items` | [L14860](../../api/prisma/schema.prisma#L14860) | 12 §33 — a channel placed in a member's custom section. |
| **Presence & member settings** | | | |
| `MessagingPresence` | `messaging_presence` | [L14878](../../api/prisma/schema.prisma#L14878) | 12 §4, §41 — presence and custom status, one row per Member. Visibility follows organization privacy settings (messaging_settings.presence_visibility) and th… |
| `MessagingMemberSettings` | `messaging_member_settings` | [L14908](../../api/prisma/schema.prisma#L14908) | 12 §17, §43, §53, §73, §87 — messaging-specific per-member defaults. Global notification preferences, DND and digests are 14 §6 (NotificationPreference); onl… |
| **Moderation** | | | |
| `MessageReport` | `message_reports` | [L14936](../../api/prisma/schema.prisma#L14936) | 12 §49–50, §64, §69 — a message reported by a participant or flagged by spam detection. |
| **End-to-end encryption (12 §56)** | | | |
| `MessagingUserKey` | `messaging_user_keys` | [L14989](../../api/prisma/schema.prisma#L14989) | 12 §56 — a person's end-to-end encryption key set in one organization. Created in the browser: the server stores the public keys and the private keys encrypt… |
| `MessagingKeyVerification` | `messaging_key_verifications` | [L15031](../../api/prisma/schema.prisma#L15031) | 12 §56 — "I compared safety codes with this person": one mark per (verifier, person), private to the verifier. Signed by the verifier's own Ed25519 key over … |
| `ChannelKeyEpoch` | `channel_key_epochs` | [L15057](../../api/prisma/schema.prisma#L15057) | 12 §56 — one generation of a conversation's symmetric key. A new epoch starts when encryption begins and after a member leaves, is removed or loses their key… |
| `ChannelKeyEnvelope` | `channel_key_envelopes` | [L15076](../../api/prisma/schema.prisma#L15076) | 12 §56 — an epoch key wrapped (sealed) for one member key set by another member's browser: ephemeral X25519 + recipient public key → HKDF → AES-256-GCM, sign… |
| **Retention & export** | | | |
| `MessagingExportJob` | `messaging_export_jobs` | [L15104](../../api/prisma/schema.prisma#L15104) | 12 §55, §106 — administrator export of messaging data; the produced file is a Document (17). |
| **Integrations, bots & webhooks** | | | |
| `MessagingIntegration` | `messaging_integrations` | [L15137](../../api/prisma/schema.prisma#L15137) | 12 §37–38, §50, §61, §92 — an integration or bot allowed to post into channels. Inbound webhook integrations authenticate with a hashed token; provider integ… |
| **Calls** | | | |
| `ChannelCall` | `channel_calls` | [L15187](../../api/prisma/schema.prisma#L15187) | 12 §5, §44 — voice/video calls and huddles started from a conversation. Media is provided by an external provider or 19 Calendar meeting links; messaging kee… |
| `ChannelCallParticipant` | `channel_call_participants` | [L15226](../../api/prisma/schema.prisma#L15226) | 12 §44 — call participants (Members or external users). |
| **Analytics** | | | |
| `MessagingUsageDaily` | `messaging_usage_daily` | [L15251](../../api/prisma/schema.prisma#L15251) | 12 §66, §104 — daily usage aggregates per organization (channel_id null) and per channel. Usage-oriented, never per-employee productivity scoring. |
| `ChannelInvitation` | `channel_invitations` | [L15292](../../api/prisma/schema.prisma#L15292) | 12 §27, §82, §109 Journey 4 — secure invitation of a guest / external person to a channel. The accepted person becomes a ChannelMember (external_user_id); on… |
| `ChannelAccessRequest` | `channel_access_requests` | [L15343](../../api/prisma/schema.prisma#L15343) | 12 §9, §34, §49 — request to join a private / hidden channel or to post in a restricted channel (posting_policy). Decided by channel admins / messaging.chann… |
| `MessagingLegalHold` | `messaging_legal_holds` | [L15369](../../api/prisma/schema.prisma#L15369) | 12 §54, §106 — legal hold: retention (MessagingRetentionPolicy) and deletion jobs skip held content while active (released_at null). Scope = the listed chann… |

**Owned enums (33):** `ChannelKind`, `ChannelVisibility`, `ChannelStatus`, `ChannelPostingPolicy`, `ChannelMemberRole`, `ChannelMembershipSource`, `ChannelGuestKind`, `ChannelNotificationLevel`, `ChannelDigestFrequency`, `MessageKind`, `MessageVisibility`, `MessageDeliveryStatus`, `MessageMentionKind`, `MessageAttachmentKind`, `MessageLinkPreviewStatus`, `MessagingPresenceState`, `MessageReminderStatus`, `MessagingRetentionScope`, `MessagingRetentionAction`, `MessagingExportStatus`, `MessagingExportFormat`, `MessageReportStatus`, `ChannelRestrictionKind`, `MessagingIntegrationKind`, `MessagingIntegrationStatus`, `ChannelCallKind`, `ChannelCallStatus`, `ChannelTemplateTrigger`, `MessagingKeyStatus`, `ChannelKeyEpochReason`, `ChannelInvitationStatus`, `ChannelAccessRequestKind`, `ChannelAccessRequestStatus`

### Reuses from other modules (foreign keys)

| Module | Model (table) | Referenced by |
| -- | -- | -- |
| [01](./01-users-organizations-permissions.md) | `Branch` (`branches`) | `Channel.branch`, `MessagingRetentionPolicy.branch` |
| [01](./01-users-organizations-permissions.md) | `Membership` (`memberships`) | `Channel.created_by`, `Channel.owner`, `ChannelAccessRequest.membership`, `ChannelCall.started_by` +19 more |
| [01](./01-users-organizations-permissions.md) | `Organization` (`organizations`) | `Channel.organization`, `ChannelAccessRequest.organization`, `ChannelCall.organization`, `ChannelInvitation.organization` +15 more |
| [01](./01-users-organizations-permissions.md) | `Role` (`roles`) | `MessageMention.role` |
| [01](./01-users-organizations-permissions.md) | `Team` (`teams`) | `Channel.team`, `MessageMention.team`, `MessagingRetentionPolicy.team` |
| [01](./01-users-organizations-permissions.md) | `User` (`users`) | `ChannelMember.external_user`, `Message.author_user`, `MessagingUserKey.user` |
| [02](./02-crm-sales-management.md) | `CrmCompany` (`crm_companies`) | `Channel.company` |
| [05](./05-project-management.md) | `Project` (`projects`) | `Channel.project` |

**Reused enums:** `RecordEntityType` ([02](./02-crm-sales-management.md))

### Referenced by other modules

- [01](./01-users-organizations-permissions.md): `Membership`, `Organization`
- [05](./05-project-management.md): `Project`, `ProjectDecision`
- [13](./13-customer-support-communication-hub.md): `Ticket`
- [20](./20-automation-engine.md): `OutboundWebhook`

### Plain-id references from other modules

Columns in other modules that point at this module by plain string id or JSON (no Prisma relation). Keep them consistent when changing this module.

- `User.messaging_user_keys` ([01](./01-users-organizations-permissions.md), [L386](../../api/prisma/schema.prisma#L386)) — 12 §56 — end-to-end encryption key sets (one per organization).
- `Project.channel_id` ([05](./05-project-management.md), [L6455](../../api/prisma/schema.prisma#L6455)) — Messaging project channel (12 §26); id only.
- `ProjectDecision.source_message_id` ([05](./05-project-management.md), [L6946](../../api/prisma/schema.prisma#L6946)) — Source message permalink (12 §63) when converted from a conversation.
- `Ticket.source_message_id` ([13](./13-customer-support-communication-hub.md), [L16108](../../api/prisma/schema.prisma#L16108)) — 12 §64, §60 — Message the ticket was created from ("Create ticket" on a channel message); id of the source message.
- `Ticket.channel_id` ([13](./13-customer-support-communication-hub.md), [L16108](../../api/prisma/schema.prisma#L16108)) — Messaging thread for internal discussion (12 §60); id only.
- `NotificationRecipientSettings.show_previews` ([14](./14-notifications-activity-center.md), [L17334](../../api/prisma/schema.prisma#L17334)) — 14 §6, §11 — whether push / desktop / email previews include message content (12 §87).
- `NotificationPreference.enabled` ([14](./14-notifications-activity-center.md), [L17391](../../api/prisma/schema.prisma#L17391)) — false = muted for this scope / channel (14 §6 per-record mute, 12 §17 per-channel settings).
- `NotificationPreference.level` ([14](./14-notifications-activity-center.md), [L17391](../../api/prisma/schema.prisma#L17391)) — Record / module scope: all / important only / mentions and direct only / none (12 §17).
- `NotificationKeyword.disabled_until` ([14](./14-notifications-activity-center.md), [L17435](../../api/prisma/schema.prisma#L17435)) — 12 §32 — "disable temporarily": no matches until this time (null = while is_enabled).
- `WikiPoll.created_in_channel_id` ([15](./15-notion-business-docs.md), [L18528](../../api/prisma/schema.prisma#L18528)) — Messaging channel (12) the poll was created from in the composer; id only.
- `AutomationSettings.dead_letter_alert_channel_id` ([20](./20-automation-engine.md), [L22263](../../api/prisma/schema.prisma#L22263)) — 12 Messaging channel that also receives the alert; id only.
- `OutboundWebhook.channel_id` ([20](./20-automation-engine.md), [L23121](../../api/prisma/schema.prisma#L23121)) — 12 §40 — only messaging events from this channel; null = all channels the endpoint may see.
- `OutboundWebhook.include_direct_messages` ([20](./20-automation-engine.md), [L23121](../../api/prisma/schema.prisma#L23121)) — 12 §40, §53 — direct-message events are excluded unless explicitly enabled.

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

**Permission keys in the catalog today** (`api/prisma/seed/permission-catalog.ts`, 25 keys; `*` = sensitive):

| Resource key prefix | Actions |
| -- | -- |
| `messaging.analytics` | read |
| `messaging.audit` | read* |
| `messaging.calls` | start |
| `messaging.channel_members` | manage |
| `messaging.channels` | manage, read, create |
| `messaging.data` | export* |
| `messaging.encryption` | use, manage* |
| `messaging.external_users` | manage* |
| `messaging.integrations` | manage* |
| `messaging.messages` | delete_any*, read, post, pin, admin_read*, forward, schedule, self_destruct |
| `messaging.moderation` | manage |
| `messaging.retention` | manage* |
| `messaging.settings` | manage* |
| `messaging.templates` | manage |
| `messaging.users` | manage |

Definition of done for each resource of this module: permission keys in the catalog and in the role templates, seed re-run, REST endpoint, MCP tool, service-account and API-key access verified, webhook events and automation triggers declared, audit events written, tests for allow / deny / wrong scope / wrong organization.

<!-- access-channels:end -->

## 1. Overview

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Build a first-class internal messaging and collaboration system comparable to Slack, designed as a core module of the Agency Operating System.

The messaging module provides real-time communication between employees, teams, project members, customers where explicitly enabled, and other authorized users.

The system should support both persistent team communication and contextual communication attached to business records such as projects, tasks, deals, customers, proposals, contracts, and support tickets.

The messaging system must be independent from the CRM's marketing/campaign functionality and from the separate email/SMS communications module.

### Primary goals

* Replace fragmented internal communication across chat applications.
* Provide organized communication instead of one large message stream.
* Connect conversations directly to agency work.
* Make project and business context available without requiring users to search multiple systems.
* Support fast real-time communication while preserving searchable history.
* Provide strong permissions, notifications, moderation, retention, and audit capabilities.
* Support extensibility for future integrations and external communication channels.

---

## 2. Messaging Architecture

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `expires_at` · enum `ChannelKind` ([L13764](../../api/prisma/schema.prisma#L13764))
<!-- schema-section:end -->

The messaging system should contain several communication primitives:

* Direct messages
* Group direct messages
* Public channels
* Private channels
* Project channels
* Customer channels
* Announcement channels
* Temporary/group conversations
* Threaded discussions
* Contextual comments attached to business records

A user should be able to move from a message to the related project, customer, task, deal, ticket, proposal, contract, or other record.

### Core hierarchy

**Organization → Team → Channel → Message → Thread → Attachments/Reactions/Mentions/Links**

Direct messaging exists alongside the channel hierarchy.

---

## 3. Organizations & Teams

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `team_id`
<!-- schema-section:end -->

> Defined by → [01](./01-users-organizations-permissions.md) §8 (Organization), §16 (Branch), §40 (Team) · Linear LOG-406.

The messaging system operates within an Organization. Channels can be scoped to a Team or Branch. There is no separate "workspace" concept; where earlier drafts said workspace, read Organization or Team.

## 4. Users & Presence

<!-- schema-section:start -->
> **Schema:** `MessagingPresence` ([messaging_presence](../../api/prisma/schema.prisma#L14878)): `status_expires_at`, `status_text` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `presence_visibility` · enum `MessagingPresenceState` ([L13905](../../api/prisma/schema.prisma#L13905))
<!-- schema-section:end -->

The messaging identity is the Member (01 §24). Employee profile data stays in 10; messaging only adds presence and status.

### Presence states

* Active
* Away
* Do Not Disturb
* Offline
* Custom status

### Custom status

Users can configure:

* Status text
* Optional emoji/icon
* Expiration
* Start/end date
* Automatic expiration

Examples:

* In a meeting
* Working remotely
* On vacation
* Focusing
* Out of office

Presence should be visible according to organization privacy settings.

---

## 5. Direct Messages

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `dm_key` · `ChannelCall` ([channel_calls](../../api/prisma/schema.prisma#L15187)) · enum `ChannelKind` ([L13764](../../api/prisma/schema.prisma#L13764))
<!-- schema-section:end -->

Users can communicate privately through direct messages.

### Supported types

* One-to-one DM
* Group DM
* Multi-person conversation

### DM functionality

* Send messages
* Edit messages
* Delete messages subject to policy
* Reply in threads
* React
* Mention users
* Attach files
* Share links
* Search conversation
* Pin messages
* Save/bookmark messages
* Mark unread
* Add reminders
* Start huddle/call if supported
* View participants
* Leave group DM where applicable

### DM history

Messages remain available according to organization retention policies.

### Encrypted DMs

A DM or group DM can be fully encrypted (at creation or later in its settings), or single messages can be encrypted with the composer's lock toggle. See §56.

---

## 6. Channels

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)) · enum `ChannelKind` ([L13764](../../api/prisma/schema.prisma#L13764)) · enum `ChannelStatus` ([L13782](../../api/prisma/schema.prisma#L13782))
<!-- schema-section:end -->

Channels are persistent spaces for team communication.

### Channel types

#### Public channel

Visible and discoverable by all authorized Members of the Organization (or Team/Branch scope).

#### Private channel

Visible only to explicitly invited members.

#### Project channel

Automatically associated with a project.

#### Customer channel

Associated with a specific customer and optionally accessible by external customer users.

#### Announcement channel

Restricted posting permissions for controlled company-wide communication.

#### Archived channel

Read-only or restricted channel preserved for historical access.

---

## 7. Channel Properties

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `company_id`, `external_access_enabled`, `name`, `project_id`, `slug`, `team_id` · enum `ChannelPostingPolicy` ([L13789](../../api/prisma/schema.prisma#L13789)) · enum `ChannelVisibility` ([L13776](../../api/prisma/schema.prisma#L13776))
<!-- schema-section:end -->

Each channel should support:

* Channel name
* Unique identifier
* Display name
* Description
* Purpose
* Channel type
* Visibility
* Owner
* Admins
* Members
* Created date
* Created by
* Associated project
* Associated customer
* Associated team
* Associated business record
* Topic
* Icon/avatar
* Notification defaults
* Posting permissions
* Retention policy
* Archive status
* External access status
* Custom fields where appropriate

---

## 8. Channel Lifecycle

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)) · enum `ChannelStatus` ([L13782](../../api/prisma/schema.prisma#L13782))
<!-- schema-section:end -->

Channels should support:

* Create
* Rename
* Configure
* Invite members
* Remove members
* Leave
* Archive
* Unarchive
* Delete where permitted
* Convert channel type where permitted

Archived channels should preserve historical messages and files while preventing normal new activity.

---

## 9. Channel Membership

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `auto_join`, `membership_rules` · `ChannelAccessRequest` ([channel_access_requests](../../api/prisma/schema.prisma#L15343)) · `ChannelMember` ([channel_members](../../api/prisma/schema.prisma#L14291)) · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `default_channel_ids` · enum `ChannelAccessRequestKind` ([L15328](../../api/prisma/schema.prisma#L15328)) · enum `ChannelAccessRequestStatus` ([L15334](../../api/prisma/schema.prisma#L15334)) · enum `ChannelMemberRole` ([L13797](../../api/prisma/schema.prisma#L13797)) · enum `ChannelMembershipSource` ([L13807](../../api/prisma/schema.prisma#L13807))
<!-- schema-section:end -->

Channel membership should support:

* Manual invitation
* Team-based membership
* Role-based membership
* Project-based automatic membership
* Customer-based membership
* Optional automatic membership for organization-wide channels

### Membership roles

* Owner
* Admin
* Member
* Guest
* External participant
* Read-only participant

Membership changes should be recorded in channel history.


> **Access requests.** "Request to join" a private or hidden channel and "Request to post" in a restricted channel create a `ChannelAccessRequest` (`kind` JOIN or POST, `status` PENDING, APPROVED, DENIED, CANCELLED, `note`, decision fields); channel admins and `messaging.channel_members.manage` decide.
---

## 10. Messages

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `metadata` · enum `MessageKind` ([L13846](../../api/prisma/schema.prisma#L13846))
<!-- schema-section:end -->

Messages are the fundamental communication unit.

### Message properties

* Message ID
* Channel/conversation ID
* Sender
* Message content
* Created timestamp
* Updated timestamp
* Edited timestamp
* Thread relationship
* Reply count
* Attachments
* Reactions
* Mentions
* Links
* Shared records
* Saved/bookmarked state
* Pin state
* Deleted state
* Metadata
* Message version/history where required

---

## 11. Message Composer

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `body`, `expire_after_seconds`, `expires_at`, `forwarded_from_message_id`, `quoted_message_id`, `scheduled_for` · `MessageDraft` ([message_drafts](../../api/prisma/schema.prisma#L14808)): `scheduled_for` · `MessagingMemberSettings` ([messaging_member_settings](../../api/prisma/schema.prisma#L14908)): `composer_preferences`
<!-- schema-section:end -->

The composer should provide a rich messaging experience.

### Supported capabilities

* Plain text
* Rich text
* Markdown
* Bold
* Italic
* Strikethrough
* Inline code
* Code blocks
* Block quotes
* Bulleted lists
* Numbered lists
* Links
* Mentions
* Channel mentions
* Emoji
* Reactions
* Attachments
* Record links
* Message previews
* Drag-and-drop files
* Paste images
* Voice messages if enabled

### Composer actions

* Send
* Schedule message
* Save draft
* Cancel
* Edit
* Reply
* Quote
* Forward/share where permitted
* Self-destruct timer

### Scheduled messages (implemented)

* **Composer.** The arrow next to **Send** opens **Send later** with three presets (In 1 hour, Tomorrow at 9:00, Monday at 9:00) and **Custom date & time…**. The time must be at least 30 seconds away and no more than 1 year. This needs `messaging.messages.schedule`.
* **Storage.** The message is created with status `SCHEDULED`, `scheduled_for` and `sent_at = null`. Mentions are kept in `metadata.pending_mentions` until delivery, so nobody is notified early. No counters, unread state or realtime events are touched.
* **Who sees it.** Only the author. Unsent statuses (`SCHEDULED`, `SENDING`, `FAILED`) are excluded from lists, threads, search, the files tab and the last-reply preview. Reading one directly is allowed only for its author.
* **Delivery.** `MessageTimersService` sweeps every 10 seconds. It claims each due message atomically (`SCHEDULED → SENDING`), so several API instances are safe. A message stuck in `SENDING` for 5 minutes is retried.
  * Before sending, delivery checks that the author is still active and still a member, the conversation is not archived, and the thread still exists. For encrypted messages it also checks the key epoch (§56).
  * On failure the message becomes `FAILED` with `metadata.failure_reason`, and the author gets a notification linking to `/messages/scheduled`.
  * On success it becomes `SENT`, with `sent_at = created_at = now`, so it takes its place in the timeline at the moment it went out. Mention rows are created for people who are still members, then counters, notifications and realtime events run exactly as for a normal post. The audit event is `message.posted`, recorded under the author's membership with channel `automation`.
* **Managing.** `/messages/scheduled` lists my unsent messages (`GET /messaging/scheduled`), with these actions:
  * **Send now** / **Reschedule**: `PATCH /messaging/messages/:id/schedule`. A time in the past sends at once.
  * **Delete**: `DELETE /messaging/messages/:id`. It hard-deletes the message (audit `message.schedule_cancelled`), since nobody saw it.
  * Editing an unsent message keeps no version history and does not mark it "edited".
  * The composer shows "N scheduled messages in this conversation".
* **Audit.** `message.scheduled`, `message.rescheduled`, `message.schedule_cancelled`, `message.schedule_failed`.
* **MCP.** `messaging_messages_post` takes `scheduled_for`. Also `messaging_messages_scheduled` and `messaging_messages_reschedule`.

### Self-destructing messages (implemented)

* **Composer.** The timer button offers Off, 1 minute, 1 hour, 1 day, 1 week, 1 month and **Custom date & time…**. This needs `messaging.messages.self_destruct`.
  * A length is stored as `expire_after_seconds`. It is counted from when the message is sent, so a scheduled message starts its timer at delivery.
  * A date is stored as `expires_at`. It must be at least 1 minute after the send time.
  * The timer runs from 1 minute to 1 year.
* **Change the timer later.** The author changes it from the message menu (**Change timer**, or **Disappear…** on a message without one): Off, In 1 minute … In 1 month, or a custom date and time. `PATCH /messaging/messages/:id/expiry` `{ expire_after_seconds | expires_at | off }`, MCP `messaging_messages_set_expiry`, permission `messaging.messages.self_destruct`, author only.
  * On a sent message a length counts from now. On a scheduled message it still counts from delivery, and a date must be at least 1 minute after the send time.
  * It can also give a plain message a timer, or turn a timer off.
  * Audit `message.expiry_changed`. Realtime `message.updated` (scheduled: `message.scheduled` to the author).
* **Display.** The message shows a countdown badge, red with a bomb icon for the last 10 seconds. At zero the row breaks into fragments (clipped copies of the row) that pop up and fall away like confetti, with confetti bits in the theme colours (`app/src/features/messaging/utils/message-explosion.ts`). The gap closes and "This message disappeared." takes its place. The same happens when the server's `message.deleted` (expired) event arrives first, for example when the clocks differ. With reduced motion it only fades out.
* **Wipe.** The 10-second sweep calls `expireMessage`. It clears:
  * `body`, `body_plain`, `body_rich`, the ciphertext and `metadata`,
  * versions, reactions, link previews, pins, saved entries and attachment rows.
  * It sets `deleted_at`, `delete_reason = 'expired'` and status `DELETED`.
  * Files used by no other message are purged right away (`DocumentsService.purgeEphemeral`, not the trash). Files under legal hold or locked go to the trash instead.
* **Legal hold** (§58). When a hold covers the message, it is only hidden and the content is kept for the hold.
* **Audit and realtime.** Audit `message.expired`, event `messaging.message.expired`, realtime `message.deleted` with `expired: true`.
* **Forwarding.** Self-destructing messages cannot be forwarded (`expiring_forward`).

### Forwarding (implemented)

* **Action.** **Forward…** in a message's **…** menu opens a dialog. You pick up to 10 conversations, which excludes encrypted and archived ones, and can add an optional comment. This needs `messaging.messages.forward`. The endpoint is `POST /messaging/messages/:id/forward`, MCP `messaging_messages_forward`.
* **Rules.** Only sent USER messages can be forwarded, not encrypted (`encrypted_forward`), self-destructing (`expiring_forward`), deleted or system ones. Every target is checked before anything is sent: membership, the right to post, restrictions, and not encrypted (`encrypted_conversation`).
* **The copy.** Each target gets a new message with `forwarded_from_message_id`. It carries the same text and the same files (new attachment rows that point to the same documents), plus `metadata.forwarded`:
  * `author_name` and `author_membership_id`, and `sent_at`.
  * `channel_label`, set only when the source is a public channel, so a private conversation's name is never revealed.
  * Mentions in the copy do not notify anyone again.
  * The comment is posted right after the copy as a normal message.
* **Audit.** `message.forwarded`, plus `message.forwarded_copy` for each copy.

---

## 12. Threads

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `parent_message_id` · `MessageThreadFollower` ([message_thread_followers](../../api/prisma/schema.prisma#L14725))
<!-- schema-section:end -->

Threads provide focused discussions underneath a parent message.

### Thread functionality

* Start thread
* Reply
* Mention users
* Attach files
* React
* Quote
* Mark unread
* Follow/unfollow thread
* Subscribe/unsubscribe
* View participants
* View reply count

Users should be able to follow a thread without receiving all channel activity.

---

## 13. Message Editing & Deletion

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `delete_reason`, `is_edited` · `MessageVersion` ([message_versions](../../api/prisma/schema.prisma#L14515)) · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `allow_delete_own_messages`, `delete_own_time_limit_minutes`, `edit_time_limit_minutes`, `preserve_edit_history`, `show_deleted_placeholder` · enum `MessageDeliveryStatus` ([L13860](../../api/prisma/schema.prisma#L13860))
<!-- schema-section:end -->

Users should be able to edit messages according to permissions.

### Editing

* Edit own message
* Record edited timestamp
* Optionally preserve edit history
* Display edited indicator

### Deletion

Organizations should configure whether users can:

* Delete own messages
* Delete messages within a time limit
* Delete messages at any time
* Allow admins to delete messages

Deleted messages should follow organization retention and audit rules.

---

## 14. Message Reactions

<!-- schema-section:start -->
> **Schema:** `MessageReaction` ([message_reactions](../../api/prisma/schema.prisma#L14536)) · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `allowed_reactions`
<!-- schema-section:end -->

Users should be able to react to messages.

### Features

* Emoji reactions
* Multiple reactions
* Reaction counts
* Add/remove own reaction
* View users who reacted

Organizations may define allowed reaction sets.

---

## 15. Mentions

<!-- schema-section:start -->
> **Schema:** `MessageMention` ([message_mentions](../../api/prisma/schema.prisma#L14556)): `read_at` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `broadcast_mention_policy` · enum `MessageMentionKind` ([L13872](../../api/prisma/schema.prisma#L13872))
<!-- schema-section:end -->

Messaging should support contextual mentions.

### Mention types

* Individual user
* Team
* Channel
* Organization-wide mention
* Group/role mention

Examples:

* @Petros
* @Developers
* @Sales
* @channel
* @everyone

Mentions should trigger notifications according to recipient notification preferences and channel rules.


> **Read state.** `MessageMention.read_at` stores when the mentioned member opened or cleared the mention; the Mentions inbox filters on it (index `membership_id, read_at`).
---

## 16. Notifications

<!-- schema-section:start -->
> **Schema:** other modules: `Notification` ([notifications](../../api/prisma/schema.prisma#L17087)) ([14](./14-notifications-activity-center.md))
<!-- schema-section:end -->

> Engine defined by → [14 Notifications & Activity Center](./14-notifications-activity-center.md) · Linear LOG-403. Messaging emits the events below; 14 owns channels, global preferences, inbox and delivery. Sections 17–18 describe only the messaging-specific settings layered on top of 14.

### Notification events emitted

* Direct message
* Mention
* Thread reply
* Reaction
* New channel message
* Channel invitation
* Added to group DM
* Message reminder
* Pinned message
* Shared record update
* Customer message
* Announcement

Channels (in-app, desktop, browser, push, email) are provided by 14 §5.

---

## 17. Notification Preferences

<!-- schema-section:start -->
> **Schema:** `ChannelMember` ([channel_members](../../api/prisma/schema.prisma#L14291)): `muted_until` · `ChannelNotificationSetting` ([channel_notification_settings](../../api/prisma/schema.prisma#L14335)): `schedule` · `MessagingMemberSettings` ([messaging_member_settings](../../api/prisma/schema.prisma#L14908)) · enum `ChannelNotificationLevel` ([L13829](../../api/prisma/schema.prisma#L13829)) — other modules: `NotificationPreference` ([notification_preferences](../../api/prisma/schema.prisma#L17391)): `enabled` ([14](./14-notifications-activity-center.md)) · `NotificationRecipientSettings` ([notification_recipient_settings](../../api/prisma/schema.prisma#L17334)) ([14](./14-notifications-activity-center.md)) · enum `NotificationLevel` ([L16858](../../api/prisma/schema.prisma#L16858)) ([14](./14-notifications-activity-center.md))
<!-- schema-section:end -->

Global preferences, Do Not Disturb and digest settings live in 14 §6. Messaging adds **per-channel and per-conversation** settings:

### Preferences

* All messages
* Mentions and direct messages
* Only direct messages
* Nothing
* Custom per-channel settings

Additional settings:

* Thread notifications
* Reaction notifications
* Keyword notifications
* Desktop notifications
* Mobile notifications
* Email notifications
* Sound
* Notification schedule
* Do Not Disturb schedule

---

## 18. Notification Inbox

<!-- schema-section:start -->
> **Schema:** `MessageMention` ([message_mentions](../../api/prisma/schema.prisma#L14556)): `read_at` — other modules: `Notification` ([notifications](../../api/prisma/schema.prisma#L17087)) ([14](./14-notifications-activity-center.md)) · enum `NotificationCategory` ([L16828](../../api/prisma/schema.prisma#L16828)) ([14](./14-notifications-activity-center.md))
<!-- schema-section:end -->

The inbox is the Activity Center of 14 §7. Messaging contributes these categories and actions to it rather than building a separate inbox:

### Categories

* Mentions
* Replies
* Direct messages
* Reactions
* Channel activity
* Invitations
* Reminders
* Shared record events

### Actions

* Mark read
* Mark unread
* Mark all read
* Open source message
* Filter
* Search
* Clear notification

---

## 19. Unread Management

<!-- schema-section:start -->
> **Schema:** `ChannelReadState` ([channel_read_states](../../api/prisma/schema.prisma#L14683)): `marked_unread_from_id` · `MessageMention` ([message_mentions](../../api/prisma/schema.prisma#L14556))
<!-- schema-section:end -->

Users should be able to manage unread content.

### Features

* Unread message indicators
* Unread channel count
* Unread DM count
* Mention count
* Mark channel read
* Mark conversation read
* Mark message unread
* Jump to first unread
* Global unread inbox

---

## 20. Saved Messages & Bookmarks

<!-- schema-section:start -->
> **Schema:** `MessageReminder` ([message_reminders](../../api/prisma/schema.prisma#L14780)) · `SavedMessage` ([saved_messages](../../api/prisma/schema.prisma#L14763))
<!-- schema-section:end -->

Users should be able to save important messages.

### Saved message features

* Save message
* Remove save
* Add personal reminder
* Add note
* Filter saved messages
* Search saved messages
* Open original conversation

Saved messages are personal unless explicitly shared.

---

## 21. Message Reminders

<!-- schema-section:start -->
> **Schema:** `MessageReminder` ([message_reminders](../../api/prisma/schema.prisma#L14780)) · enum `MessageReminderStatus` ([L13913](../../api/prisma/schema.prisma#L13913))
<!-- schema-section:end -->

Users should be able to create reminders from messages.

### Reminder options

* Later today
* Tomorrow
* Next week
* Custom date/time

When triggered, the user receives a notification linking back to the original message.

---

## 22. File & Attachment Sharing

<!-- schema-section:start -->
> **Schema:** `MessageAttachment` ([message_attachments](../../api/prisma/schema.prisma#L14589)): `preview` · enum `MessageAttachmentKind` ([L13883](../../api/prisma/schema.prisma#L13883))
<!-- schema-section:end -->

Messaging should support file sharing.

### Supported attachment types

* Images
* PDFs
* Documents
* Spreadsheets
* Presentations
* Videos
* Audio
* Archives
* Other configured file types

### Attachment metadata

* File name
* Type
* Size
* Uploader
* Upload date
* Associated message
* Associated conversation
* Preview
* Download/access permissions

Attachments are Documents owned by [17 Documents & File Management](./17-documents-file-management.md) (LOG-407), linked to the message and conversation. Vault entries (17 §12) cannot be attached; only a reference link is shared.

---

## 23. Link Sharing & Previews

<!-- schema-section:start -->
> **Schema:** `MessageLinkPreview` ([message_link_previews](../../api/prisma/schema.prisma#L14621)) · enum `MessageLinkPreviewStatus` ([L13897](../../api/prisma/schema.prisma#L13897))
<!-- schema-section:end -->

Messages containing URLs should support link previews.

### Preview data

* Title
* Description
* Image
* Domain
* URL

Internal application links should generate rich previews for:

* Projects
* Tasks
* Customers
* Contacts
* Deals
* Proposals
* Contracts
* Invoices
* Payments
* Tickets
* Documents

Users should not receive access to a record they are not authorized to view.

---

## 24. Business Record Sharing

<!-- schema-section:start -->
> **Schema:** `MessageRecordShare` ([message_record_shares](../../api/prisma/schema.prisma#L14646)): `snapshot`
<!-- schema-section:end -->

Messaging should be deeply connected to the Agency OS.

Users should be able to share records directly inside conversations.

### Supported records

* Project
* Task
* Milestone
* Customer
* Contact
* Lead
* Deal
* Proposal
* Contract
* Invoice
* Payment
* Support ticket
* Employee
* Document
* Poll (Docs, 15 §5b)

### Polls in conversations

A shared poll (`WIKI_POLL`) is not shown as a link card: the message renders the whole poll with inline voting and live
results (realtime `docs.poll_updated`, then a REST refetch with the reader's permissions). The composer's **+** menu has
**Poll** (needs `docs.polls.create` and `docs.polls.read`): it creates the poll in Docs with `created_in_channel_id` and
posts it at once as its own message with the poll as its only record share. In an end-to-end encrypted conversation the
reference travels inside the ciphertext, but the poll itself is a Docs record and is not encrypted; the dialog says so.

### Shared record preview

A shared record should display:

* Record name
* Type
* Status
* Owner
* Relevant summary
* Key metadata
* Open record action

---

## 25. Contextual Messaging

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)) · enum `ChannelKind` ([L13764](../../api/prisma/schema.prisma#L13764))
<!-- schema-section:end -->

Business records should optionally contain a dedicated conversation area.

Examples:

* Project discussion
* Task discussion
* Deal discussion
* Customer discussion
* Support ticket discussion
* Proposal discussion

### Requirements

* Conversation history linked to the record
* Record members inherit access according to permissions
* Messages remain searchable
* Record activity can surface relevant messages
* Notifications follow normal messaging rules

---

## 26. Project Channels

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `project_id` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `auto_create_project_channels` — other modules: `Project` ([projects](../../api/prisma/schema.prisma#L6455)): `channel_id` ([05](./05-project-management.md))
<!-- schema-section:end -->

Projects should be able to create a dedicated communication channel.

When a project is created, the system may optionally create:

`#project-project-name`

The channel can automatically include:

* Project manager
* Assigned employees
* Project stakeholders

Customers should not automatically gain access unless explicitly configured.

### Project channel content

* Project discussions
* Decisions
* Status updates
* File sharing
* Task links
* Milestone discussions
* Meeting notes
* Change requests
* Project announcements

---

## 27. Customer / External Messaging

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `company_id`, `external_access_enabled` · `ChannelInvitation` ([channel_invitations](../../api/prisma/schema.prisma#L15292)) · `ChannelMember` ([channel_members](../../api/prisma/schema.prisma#L14291)) · `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `author_user_id` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `external_access_enabled` · enum `ChannelInvitationStatus` ([L15283](../../api/prisma/schema.prisma#L15283))
<!-- schema-section:end -->

The system should optionally support external participants.

This allows customers to participate in selected conversations without accessing internal channels.

Ownership rule for customer communication:

* **Project collaboration** (ongoing discussion about a project with the customer) is a Messaging project customer channel, shown in 07 Customer Portal §6.
* **Support** (questions, problems, requests) is a Support conversation and Ticket in 13, including live chat and inbound email. Messaging does not implement a support inbox.
* External participants are Customer Portal Users (01 §79) or guests/external collaborators (01 §77–78); Messaging does not create its own external identities.

### External participant capabilities

* Secure login
* Access assigned customer channels
* Send messages
* Reply to threads
* Upload permitted files
* View permitted shared records
* Receive notifications
* Leave conversation

### External participant restrictions

External users must not automatically see:

* Internal channels
* Internal notes
* Private employee discussions
* Internal CRM information
* Financial records
* Employee information
* Other customers


> **Guest invitations.** Inviting an external person creates a `ChannelInvitation` (`email`, `role`, `guest_kind`, `external_label`, `access_expires_at`, `token_hash`, `status` PENDING, ACCEPTED, EXPIRED, REVOKED, `expires_at`); accepting it creates the `ChannelMember` and sets `external_user_id`. Requires `messaging.external_users.manage`.
---

## 28. Internal vs External Messages

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)) · `Message` ([messages](../../api/prisma/schema.prisma#L14392)) · enum `MessageVisibility` ([L13854](../../api/prisma/schema.prisma#L13854))
<!-- schema-section:end -->

Customer-facing channels should clearly distinguish:

* Internal messages
* External messages

The UI should make external visibility obvious before sending.

The system should prevent accidental posting of internal content into customer-facing conversations through clear permission boundaries and confirmation where appropriate.

---

## 29. Announcements

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `require_acknowledgement` · `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `is_announcement` · `MessageAcknowledgement` ([message_acknowledgements](../../api/prisma/schema.prisma#L14666)) · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `announcement_policy` · enum `ChannelPostingPolicy` ([L13789](../../api/prisma/schema.prisma#L13789))
<!-- schema-section:end -->

Organizations should be able to create announcement channels.

### Functionality

* Restricted posting
* Organization-wide visibility
* Important message styling
* Optional acknowledgement
* Pinning
* Scheduled announcements
* Read tracking where configured

Potential uses:

* Company announcements
* Policy changes
* Product releases
* Holiday notices
* Operational updates

---

## 30. Search

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `body_plain`, `has_attachments`, `search_vector`
<!-- schema-section:end -->

Messaging requires powerful global search.

Encrypted content (§56) is not indexed. Inside an open encrypted conversation, search covers only messages the browser has already decrypted.

### Search scope

* Messages
* Channels
* DMs
* Threads
* Attachments
* Shared records
* Users

### Search filters

* Sender (`from`)
* Channel / conversation (`channel_ids`)
* Channels only or DMs only (`conversation_type`)
* Date range (`after`, `before`)
* Has attachment, has link, has reaction, pinned, has shared record (`has`)
* Mentioned user (`mentions`; "Includes me" = the caller)
* Threads only (`threads_only`), saved by me (`saved`)
* Keyword (every word, substring, also in file names), exact phrase (`"…"`), exclusion (`-word`)
* Sort: newest or oldest first; paginated with the total count

### Search UX (Slack-style)

* **Search page** (`/messages/search`): text box with filter chips (From, In, Includes me, Has a link, Threads only, date, More, sort, Reset). Every filter is in the URL. Results highlight the matched terms.
* **Typed modifiers**: `from:@name`, `in:#channel`, `in:dms`, `mentions:@name`, `has:link|file|reaction|pin|record`, `is:thread|saved|pinned`, `before:` / `after:` / `on:` (YYYY-MM-DD), `during:today|yesterday|week|month`. Resolved in the browser into the structured filters; unknown values stay in the text.
* **Per-conversation search**: a search button in the conversation header (and Ctrl/⌘+F) opens a box scoped to the conversation (`in:` tag, removable), quick filters (From me, Includes me, Has a link, Threads only), a live preview of matches, and Enter for all results on the search page. In encrypted conversations the box also searches the messages already loaded and decrypted on the device.
* API and MCP (`messaging_messages_search`) take the same structured filters.

Selecting a result opens the conversation at the exact message (`/messages/c/:id?message=<id>`, or `?thread=<root>&message=<id>` for replies): older pages load until the message is there, then it is scrolled into view and highlighted. Global search results (§31) link the same way.

---

## 31. Global Search Integration

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Messaging search should integrate with the Agency OS global search.

A global search may return:

* CRM records
* Projects
* Tasks
* Documents
* Contracts
* Proposals
* Invoices
* Support tickets
* Messages
* Channels
* Employees

All results must respect permissions.

---

## 32. Keywords & Custom Notifications

<!-- schema-section:start -->
> **Schema:** other modules: `NotificationKeyword` ([notification_keywords](../../api/prisma/schema.prisma#L17435)): `disabled_until` ([14](./14-notifications-activity-center.md))
<!-- schema-section:end -->

Users should optionally subscribe to specific keywords. Built as 14 keyword subscriptions (`NotificationKeyword`, 14 §6 "Keyword subscriptions"): Messaging owns no keyword table; 14 matches channel messages and notifies.

Users should be able to:

* Create keyword
* Edit keyword
* Delete keyword
* Disable temporarily

When the term appears in an authorized conversation, the user receives a notification.

---

## 33. Channel Organization

<!-- schema-section:start -->
> **Schema:** `ChannelMember` ([channel_members](../../api/prisma/schema.prisma#L14291)): `is_favorite` · `ChannelSection` ([channel_sections](../../api/prisma/schema.prisma#L14839)) · `ChannelSectionItem` ([channel_section_items](../../api/prisma/schema.prisma#L14860)) · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `default_sections`
<!-- schema-section:end -->

Users should be able to organize channels.

### Features

* Favorites
* Custom sections
* Recently viewed
* Unread
* Direct messages
* Channels
* Projects
* Customer channels
* Archived

### Custom channel sections

Users may create sections such as:

* My Projects
* Sales
* Management
* Important Customers
* Internal

---

## 34. Channel Discovery

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `member_count` · `ChannelAccessRequest` ([channel_access_requests](../../api/prisma/schema.prisma#L15343)) · enum `ChannelAccessRequestKind` ([L15328](../../api/prisma/schema.prisma#L15328)) · enum `ChannelAccessRequestStatus` ([L15334](../../api/prisma/schema.prisma#L15334)) · enum `ChannelVisibility` ([L13776](../../api/prisma/schema.prisma#L13776))
<!-- schema-section:end -->

Users should be able to discover authorized channels.

### Discovery options

* Browse channels
* Search channels
* Filter by department
* Filter by project
* Filter by topic
* View member count
* View channel description
* Join public channels where allowed

Private channels should not expose sensitive metadata to unauthorized users.

---

## 35. Message Formatting

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `body`
<!-- schema-section:end -->

The messaging editor should support rich formatting without becoming unnecessarily complex.

### Formatting

* Bold
* Italic
* Strikethrough
* Inline code
* Code blocks
* Lists
* Quotes
* Links
* Headings where supported
* Tables where supported
* Emoji

Keyboard shortcuts should be supported for common actions.

---

## 37. Integrations

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `settings` · `MessagingIntegration` ([messaging_integrations](../../api/prisma/schema.prisma#L15137)) · enum `MessagingIntegrationKind` ([L13969](../../api/prisma/schema.prisma#L13969)) · enum `MessagingIntegrationStatus` ([L13986](../../api/prisma/schema.prisma#L13986))
<!-- schema-section:end -->

The messaging system should support integrations with the rest of the Agency OS and external tools.

### Internal integrations

* CRM
* Projects
* Tasks
* Customers
* Proposals
* Contracts
* Finance
* Support
* Employees
* Documents
* Calendar

### External integrations

Moving history in from Slack (channels, threads, reactions, files, and each member's own DMs) is specified in [23 Data Migration](./23-data-migration-imports.md) §5. Keeping chosen Slack channels and chats in sync afterwards, one way or both ways, is 23 §18.

Potential integrations:

* GitHub
* GitLab
* Jira
* Linear
* Google Drive
* Notion
* Microsoft 365
* Google Workspace
* Slack
* Discord
* Webhooks
* Custom API integrations

External integrations should be implemented as controlled event/message sources rather than tightly coupling the messaging core to a single provider.

### Inbound webhook security

* The webhook URL carries a random token (`lqm_…`); only its sha256 is stored, and it is shown once at create and rotate.
* Every integration also has a signing secret (`lqms_…`), stored encrypted and shown once with the URL.
* With `require_signature` (on by default in the UI), each post must carry `X-Lq-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`. Posts older or newer than 5 minutes, or with a bad signature, are refused with 401 `hook_signature_invalid`. `event_id` dedupes retries inside that window.
* The rate limit per integration is per minute and holds across API instances (Redis); over it the API answers 429 `integration_rate_limited`.

---

## 38. Integration Messages

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `integration_id`, `integration_source` · `MessagingIntegration` ([messaging_integrations](../../api/prisma/schema.prisma#L15137)): `bot_display_name` · enum `MessageKind` ([L13846](../../api/prisma/schema.prisma#L13846)) · enum `MessagingIntegrationKind` ([L13969](../../api/prisma/schema.prisma#L13969))
<!-- schema-section:end -->

External systems may create messages or notifications inside designated channels.

Examples:

* New GitHub pull request
* Pull request merged
* Deployment failed
* Customer ticket created
* Payment failed
* Proposal accepted
* Contract signed
* New lead created

Integration messages should clearly indicate their external source.

---

## 39. Webhooks & API

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `client_message_id` — other modules: `OutboundWebhook` ([outbound_webhooks](../../api/prisma/schema.prisma#L23121)) ([20](./20-automation-engine.md))
<!-- schema-section:end -->

Messaging must expose an extensible API.

### Core API capabilities

* Create conversation
* Retrieve conversation
* List conversations
* Add/remove members
* Send message
* Edit message
* Delete message
* Retrieve message
* Search messages
* Create thread
* Reply to thread
* Add reaction
* Remove reaction
* Upload attachment
* Create channel
* Update channel
* Archive channel
* Manage channel membership
* Read notification state
* Create reminders

### API principles

* Stable resource IDs
* Predictable resource relationships
* Authentication and authorization
* Idempotent write operations where appropriate
* Pagination
* Filtering
* Rate limiting
* Versioning strategy
* Auditability

---

## 40. Messaging Webhooks

<!-- schema-section:start -->
> **Schema:** other modules: `OutboundWebhook` ([outbound_webhooks](../../api/prisma/schema.prisma#L23121)): `channel_id`, `include_direct_messages` ([20](./20-automation-engine.md))
<!-- schema-section:end -->

Support events such as:

* `message.created`
* `message.updated`
* `message.deleted`
* `message.reaction_added`
* `message.reaction_removed`
* `thread.created`
* `thread.reply_created`
* `channel.created`
* `channel.updated`
* `channel.archived`
* `member.added`
* `member.removed`
* `mention.created`
* `attachment.created`
* `external_user.added`

Webhook delivery should support retries, signatures, event IDs, and idempotency.

---

## 41. Real-Time Communication

<!-- schema-section:start -->
> **Schema:** `MessagingMemberSettings` ([messaging_member_settings](../../api/prisma/schema.prisma#L14908)): `share_typing_indicator` · `MessagingPresence` ([messaging_presence](../../api/prisma/schema.prisma#L14878))
<!-- schema-section:end -->

Messaging should be real-time.

### Real-time requirements

* New messages appear without page refresh
* Typing indicators
* Presence updates
* Read state updates
* Reaction updates
* Thread updates
* Channel membership updates
* Notification updates

### Connection handling

The client should gracefully handle:

* Network interruptions
* Reconnection
* Duplicate events
* Missed events
* Offline state
* Connection recovery

Messages should not be lost because of temporary connectivity issues.

---

## 42. Typing Indicators

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Support typing indicators for:

* DMs
* Group DMs
* Channels
* Threads

Typing indicators should be ephemeral and should not be stored as permanent message records.

---

## 43. Read Receipts

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `read_receipts_enabled` · `ChannelReadState` ([channel_read_states](../../api/prisma/schema.prisma#L14683)) · `MessageReadReceipt` ([message_read_receipts](../../api/prisma/schema.prisma#L14709)) · `MessagingMemberSettings` ([messaging_member_settings](../../api/prisma/schema.prisma#L14908)): `share_read_receipts` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `read_receipts_direct`
<!-- schema-section:end -->

Read receipts may be enabled depending on conversation type.

### Possible behavior

* DMs: read state
* Group conversations: read state
* Channels: unread state rather than per-user message receipts
* Customer conversations: configurable

Organizations should be able to configure privacy settings.

---

## 44. Voice & Video Calls

<!-- schema-section:start -->
> **Schema:** `ChannelCall` ([channel_calls](../../api/prisma/schema.prisma#L15187)) · `ChannelCallParticipant` ([channel_call_participants](../../api/prisma/schema.prisma#L15226)) · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `calls_enabled` · enum `ChannelCallKind` ([L13993](../../api/prisma/schema.prisma#L13993)) · enum `ChannelCallStatus` ([L14000](../../api/prisma/schema.prisma#L14000))
<!-- schema-section:end -->

> **Pricing (proposal, 2026-12-31):** call minutes per month are a plan limit (`messaging.call_minutes_per_month`) with extra minutes as an add-on; end-to-end encryption stays in every plan: [Pricing plans and billing features](https://claude.ai/artifact/6iVCtoaZDAPkRNYat2SFUt).

### 44.1 What exists today (implemented)

* Huddles and voice or video calls started from any conversation. Calls are announced with a system message (§91) and kept as call history (`ChannelCall`, `ChannelCallParticipant`).
* Media is a **WebRTC mesh** with at most `MAX_MEDIA_PEERS` = 6 peers, signaled through the realtime layer (`CallMediaService`). The server never sees media. If media fails, a huddle degrades to a presence session ("who is in the call").
* External meeting links (Google Meet, Teams, Zoom, custom) through `meeting_url`, or through a 19 Calendar event (`calendar_event_id`).
* Permission: starting, joining as host and recording need `messaging.calls.start` and `MessagingSettings.calls_enabled`.

**Decided 2026-12-29: the mesh is removed entirely.** All call media goes through LiveKit (§44.2). There is no mesh, no 6-person mode and no fallback path. Removal list for the implementation:
* API: `CallMediaService` (`services/call-media.service.ts`), the `calls/:id/media/{join,signal,state,leave}` endpoints in `workspace.controller.ts`, `MAX_MEDIA_PEERS`, `CALL_ICE_SERVERS`, the `call.peer.*` realtime events and the `messaging.call:<id>` media room in `messaging-realtime.service.ts`, and `media: { kind: 'webrtc_mesh', max_peers }` in the calls list response.
* App: `hooks/use-call-media.ts` and its mesh signaling, replaced by the LiveKit client SDK (`livekit-client`, with `@livekit/components-react` where it fits the design system).
* The "degrade to a presence session" behavior goes too. When media cannot connect, the call window shows an error with **Retry**.
* Participant rows (`ChannelCallParticipant`) and call history stay as they are.

The new subsections below are **planned, spec only**. Their tables and columns are proposed and are not in `schema.prisma` yet.

### 44.2 Larger calls (more participants)

Every call, including 1:1 calls and huddles, uses a **selective forwarding unit (SFU)**: every participant sends one stream (with simulcast layers) to the server, and the server forwards to each receiver only the layers it needs.

* **Media server (decided 2026-12-29): LiveKit.** LiveKit is an open-source SFU. The app talks to it only through its URL and API keys, so where it runs can change without code changes.
  * **Now (development and tests): LiveKit Cloud, free "Build" tier.** It is hosted by LiveKit and needs no server, TURN or ports on our side. Create a project on LiveKit Cloud and put its URL and keys in the platform environment (`.env.staging`). The free tier has monthly minute and participant limits. When a limit is hit, starting or joining a call shows "Calls are at their monthly limit". There is no fallback. Check the current limits on LiveKit's pricing page; they change.
  * **Later (production at scale): self-hosted LiveKit** (Apache 2.0, no licence fee) as a Docker service on Coolify, or on a Google Cloud VM, with TURN (coturn or LiveKit's built-in TURN). It needs a domain with TLS (for example `media.<platform domain>`) and open UDP ports for media. It costs only the server and its bandwidth, but we run, scale and monitor it ourselves. Moving there means changing `LIVEKIT_URL` and the keys. The other way out is a paid LiveKit Cloud plan.
  * **Keys:** LiveKit is platform infrastructure like Postgres and Redis, so `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` live in the platform environment, not in an organization's integrations (01 §156).
* **Not file storage:** a live call cannot run through file storage (Google Cloud Storage, S3). Storage is used only **after** the call, for recordings and exported transcripts (see Recording). The API issues short-lived room tokens. A token is bound to the call, the membership or external user, and that person's role in the call.
* **No configuration, no calls.** When the LiveKit keys are missing, `MessagingSettings.calls_enabled` is shown as unavailable in admin, and the call buttons are hidden with an admin hint. This is a single media path, with nothing to switch between.
* **Targets.** Up to **100 interactive participants** per call (`MessagingSettings.call_max_participants`, capped by plan). Up to 25 video tiles on screen, with pagination, plus speaker view (active speaker large) and gallery view. Audio-only participants count toward the limit but cost little.
* **Quality.** Simulcast and adaptive bitrate. Receivers subscribe only to visible tiles, and paused tiles stop video. Dominant-speaker detection, noise suppression, echo cancellation, a network quality indicator per participant, and audio-only fallback on weak networks.
* **Roles and host controls.** `ChannelCallParticipant.role` is HOST, COHOST, PARTICIPANT or AGENT. Hosts can mute one person or everyone, stop someone's camera or screen share, remove a participant, lock the call, turn the lobby on or off, promote a cohost, and end the call for all. People can mute or unmute themselves; a host cannot force anyone's microphone on.
* **Lobby.** External participants (customer channels, §27, 01 §79) wait in a lobby until a host admits them, unless the channel allows direct entry.
* **In-call features.** Raise hand (with queue order), reactions, in-call chat (saved as a thread on the call's system message), several screen shares at once with one pinned, picture-in-picture, a background blur or image (client-side only), and live participant list with speaking indicators.
* **Join from a calendar invite.** A 19 event can use an "OS call" conferencing type, whose link opens the call (and the lobby for guests) instead of an external provider.
* **Recording.** LiveKit Egress (on LiveKit Cloud now, self-hosted later) records a composite of the call and uploads it through 17's storage layer, which may be Google Cloud Storage, as a 17 Document (`recording_document_id`) in the channel's folder. A banner and a sound tell everyone the call is recorded, and people who join later see the banner too. This needs `messaging.calls.record*` and `MessagingSettings.call_recording_policy` (OFF, HOST_ONLY, ANY_PARTICIPANT).
* **Encrypted conversations (§56).** Calls in encrypted conversations use end-to-end encrypted media (SFrame / insertable streams, keyed from the conversation's key epoch), so the SFU forwards only ciphertext. Recording, transcription, AI summaries and the AI agent are **not available** in these calls, and the UI explains why. This follows the E2EE rule that the server and AI never see content.
* **Later.** Dial-in by phone (Twilio, an existing launch integration), breakout rooms, and webinar mode (stage plus view-only audience).

### 44.3 Transcription and live captions

* **How it works.** The SFU gives one audio track per participant to a transcription worker. Each track belongs to a known person, so the transcript names the speaker exactly and no diarization guesswork is needed. Speech-to-text uses the organization's own AI connection (01 §159 `resolveConnection(org, 'AI')`).
* **Model (decided 2026-12-29).** The default is OpenAI **`gpt-4o-mini-transcribe`**, about $0.003 per audio minute (about $0.18 per call hour). `MessagingSettings.call_transcription_model` can switch to `gpt-4o-transcribe` (about $0.006 per minute) for better accuracy. Silence is not sent (voice activity detection), so the cost follows the talking time, not participants × duration. The model id lives in one constant, because OpenAI has announced newer transcription models.
* **Possible later provider.** If live captions feel too slow with OpenAI, add **Deepgram** (Nova-3 streaming, about $0.005–0.008 per minute) as a new `TRANSCRIPTION` integration provider. That needs a new provider in the registry, and the user must approve adding it first (01 §156 launch set).
* **Prices** were checked on 2026-12-29 from third-party listings. Confirm them on the providers' pricing pages before quoting them to customers. Without a connection, the button says "Connect an AI provider in Admin > Integrations". Usage and cost go to `IntegrationUsageDaily`, and the connection's monthly limit is enforced.
* **Live captions.** Every participant can turn captions on for themselves. Captions show the speaker's name. Later: translated captions into the viewer's language.
* **Saved transcript.** Final segments are stored as `ChannelCallTranscriptSegment` rows (speaker, start and end time, text, language, confidence). After the call, the transcript opens from the call history card. It is searchable inside messaging search (§30) with the same access rules as the conversation. Clicking a line jumps the recording (if any) to that moment.
* **Consent and policy.** `MessagingSettings.call_transcription_policy` is OFF, ON_REQUEST (a host turns it on per call) or ALWAYS (on for every call, still announced). When transcription starts, every participant sees a "Transcribing" badge and hears a short chime. External participants see a notice in the lobby before they join. Any participant can leave. Participants whose organization policy forbids it are not transcribed: their segments are replaced by "[not transcribed]".
* **Retention.** Transcripts follow the conversation's retention rules (§54). A transcript can be deleted with `messaging.call_transcripts.delete*`, which also deletes its AI summary and its open suggestions.
* **Who can read.** Anyone who can read the conversation can read the transcript (`messaging.call_transcripts.read`). For external participants, it shows only if the channel shares call transcripts with externals (default off).

### 44.4 AI summaries and suggested follow-ups

When a transcribed call ends, the AI writes a summary. It extracts structured **suggestions** that members accept with one click. Nothing is created without a human, unless the organization turns on auto-create for low-risk kinds.

* **Summary.** Posted as a reply in the call's thread (or as a channel message, depending on `call_ai_summary_target`), as soon as the transcript is final, usually under one minute. It has a TL;DR, key points, **decisions**, **action items**, **open questions** and **next meeting**. Each item links to the transcript lines it came from. Members can regenerate it, or edit it before it is posted (`call_ai_summary_review = true`).
* **Context.** The summary and suggestions know where the call happened: a project channel (§26) gives the project, a customer channel gives the customer and its project, and a record conversation (§25) gives that record. Names spoken in the call are matched to members of the call and of the project.
* **Suggestion kinds** (`ChannelCallAiSuggestion.kind`). Each kind is created by its owning module's service, so validation, numbering, permissions, audit and webhooks are the same as for a manual create:

| Kind | Creates | Owning module |
| -- | -- | -- |
| TASK | A task with title, description, assignee, due date and project | 06 |
| REMINDER | A personal reminder for a member ("Remind Anna Friday to send the invoice") | 12 §21 / 14 |
| FOLLOW_UP_MEETING | A calendar event with the same attendees and a proposed time from their availability | 19 |
| TICKET | A support ticket for a customer problem raised on the call | 13 |
| CRM_ACTIVITY | A call note or logged activity on the customer or deal, plus the next step | 02 |
| DECISION / RISK / CHANGE_REQUEST | A project decision log entry, a risk, or a change request | 05 |
| TIME_ENTRY | A time entry for each internal participant, with the call's duration on the project | 18 |
| DOC_PAGE | Meeting notes as a Business Docs page in the project space | 15 |

* **Review.** Suggestions appear on the summary as cards with the proposed fields. Each card offers **Accept**, **Edit & accept** or **Dismiss**, and there is **Accept all** for a whole kind. The person who accepts must hold the target permission (for example `tasks.tasks.create`). The record is created **as that member** (actor = member, `source = call_ai_suggestion`), never as the AI. Each card shows the confidence and the source lines.
* **Live suggestions.** During the call, an optional "Notes" side panel shows action items as they are detected, so the host can confirm them before the call ends.
* **Ask about the call.** The in-app assistant can answer questions about a call's transcript, for example "what did we agree about the deadline?". MCP clients can do the same through the tools below, with the same access rules.
* **Auto-create.** `MessagingSettings.call_ai_auto_create_kinds` lists kinds created without review. Only REMINDER (for oneself) and DOC_PAGE are allowed there. Tasks, tickets, CRM entries and time entries always need a human.
* **Accuracy loop.** Accepted, edited and dismissed counts per kind are kept (`was_edited`, `status`) and shown in messaging analytics (§66), so prompts and thresholds can be tuned.

### 44.5 AI agent as a call participant

A member can **invite the AI agent into a call**. It joins as a visible participant ("Assistant", with its own tile and state: listening, thinking, speaking, running a tool). It can answer questions and act through the MCP tools in real time.

* **Model (decided 2026-12-31): OpenAI Realtime, speech to speech.** The agent uses one OpenAI Realtime model that hears audio and answers with audio directly. There is no separate speech-to-text, LLM and text-to-speech chain, and no fallback to one. The default is **`gpt-realtime-mini`**. `MessagingSettings.call_agent_model` can switch to **`gpt-realtime`** for better reasoning and tool use at about three times the price. The model id lives in one constant, because OpenAI ships newer realtime models. The voice is `MessagingSettings.call_agent_voice` (an OpenAI voice name, default `marin`).
* **Connection.** The agent uses the organization's OpenAI connection: `resolveConnection(org, 'AI', { provider: 'OPENAI' })` (01 §159). It does not use whichever AI provider is the default. An organization whose AI connections do not include OpenAI cannot invite the agent. The button is disabled with "The call assistant needs an OpenAI connection in Admin > Integrations". There is no platform key fallback (01 §160).
* **How it runs.** A server-side agent worker (LiveKit Agents for Node.js, `@livekit/agents` with the OpenAI realtime plugin) joins the SFU room as a participant with role AGENT. It holds one OpenAI Realtime session per call over a server-side WebSocket. It publishes one audio track and posts cards in the in-call chat. Target latency from the end of the question to the first audio is under 1 s.
  * **Audio in.** The worker does **not** stream the whole room to the model. In on request mode it forwards only the audio track of the member who addressed the agent, from the wake phrase until that member's turn ends. Turn detection uses OpenAI `semantic_vad`. This keeps cost tied to questions rather than call length, and it means the model always knows who is speaking.
  * **Context.** Before each forwarded turn, the worker adds a text item naming the speaker ("Maria Papadopoulou, member"), plus the recent live transcript from §44.3 as text. The model then follows the conversation without hearing all of it. Session instructions hold the call's context (channel, project or customer, participants and the speaking rules below).
  * **Interruptions.** When a participant starts talking while the agent is speaking, the worker stops the agent's audio and truncates the model's response at the point actually played, so the model's memory matches what people heard.
  * **Agent speech in the transcript.** The model's output audio transcript is stored as `ChannelCallTranscriptSegment` rows of the agent participant, so the agent's answers appear in the transcript, summary and search.
  * **Session limits.** When the provider's maximum session length is near, the worker opens a new Realtime session seeded with a short summary of the old one. Participants notice nothing.
* **Tools.** The model calls tools through Realtime function calling. The tool list is the speaker's own MCP tool list (only tools that member may use), and it is replaced with `session.update` when a different member addresses the agent. The worker runs every function call through the MCP core as that member (see "Whose permissions" below) and returns the result to the model.
* **When it acts.** In the default **on request** mode, it reacts when someone says its wake phrase ("Assistant, …"), @mentions it in the in-call chat, or holds the "Ask assistant" button. Wake phrases are detected in the live transcript (§44.3), and audio is forwarded to the model only after that. In **proactive** mode (off by default, set per call by the host), the worker sends the live transcript to the model as text, and the model may speak up, for example: "That conflicts with the deadline on milestone 3." Proactive mode sends text, not the room's audio, so it costs text tokens only until the agent speaks. It never acts on side conversation it was not asked about.
* **Cost.** Realtime models are billed per audio and text token, input and output, with cached input much cheaper. List prices: `gpt-realtime-mini` about $10 per 1M audio input tokens and $20 per 1M audio output tokens. `gpt-realtime` about $32 and $64. Confirm on OpenAI's pricing page before quoting to customers, because prices change. The worker reads the token usage of every response and records it on `ChannelCallAgentSession` (`cost_micros`, token counts) and in `IntegrationUsageDaily`. The connection's monthly limit is checked before the agent joins and during the call. At the limit, the agent says so and leaves.
* **Whose permissions.** Every request runs **as the member who spoke it**: the speaker is known from the audio track. The request goes through the same MCP core as every other agent: central authorization (01 §136), scope, and the member's tool permission modes Always allow / Ask / Never (`McpToolPermissionsService`), with the strictest of member and organization policy winning. External participants and guests **cannot** give the agent commands. It answers them only from public knowledge-base content (13 §6, §15).
* **Confirmation.** A tool in "Ask" mode, and every sensitive tool, shows a confirmation card **on the speaker's own screen**. A spoken "yes" is never enough for a write. The agent says "I've sent you a confirmation" and continues.
* **What it may say out loud.** The agent speaks only data that **every human in the call may read**: it uses the intersection of the participants' access. Anything more restricted (for example a project's margin while a customer is present) goes privately to the requester's screen. The agent says "I've sent that to you privately." Spoken audio cannot be filtered after the model produces it, so this is enforced **before** the model sees the data. The worker gives the model only the part of a tool result that every human in the call may read. The full result goes to the requester's private card, and the model is told that more was sent privately.
* **Examples.** "Create a task for Maria to fix the login bug by Friday" creates a 06 task after confirmation. "How many hours are left on this project?" reads 18 and 05. "Find a slot next week with everyone here" uses 19 availability and proposes an event. "Open ticket 1432" posts a record card (§24) to the call chat. "Summarize the last 10 minutes for Nikos, he just joined" summarizes from the live transcript.
* **Control.** Any participant can mute the agent. A host can remove it. It leaves when the call ends or after `call_agent_max_minutes`. Every tool call is an `ApiCall` with channel `CALL_AGENT`, the actor membership and the call id. Its minutes and cost are recorded on `ChannelCallAgentSession` and in `IntegrationUsageDaily`.
* **Never in encrypted calls** (§56). The agent also needs transcription to be allowed by the call's policy, because it relies on the live transcript and sends call audio to OpenAI under the organization's own key.

### 44.6 Settings, permissions, API, MCP, audit

* **MessagingSettings** (new): `call_max_participants`, `call_recording_policy`, `call_transcription_policy` (enum `CallTranscriptionPolicy`: OFF, ON_REQUEST, ALWAYS), `call_transcription_language` (auto or a locale), `call_transcription_model` (default `gpt-4o-mini-transcribe`), `call_ai_summary_enabled`, `call_ai_summary_target`, `call_ai_summary_review`, `call_ai_auto_create_kinds`, `call_agent_enabled`, `call_agent_model` (default `gpt-realtime-mini`), `call_agent_voice` (default `marin`), `call_agent_max_minutes`, `call_agent_proactive_allowed`.
* **Permission keys** (new): `messaging.calls.host` (host controls on calls the member did not start), `messaging.calls.record*`, `messaging.calls.transcribe` (turn transcription on), `messaging.call_transcripts.read`, `messaging.call_transcripts.delete*`, `messaging.call_ai.use` (generate and regenerate summaries, see suggestions), `messaging.call_agents.invite`. Role templates: Member gets read, transcribe, `call_ai.use` and `call_agents.invite`. Managers also get host and record. Admin gets everything.
* **Proposed schema.**
  * `ChannelCall` gains `sfu_room`, `is_locked`, `lobby_enabled`, `is_encrypted`, `transcription_status` (enum: OFF, ACTIVE, PROCESSING, READY, FAILED), `transcript_language`, `summary` Json, `summary_message_id`.
  * `ChannelCallParticipant` gains `role` (enum `CallParticipantRole`: HOST, COHOST, PARTICIPANT, AGENT), `transcription_opt_out`, `hand_raised_at`.
  * New `ChannelCallTranscriptSegment`: `call_id`, `participant_id`, `start_ms`, `end_ms`, `text`, `language`, `confidence`, `search_vector`.
  * New `ChannelCallAiSuggestion`: `call_id`, `kind` (enum `CallAiSuggestionKind`), `payload` Json, `source_segment_ids`, `confidence`, `status` (PROPOSED, ACCEPTED, DISMISSED, AUTO_CREATED), `was_edited`, `reviewed_by_membership_id`, `created_record_type`, `created_record_id`.
  * New `ChannelCallAgentSession`: `call_id`, `invited_by_membership_id`, `mode` (ON_REQUEST, PROACTIVE), `model`, `voice`, `started_at`, `ended_at`, `tool_call_count`, `audio_input_tokens`, `audio_output_tokens`, `text_input_tokens`, `text_output_tokens`, `cached_input_tokens`, `cost_micros`.
* **REST:** `POST /messaging/calls/:id/token` (SFU token), `/messaging/calls/:id/{lock,lobby/admit,participants/:pid/mute,participants/:pid/remove,recording,transcription}`, `GET /messaging/calls/:id/transcript`, `GET /messaging/calls/:id/summary`, `POST /messaging/calls/:id/summary/regenerate`, `GET|POST /messaging/calls/:id/suggestions[/:sid/{accept,dismiss}]`, `POST|DELETE /messaging/calls/:id/agent`.
* **MCP:** `messaging_calls_list`, `messaging_calls_get`, `messaging_call_transcripts_get`, `messaging_call_transcripts_search`, `messaging_call_summaries_get`, `messaging_call_suggestions_list`, and `messaging_call_suggestions_accept` (Ask by default). Starting calls, recording and inviting the agent stay human-only (UI and REST).
* **Webhooks and automation (20):** `messaging.call.started`, `messaging.call.ended`, `messaging.call.transcript_ready`, `messaging.call.summary_ready`, `messaging.call.suggestion_created`. Example rule: "When a call in a customer channel ends, log a CRM activity with the summary."
* **Audit:** `messaging.call.recording_started|stopped`, `messaging.call.transcription_started|stopped`, `messaging.call.transcript_deleted`, `messaging.call.participant_removed`, `messaging.call.agent_invited|removed`, `messaging.call.suggestion_accepted|dismissed`.
* **UI** (light and dark themes): call window with gallery and speaker views, participant panel with host menu, captions toggle, a transcript tab and a "Notes" tab with live suggestions, and the agent tile. The call history card has tabs for summary, transcript, suggestions and recording.
* **Rollout:** (1) replace the mesh with LiveKit (removal list in §44.1) and add larger calls with host controls and lobby; (2) transcription and captions; (3) summaries and suggestions; (4) the AI agent. Each step works without the next.

---

## 45. Audio / Voice Messages & Push-to-Talk

<!-- schema-section:start -->
> **Schema:** `MessageAttachment` ([message_attachments](../../api/prisma/schema.prisma#L14589)): `duration_seconds` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `voice_messages_enabled` · enum `MessageAttachmentKind` ([L13883](../../api/prisma/schema.prisma#L13883)) · enum `MessageKind` ([L13846](../../api/prisma/schema.prisma#L13846))
<!-- schema-section:end -->

### 45.1 Voice messages (implemented)

Short recorded audio messages: record, preview, send, play, pause and resume, duration, and download where permitted. They follow the same retention and permission rules as other attachments.

### 45.2 Push-to-talk (planned, spec only)

A **walkie-talkie** for conversations: **hold a button, talk, release.** Everyone listening to that conversation hears it **live**, with no call to start and no ringing. It is made for quick coordination: on-call incidents, deploys, field and on-site teams, or a support floor.

* **Live, half-duplex.** One person talks at a time. Pressing the button asks the server for the **floor** (a short-lived per-conversation lock in Redis, granted over the realtime layer). When the floor is granted, a short chirp plays and the microphone streams. When the floor is busy, the user hears a busy tone and sees "Anna is talking". The floor is released on button release, or automatically after `ptt_max_transmission_seconds` (default 60). Admins can allow **priority override** in announcement-style channels (§29).
* **Media path.** Push-to-talk reuses the SFU from §44.2: each push-to-talk conversation has a lightweight audio-only room. A sender publishes audio only while holding the button, and listeners stay subscribed. Target mouth-to-ear latency is under 300 ms. There is no fallback path. Without LiveKit, push-to-talk is unavailable, like calls.
* **Who hears it.** Each member chooses a listen mode per conversation (`ChannelMember.ptt_listen_mode`):
  * **Off.** Nothing plays live. Transmissions still appear as messages.
  * **When open** (default). Live audio plays while the conversation is open and the app is in the foreground.
  * **Always.** Live audio plays in the background too, in the desktop app (§72), mobile, or a pinned browser tab. Do Not Disturb and quiet hours (14 §6) mute it.
* **Radio panel.** A compact panel that monitors several conversations at once, like scanning channels. It shows the speaker's name and the conversation, has a volume per conversation, and sets one **transmit** conversation. Users can switch the transmit target with a key.
* **Controls.**
  * A large hold-to-talk button in the composer and in the radio panel (mouse or touch hold).
  * **Tap-to-lock** for hands-free talking, still capped by the maximum duration.
  * A keyboard shortcut (§73), configurable, default hold `Ctrl+Space`. In the browser it works while the tab has focus; in the desktop app it works globally.
  * A headset or Bluetooth media button on desktop and mobile apps.
  * Optional start and end chirps ("roger beep"), auto-gain and noise suppression.
* **Every transmission is also a message.** When `Channel.ptt_save_transmissions` is on (default), each transmission is saved as a voice message (§45.1) of kind `VOICE` with `MessageAttachment.is_ptt = true`. Members who were offline can play the log later, with "play all unheard" in order. Reactions, threads and reminders work as on any message. When it is off, transmissions are live only, and only a system line "Anna talked (12 s)" remains, for audit.
* **Transcripts.** When call transcription is allowed (§44.3 policy), each saved transmission is transcribed and the text shows under the audio, so people in a meeting can read instead of listen. Transcripts are searchable like messages.
* **Where it is allowed.** The org setting `MessagingSettings.push_to_talk_enabled` must be on, the conversation setting `Channel.push_to_talk_enabled` must be on (off by default except for DMs), and the member needs `messaging.push_to_talk.use` to transmit. Listening only needs read access to the conversation. The conversation's posting policy applies (§7, `ChannelPostingPolicy`): in an announcement channel only allowed posters can transmit. External participants (§27) can listen and transmit only if the channel allows them to post.
* **Encrypted conversations (§56).** Live audio is end-to-end encrypted with the conversation key (SFrame), and saved transmissions are encrypted attachments. Transcription is not available.
* **AI agent.** Holding the radio button with the target "Assistant" sends the request to the AI agent (§44.5) instead of the conversation. The held audio goes to the same OpenAI Realtime model, with a short-lived session when no call is running. The answer comes back as audio and as a card on the speaker's screen, with the same permission rules.
* **Proposed schema.**
  * `MessagingSettings` gains `push_to_talk_enabled` and `ptt_max_transmission_seconds`.
  * `Channel` gains `push_to_talk_enabled`, `ptt_save_transmissions` and `ptt_priority_override`.
  * `ChannelMember` gains `ptt_listen_mode` (enum `PttListenMode`: OFF, WHEN_OPEN, ALWAYS) and `ptt_volume`.
  * `MessageAttachment` gains `is_ptt`.
  * New `PttTransmission`: `channel_id`, `membership_id`, `started_at`, `duration_ms`, `message_id?`, `interrupted_by_membership_id?`. It holds the history and analytics even when audio is not saved.
* **Permission key** (new): `messaging.push_to_talk.use`. Turning push-to-talk on for a conversation uses the channel's manage rights (`messaging.channels.manage`, or the channel owner). The org setting uses `messaging.settings.manage*`.
* **API and MCP.** Realtime events `ptt.floor.request|granted|denied|released` and `ptt.speaking`. REST `POST /messaging/channels/:id/ptt/floor` (fallback), `PATCH /messaging/channels/:id/members/me/ptt` (listen mode), `PATCH /messaging/channels/:id/ptt-settings`. MCP agents cannot transmit audio. They read saved transmissions and their transcripts through the existing message tools, and `messaging_messages_list` gains `kind=VOICE&ptt=true`.
* **Analytics (§66):** transmissions per conversation and per member, total talk time, and floor-denied count (a sign that a channel is too busy).
* **Audit:** `messaging.ptt.enabled|disabled` (org and conversation), `messaging.ptt.priority_override_used`.

---

## 46. Drafts

<!-- schema-section:start -->
> **Schema:** `MessageDraft` ([message_drafts](../../api/prisma/schema.prisma#L14808))
<!-- schema-section:end -->

Users should be able to save unsent messages.

### Draft properties

* Conversation
* User
* Content
* Attachments
* Created time
* Updated time

Drafts are private to the author and should persist across sessions.

---

## 47. Message Pinning

<!-- schema-section:start -->
> **Schema:** `ChannelPin` ([channel_pins](../../api/prisma/schema.prisma#L14745)) · `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `pinned_at`
<!-- schema-section:end -->

Authorized users should be able to pin important messages.

### Functionality

* Pin
* Unpin
* View pinned messages
* Pin notification
* Permission control

Pinned content may include:

* Announcements
* Project decisions
* Important links
* Procedures
* Meeting outcomes

---

## 48. Channel Topic & Description

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `topic`
<!-- schema-section:end -->

Channels should provide lightweight contextual information.

### Topic

Short current focus or status.

### Description

Longer explanation of channel purpose.

---

## 49. Channel Moderation

<!-- schema-section:start -->
> **Schema:** `ChannelAccessRequest` ([channel_access_requests](../../api/prisma/schema.prisma#L15343)) · `ChannelMemberRestriction` ([channel_member_restrictions](../../api/prisma/schema.prisma#L14361)) · `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `delete_reason` · `MessageReport` ([message_reports](../../api/prisma/schema.prisma#L14936)) · enum `ChannelAccessRequestKind` ([L15328](../../api/prisma/schema.prisma#L15328)) · enum `ChannelAccessRequestStatus` ([L15334](../../api/prisma/schema.prisma#L15334)) · enum `ChannelPostingPolicy` ([L13789](../../api/prisma/schema.prisma#L13789)) · enum `ChannelRestrictionKind` ([L13962](../../api/prisma/schema.prisma#L13962)) · enum `MessageReportStatus` ([L13954](../../api/prisma/schema.prisma#L13954))
<!-- schema-section:end -->

Channel owners/admins should have moderation controls.

### Controls

* Restrict posting
* Remove members
* Manage permissions
* Delete messages
* Pin messages
* Archive channel
* Change channel topic
* Change description
* Manage external access

Moderation actions should be auditable.


> **Permission.** Reviewing `MessageReport` rows and managing `ChannelMemberRestriction` organization-wide needs `messaging.moderation.manage`; channel admins moderate their own channel.
---

## 50. Organization Moderation

<!-- schema-section:start -->
> **Schema:** `ChannelMemberRestriction` ([channel_member_restrictions](../../api/prisma/schema.prisma#L14361)) · `MessageReport` ([message_reports](../../api/prisma/schema.prisma#L14936)) · `MessagingIntegration` ([messaging_integrations](../../api/prisma/schema.prisma#L15137)) · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `admin_private_message_access_enabled` · enum `ChannelRestrictionKind` ([L13962](../../api/prisma/schema.prisma#L13962)) · enum `MessagingIntegrationStatus` ([L13986](../../api/prisma/schema.prisma#L13986))
<!-- schema-section:end -->

Administrators should have organization-level controls.

### Administrative capabilities

* Search messages where policy permits
* Manage channels
* Manage users
* Remove users
* Manage retention
* Manage external access
* Manage file policies
* Manage integrations
* Review audit logs
* Configure moderation policies

Administrative access to private messages should be governed by explicit organizational policy and appropriate access controls.

---

## 51. Audit Log

<!-- schema-section:start -->
> **Schema:** other modules: `AuditEvent` ([audit_events](../../api/prisma/schema.prisma#L2915)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

Messaging actions should generate audit events where appropriate.

### Audit events

* Channel created
* Channel archived
* Channel deleted
* Member added
* Member removed
* Message edited
* Message deleted
* Message pinned
* Message unpinned
* External user added
* Permission changed
* Retention policy changed
* Integration connected/disconnected
* Admin action performed

Audit logs should be immutable and accessible only to authorized administrators.

---

## 52. Security

<!-- schema-section:start -->
> **Schema:** other modules: `OutboundWebhook` ([outbound_webhooks](../../api/prisma/schema.prisma#L23121)) ([20](./20-automation-engine.md)) · `Permission` ([permissions](../../api/prisma/schema.prisma#L1819)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

> Authentication, authorization, RBAC, organization isolation and session management are defined by → [01](./01-users-organizations-permissions.md) · Linear LOG-406.

Messaging consumes the central authorization service and adds:

### Requirements

* Authentication
* Authorization
* Role-based access control
* Organization isolation
* Channel-level permissions
* Secure file access
* Encryption in transit
* Encryption at rest where supported
* End-to-end encryption for chosen conversations and DM messages (§56)
* Session management
* Rate limiting
* Abuse prevention
* Secure API authentication
* Webhook signature verification
* Access logging

Users must never be able to retrieve messages or attachments outside their authorization scope.

Encrypted content (§56) cannot be read by the server, admins or agents at all.

---

## 53. Privacy

<!-- schema-section:start -->
> **Schema:** `MessagingMemberSettings` ([messaging_member_settings](../../api/prisma/schema.prisma#L14908)): `share_read_receipts` · `MessagingPresence` ([messaging_presence](../../api/prisma/schema.prisma#L14878)): `presence_hidden` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `presence_visibility`, `read_receipts_direct` — other modules: `OutboundWebhook` ([outbound_webhooks](../../api/prisma/schema.prisma#L23121)): `include_direct_messages` ([20](./20-automation-engine.md))
<!-- schema-section:end -->

Privacy controls should include:

* Private channels
* Private DMs
* External participant restrictions
* Message retention settings
* Data export controls
* Administrative access controls
* User visibility controls
* Presence privacy
* Read receipt controls

The organization should clearly define how long messages and attachments are retained.

---

## 54. Retention Policies

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `retention_policy_id` · `MessagingLegalHold` ([messaging_legal_holds](../../api/prisma/schema.prisma#L15369)) · `MessagingRetentionPolicy` ([messaging_retention_policies](../../api/prisma/schema.prisma#L14090)): `applies_to_attachments` · enum `MessagingRetentionAction` ([L13931](../../api/prisma/schema.prisma#L13931)) · enum `MessagingRetentionScope` ([L13922](../../api/prisma/schema.prisma#L13922))
<!-- schema-section:end -->

Organizations should be able to configure message retention.

### Retention scopes

* Organization-wide
* Team or Branch
* Channel
* Conversation type

### Possible retention behavior

* Unlimited
* Fixed period
* Archive after period
* Delete after period

Retention policies should apply consistently to:

* Messages
* Threads
* Attachments
* Reactions
* Metadata where legally and technically appropriate


> **Legal hold.** A `MessagingLegalHold` (`name`, `reason`, `channel_ids`, `membership_ids`, optional date range, `released_at`) suspends retention and deletion for the held content while `released_at` is null; managed with `messaging.retention.manage`.
---

## 55. Data Export

<!-- schema-section:start -->
> **Schema:** `MessagingExportJob` ([messaging_export_jobs](../../api/prisma/schema.prisma#L15104)): `filters` · enum `MessagingExportFormat` ([L13947](../../api/prisma/schema.prisma#L13947)) · enum `MessagingExportStatus` ([L13938](../../api/prisma/schema.prisma#L13938))
<!-- schema-section:end -->

Authorized administrators should be able to export messaging data.

### Export options

* Organization
* Team or Branch
* Channel
* Date range
* Conversation type
* User

Export should preserve:

* Message content
* Sender
* Timestamp
* Threads
* Attachments metadata
* Reactions
* Channel information

Export permissions should be tightly controlled.

Encrypted content (§56) is exported as ciphertext with its metadata. The export cannot contain readable text for encrypted messages.

---

## 56. End-to-End Encryption

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `current_key_epoch`, `is_encrypted`, `share_history_with_new_members` · `ChannelKeyEnvelope` ([channel_key_envelopes](../../api/prisma/schema.prisma#L15076)) · `ChannelKeyEpoch` ([channel_key_epochs](../../api/prisma/schema.prisma#L15057)) · `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `cipher_algorithm`, `ciphertext`, `is_encrypted`, `sender_key_id` · `MessageAttachment` ([message_attachments](../../api/prisma/schema.prisma#L14589)): `is_encrypted` · `MessageDraft` ([message_drafts](../../api/prisma/schema.prisma#L14808)): `is_encrypted` · `MessageReport` ([message_reports](../../api/prisma/schema.prisma#L14936)): `disclosed_plaintext`, `disclosed_verified` · `MessageVersion` ([message_versions](../../api/prisma/schema.prisma#L14515)): `ciphertext` · `MessagingKeyVerification` ([messaging_key_verifications](../../api/prisma/schema.prisma#L15031)) · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `encryption_enabled` · `MessagingUserKey` ([messaging_user_keys](../../api/prisma/schema.prisma#L14989)) · enum `ChannelKeyEpochReason` ([L14979](../../api/prisma/schema.prisma#L14979)) · enum `MessagingKeyStatus` ([L14973](../../api/prisma/schema.prisma#L14973))
<!-- schema-section:end -->

Members can hold conversations that **only the members can read**. Messages are encrypted and decrypted in the members' browsers. The server stores only ciphertext and never has the keys. That rules out reading by our staff, a database or backup leak, organization admins, the AI assistant, MCP tools, API keys, service accounts, integrations and webhooks.

### Decisions

* **True end-to-end encryption.** No server-side decryption, no organization recovery key, no admin escrow.
* **Two modes.** Whole conversations (channels and DMs), or single messages in DMs.
* **Lost keys mean lost history.** If a user loses both their passphrase and their recovery key, they lose their encrypted history. Other members can restore it (see "Key reset and history restore"). No one else can.
* **Guests are API-ready, not UI-ready.** Keys belong to the `User`, not the `Membership`, so Customer Portal users and guests (§27, §82) can hold keys later. In this version, guests and external members cannot take part in encrypted conversations.
* **Accepted loss of features.** Server search, AI, MCP content, integrations, export content, link previews and notification text are unavailable for encrypted content (see the table below).

### Threat model

| Protected against | Not protected against |
| -- | -- |
| Database, backup or storage leak | A member who shares what they can read (screenshots, copy-paste, export from their browser) |
| Our staff and infrastructure access | A compromised server shipping malicious JavaScript to the browser. This limit applies to every web E2EE app |
| Organization admins, including admin private-message access (§50) | A member's compromised device while it is unlocked |
| AI assistant, MCP tools, API keys, service accounts, integrations, webhooks, automation | Metadata analysis (see "What stays visible") |
| A removed member reading messages sent after their removal | A removed member reading messages they could already read before removal |
| The server substituting a member's public key. Partial: safety codes reveal this when members verify them | |

### What is encrypted and what stays visible

| Encrypted (inside the ciphertext) | Visible to the server (metadata) |
| -- | -- |
| Message body, rich body (`body_rich`) | Conversation, author, timestamps, thread structure, edit and delete state |
| Attachment content, file name, MIME type, original size, thumbnails, waveforms | Ciphertext size of attachments |
| Voice messages | Reactions, read receipts, pins, saved messages, reminders, acknowledgements |
| Record shares (only the record reference). The client loads the record through the normal API with the reader's own permissions | Mentions (user, team, @channel), so that notifications work |
| Links | Membership, roles, channel name, topic and description (not encrypted) |
| Edits (each version) and drafts | Whether a message is encrypted |

### Where encryption is available

| Channel kind | Whole conversation | Single message |
| -- | -- | -- |
| `PRIVATE`, `PROJECT` | Yes: at creation, or later in channel settings | No (the whole channel is encrypted or not) |
| `DIRECT`, `GROUP_DIRECT` | Yes: at creation, or later in conversation settings | Yes: a lock toggle in the composer, always available when the conversation is not fully encrypted |
| `PUBLIC`, `ANNOUNCEMENT`, `CUSTOMER`, `RECORD` | No | No |

* The organization can narrow this list (see "Organization policy").
* **Turning encryption on and off.**
  * Messages sent before it was turned on stay as they were (plain text).
  * A system message (§91, `system_event = encryption_enabled`) marks the point in the timeline.
  * Every later message is encrypted.
  * **Turning it off** (`DELETE /messaging/channels/:id/encryption`, `messaging.encryption.use`, same people as turning it on, people only, not limited by the organization policy):
    * Sets `is_encrypted = false` and clears `encryption_enabled_at` / `encryption_enabled_by_user_id`. Posts a system message (`system_event = encryption_disabled`). Audit and event `messaging.channel.encryption_disabled`.
    * New messages are plain. Earlier encrypted messages stay encrypted: the epochs and envelopes are kept, so members who hold keys can still read them.
    * Turning it on again continues with the existing conversation key (rotated first when someone left in the meantime).
    * In channels, encrypted drafts are deleted and scheduled encrypted messages fail at delivery (`encryption_turned_off`). DMs can still encrypt single messages, so nothing changes for them.
* **Who can turn it on:**
  * Channels: channel `OWNER` or `ADMIN`.
  * DMs and group DMs: any participant.
  * The person also needs `messaging.encryption.use`, and the organization policy must allow it.
* **Blocked cases:**
  * Encryption cannot be turned on while the conversation has `GUEST` or `EXTERNAL` members, or members whose role or account cannot hold keys.
  * Guests or external users cannot be added to an encrypted conversation (`ENCRYPTION_GUESTS_NOT_SUPPORTED`).
* **Before turning it on,** a confirm dialog lists what stops working in the conversation.

### User keys

Each user has one key set per organization. This keeps tenants isolated (§108) and lets an admin revoke it within that organization.

* **Identity keys.** The browser creates two key pairs with the Web Crypto API, with no extra crypto library:
  * X25519, for key agreement
  * Ed25519, for signing
* **Fingerprint.** The server stores the public keys and a fingerprint.
* **Master key.** A random 256-bit master key encrypts the private keys (AES-256-GCM). The master key is then wrapped twice:
  * By the **encryption passphrase**: PBKDF2-SHA-256, salt and iterations stored with the key set, so the parameters can be raised later.
  * By the **recovery key** (HKDF): 32 random bytes generated by the browser, shown once as 13 groups of 4 base32 characters (`XXXX-XXXX-…`), with copy and download. Input ignores case, spaces and dashes. The user must confirm they saved it.
  * The server stores only the two wrapped copies and cannot open either.
* **Setup.** A dialog opens the first time the user needs keys (an encrypted conversation, the DM lock toggle, or *Messages → Encryption*). Steps: choose a passphrase (at least 10 characters), save the recovery key, done.
* **New device or browser.** The user unlocks with the passphrase, or with the recovery key and then sets a new passphrase (`POST encryption/keys/me/recovery-used` records the audit event).
  * The private keys are then kept in IndexedDB as non-extractable `CryptoKey` objects.
  * Signing out deletes them from the device.
* **Change passphrase.** The master key is re-wrapped. Nothing else is re-encrypted.
* **New recovery key.** Requires the unlocked key. A new recovery key is generated and the old one stops working.
* **Safety code.** Each user's fingerprint (SHA-256 of both public keys) is shown as six groups of five digits, computed in the browser.
  * The members dialog of an encrypted conversation shows each member's code next to their name; *Messages → Encryption* shows the user's own. Members compare codes out of band.
  * **Verified mark.** *Verify* shows both full codes; *Codes match — mark as verified* stores a `MessagingKeyVerification`, private to the verifier. It is signed by the verifier's Ed25519 key over `lq-e2ee-verify|v1|org|subject_user|subject_key|fingerprint`. The browser keeps only marks whose signature checks out with its own key, and compares the fingerprint with the one it computes from the person's current public keys, so the server can neither forge nor move a mark.
  * **Key changed.** When the person's key no longer matches the mark, they show *Key changed* and the conversation shows a warning banner with *Compare codes*. A reset or an admin revoke also posts a system line (`system_event = encryption_key_changed`) in each of the person's encrypted conversations, visible to everyone.
  * A user's own reset deletes their marks (they were signed by the old key).

### Key reset and history restore

* **Reset.** A user who lost both their passphrase and their recovery key resets their keys.
  * The old key set is marked `REVOKED` and a new key set is created.
  * The user can read again from the next key epoch of each conversation.
* **History restore.** The browser of any other member who holds the older epoch keys re-wraps them for the new key, automatically in the background. This restores the user's history without any server or admin access.
* **When history is lost.** History of an epoch is lost only when no other current member still holds that epoch.
* **Admin revoke.** An admin with `messaging.encryption.manage` can revoke a member's key set, for example for a lost device or offboarding. The effect is the same as a reset: the member must set up keys again, and every conversation they are in rotates its key.

### Conversation keys and epochs

* **Channel key.** Each encrypted conversation has a symmetric channel key (AES-256-GCM) in numbered **epochs**.
  * The first encrypted message in a DM creates epoch 1.
  * Turning on encryption also creates epoch 1.
* **Envelopes.** Each epoch key is wrapped once per member key set. A wrap is a sealed box:
  * an ephemeral X25519 key plus the recipient's public key, through HKDF, to AES-GCM
  * signed by the wrapping member's Ed25519 key
* **New members (pending keys).** The server cannot share keys. After a member is added:
  * The member is in a **pending key** state: active member, no envelope for the current epoch.
  * The browser of the next online member with the key wraps the epochs for them automatically. With `share_history_with_new_members` on (the default), that is every epoch; otherwise only the current one.
  * Until then, the new member sees "Waiting for a member to share access".
  * Realtime event: `encryption.updated` on the conversation; open browsers share pending keys when they receive it.
* **Removed members (rotation).** When a member leaves or is removed, their guest access expires, their account is deactivated, or their key is revoked:
  * Rotation is **computed, not stored**: it is required when the current epoch has an envelope for a `REVOKED` key set or for a user who is no longer an active internal member.
  * The next sender's browser creates epoch + 1 with envelopes for exactly the active members' key sets before it sends (`ChannelKeyEpochReason` `MEMBER_REMOVED` or `KEY_REVOKED`).
  * The server rejects an encrypted post on an old epoch, or while rotation is required (`409`, the browser retries with the new epoch).
* **Who may wrap and rotate.** Only current members with a key. The server checks membership and authorization for every envelope it accepts, and stays the authority on who is a member.

### Encrypted messages

* **Encrypting.** The browser encrypts a payload `{ body, body_rich, links, record_shares, attachments: [{ attachment_id, key, iv, name, mime, size }] }` with the current epoch key.
  * The additional authenticated data (AAD) binds `organization_id`, `channel_id`, `client_message_id`, epoch and sender key. This stops a ciphertext from being moved to another conversation or message.
  * Inside the payload, the sender signs the plaintext with Ed25519. This lets moderators verify reports (see below).
* **Storage.**
  * The server stores the ciphertext, IV, epoch, algorithm and sender key.
  * `body` is the empty string; `body_rich`, `body_plain` and `search_vector` stay null.
  * `has_links` and `has_record_shares` stay false.
  * Mentions are sent beside the ciphertext (`mentioned_membership_ids`, `mentions_channel`) so that notifications work.
* **Edits.** The browser encrypts the new text. `MessageVersion` keeps the previous ciphertext.
* **Deletes.** Delete wipes the ciphertext (§13).
* **Drafts** (§46) of encrypted messages are encrypted the same way before they are saved.
* **Scheduled messages** (§11): encrypted when written, with the epoch current at that time. At delivery the server checks that this epoch is still current and that no rotation is needed (someone left or a key was revoked). If either check fails, the message is not sent: it is marked `FAILED` (`key_rotated`), because the people who now hold the key are different. The author sends it again.
* **Self-destruct timers** (§11) work for encrypted messages too. At the set time the ciphertext is wiped like the text of a plain message.
* **Threads.** Replies in an encrypted conversation are encrypted. In a DM, replying to an encrypted message turns the lock toggle on by default.
* **Quote and forward rules:**
  * An encrypted message cannot be quoted inside a plain message (`encrypted_quote`).
  * Encrypted messages cannot be forwarded (`encrypted_forward`), and nothing can be forwarded into an encrypted conversation (`encrypted_conversation`): the server would have to hold the text. The **Forward** action is hidden for encrypted messages, and the forward dialog does not list encrypted conversations.
  * Moving content out into a plain business record needs an explicit confirm: "This stores the text unencrypted in *Task*". This covers creating a task, ticket or decision from a message (§63, §64).
* **Attachments and voice messages** (§22, §45):
  * The browser encrypts each file with its own random key and uploads it as `encrypted.bin` (`application/octet-stream`). The file key, IV, real name, MIME type and kind travel inside the message payload.
  * The attachment row shows only `Encrypted file`, kind `OTHER`, no MIME type, `is_encrypted = true`. Images are decrypted and shown in the browser.
  * Server-side virus scanning and transcription are not possible.
  * The file policy (§69, §85) enforces size on the server and file type in the browser.
* **Display.**
  * Encrypted messages show a 🔒 marker.
  * A message the reader cannot open shows why: keys locked (with *Unlock*), keys not set up, no key for that epoch, or an invalid signature.
  * Previews in the sidebar, threads list and search results show "🔒 Encrypted message".
* **Calls** (§44) are not covered by this section.

### What stops working for encrypted content

| Feature | Behaviour for encrypted content |
| -- | -- |
| Search (§30) and global search (§31) | Not indexed. Search inside an open conversation searches the messages the browser has already decrypted |
| AI assistant, MCP tools | Tools return metadata with `is_encrypted: true` and only the ciphertext. A plain post or draft into a fully encrypted conversation is rejected (`encrypted_conversation`). Agents never hold keys |
| API keys, service accounts | Same as MCP. They cannot hold keys or post encrypted messages |
| Integrations, bots, inbound webhooks (§37, §38) | Cannot post into fully encrypted conversations |
| Outbound webhooks, automation (§40, 20) | `message.created` and similar events carry metadata and `encrypted: true`, with no body. Keyword triggers do not match |
| Notifications (§16, §87): in-app, email, push, digests (§90) | "🔒 *Name* sent an encrypted message" or "… mentioned you in an encrypted message". No text |
| Keyword notifications (§32) | Not available |
| Link previews (§23) | Not generated |
| Export (§55), legal hold, retention (§54) | Export contains ciphertext and metadata. Retention and legal hold work as usual, because they act on rows |
| Admin private-message access (§50) | Metadata only |
| Moderation reports (§49) | The reporter's browser attaches the decrypted text and the sender's signature, after the reporter confirms. The server checks the signature against the sender's key (`disclosed_verified`); the moderator sees the text with "signature verified" or "not verified" |
| Analytics (§66, §104) | Counts only |

### Organization policy

`MessagingSettings`, managed with `messaging.encryption.manage`:

* `encryption_enabled`, default `false`. When it is off:
  * New encrypted conversations and encrypted DM messages cannot be created.
  * Existing encrypted conversations stay encrypted and readable.
* `encryption_allowed_kinds`, default `PRIVATE`, `PROJECT`, `DIRECT`, `GROUP_DIRECT`. It can only be narrowed from that list.

### Permissions

| Key | Sensitive | Grants | Default roles |
| -- | -- | -- | -- |
| `messaging.encryption.use` | No | Set up keys, create encrypted conversations, turn on encryption, send encrypted messages | Every internal member role. Not guests, external users or service accounts |
| `messaging.encryption.manage` | Yes | Organization encryption policy, revoke a member's key set, view key status (metadata only) | Owner, Admin |

Reading encrypted content needs the usual `messaging.messages.read` and a key. No permission can grant content access without a key.

### REST API

All endpoints are under `messaging/`. The organization comes from the credential. Key material endpoints accept only human users: members now, portal users later, never API keys or service accounts.

| Method and path | Purpose | Permission |
| -- | -- | -- |
| `GET encryption/keys/me` | My key set: public keys, wrapped master keys, KDF parameters | `messaging.encryption.use` |
| `POST encryption/keys/me` | Register a key set (setup or reset; a reset revokes the old one) | `messaging.encryption.use` |
| `PATCH encryption/keys/me` | Re-wrap: change passphrase or new recovery key | `messaging.encryption.use` |
| `POST encryption/keys/me/recovery-used` | Record that the recovery key unlocked this device (audit only) | `messaging.encryption.use` |
| `GET encryption/keys?user_ids=` | Public keys and fingerprints of users I share a conversation with | `messaging.encryption.use` |
| `DELETE encryption/keys/:userId` | Admin revoke | `messaging.encryption.manage` |
| `GET encryption/status` | Organization key status: who has set up, revoked (no key material) | `messaging.encryption.manage` |
| `GET encryption/verifications` | My safety-code verification marks | `messaging.messages.read` |
| `PUT encryption/verifications/:userId` | Mark a person's current key as verified (signed by my key) | `messaging.encryption.use` |
| `DELETE encryption/verifications/:userId` | Remove my mark | `messaging.messages.read` |
| `GET channels/:id/encryption` | Conversation key state: epochs, my envelopes, members' public keys, pending envelopes, `rotation_required` | `messaging.messages.read` |
| `POST channels/:id/encryption` | Turn on encryption (one-way). The first message creates epoch 1 | `messaging.encryption.use` + channel role |
| `POST channels/:id/keys/epochs` | New epoch with envelopes for exactly every active member key set (first key or rotation) | `messaging.encryption.use` |
| `POST channels/:id/keys/envelopes` | Add envelopes for pending members or restored key sets | `messaging.encryption.use` |
| `POST channels/:id/messages`, `PATCH messages/:id`, `PUT channels/:id/draft` | Existing endpoints. Take `encrypted: { ciphertext, iv, epoch, algorithm, sender_key_id }` with an empty `body` | `messaging.messages.post` (+ `messaging.encryption.use`) |

`POST channels` takes `encrypted` (and `share_history_with_new_members`) for private channels; `POST dms` takes `encrypted` and also turns it on for an existing DM.

Realtime events (§41): `encryption.updated` (keys, epochs or policy changed for the conversation), plus the existing `channel.updated` and `member.updated`.

**MCP:**
* There are no key tools.
* Existing tools mark encrypted items with `encrypted: true` and return no content.
* `messaging_channels_get` exposes `is_encrypted`.
* `messaging_settings_manage` covers the organization policy for callers with `messaging.encryption.manage`.

### Audit events (§51)

These events never include content or key material:

* `messaging.encryption.keys_created`
* `messaging.encryption.keys_reset`
* `messaging.encryption.passphrase_changed`
* `messaging.encryption.recovery_key_regenerated`
* `messaging.encryption.recovery_used`
* `messaging.encryption.key_revoked`
* `messaging.encryption.key_verified`
* `messaging.encryption.key_verification_removed`
* `messaging.encryption.policy_changed`
* `messaging.channel.encryption_enabled`
* `messaging.channel.key_rotated`
* `messaging.channel.keys_shared` (with recipient count)

### Data model

* **Enum `MessagingKeyStatus`:** `ACTIVE`, `REVOKED`.
* **Enum `ChannelKeyEpochReason`:** `CREATED`, `MEMBER_REMOVED`, `KEY_REVOKED`.
* **`MessagingUserKey`** (`messaging_user_keys`):
  * `organization_id`, `user_id`
  * `public_agreement_key`, `public_signing_key`, `fingerprint`
  * `encrypted_private_keys`
  * `master_key_by_passphrase`, `passphrase_kdf` (Json)
  * `master_key_by_recovery`, `recovery_kdf` (Json)
  * `status`, `revoked_at`, `revoked_by_user_id`, `revoke_reason`
  * One `ACTIVE` key set per (organization, user).
* **`MessagingKeyVerification`** (`messaging_key_verifications`):
  * `organization_id`, `verifier_user_id`, `verifier_key_id`, `subject_user_id`, `subject_key_id`, `fingerprint`, `signature`
  * Unique (`organization_id`, `verifier_user_id`, `subject_user_id`).
* **`ChannelKeyEpoch`** (`channel_key_epochs`):
  * `organization_id`, `channel_id`, `epoch`, `reason`, `created_by_user_id`
  * Unique (`channel_id`, `epoch`).
* **`ChannelKeyEnvelope`** (`channel_key_envelopes`):
  * `organization_id`, `channel_id`, `epoch_id`
  * `recipient_user_id`, `recipient_key_id`
  * `wrapped_key`, `ephemeral_public_key`
  * `wrapped_by_user_id`, `wrapped_by_key_id`, `signature`
  * Unique (`epoch_id`, `recipient_key_id`).
* **`Channel`:**
  * `is_encrypted`, `encryption_enabled_at`, `encryption_enabled_by_user_id`
  * `current_key_epoch` (0 until the first key)
  * `share_history_with_new_members` (default `true`)
  * No stored rotation flag: rotation is computed from envelopes and memberships.
* **`Message`:**
  * New fields: `is_encrypted`, `ciphertext` (Bytes), `cipher_iv`, `key_epoch`, `cipher_algorithm`, `sender_key_id`.
  * Encrypted rows have `body = ''` and null `body_rich` and `body_plain`.
* **`MessageVersion`, `MessageDraft`:** the same cipher fields.
* **`MessageAttachment`:** `is_encrypted`. The real name, MIME type and size live in the encrypted payload.
* **`MessageReport`:** `disclosed_plaintext`, `disclosed_signature`, `disclosed_verified`.
* **`MessagingSettings`:** `encryption_enabled`, `encryption_allowed_kinds` (`ChannelKind[]`).

### Screens

All screens support light and dark themes.

* **Setup and unlock:** setup, unlock, recovery and reset dialogs. *Messages → Encryption* (`/messages/encryption`): lock this device, my safety code, change passphrase, new recovery key, reset keys.
* **Creating and turning on:**
  * "Encrypted" switch in the create-channel and new-DM dialogs.
  * "Turn on encryption" in channel and conversation settings, with a confirm dialog.
* **In the conversation:**
  * 🔒 lock toggle in the DM composer.
  * Lock badge in the conversation header.
  * Members' key states, safety codes and verified marks in the members dialog; a *key changed* banner in the conversation.
* **Admin:** *Messages → Admin → Encryption* (`/messages/admin/encryption`): policy and key status, with revoke.
* **Guide:** `messages/use-end-to-end-encrypted-messages` and `messages/manage-encryption-for-your-organization`.

---

## 57. Customer Communication Boundaries

<!-- schema-section:start -->
> **Schema:** enum `MessageVisibility` ([L13854](../../api/prisma/schema.prisma#L13854))
<!-- schema-section:end -->

Customer-facing messaging must remain clearly separated from internal company communication.

The platform should support:

* Internal-only channels
* Customer-visible channels
* Customer-specific workspaces
* External users
* Customer permissions
* Customer-specific file access
* Internal-only threads where explicitly supported

The system should make visibility obvious in the interface.

---

## 58. Messaging & CRM Integration

<!-- schema-section:start -->
> **Schema:** `MessageRecordShare` ([message_record_shares](../../api/prisma/schema.prisma#L14646))
<!-- schema-section:end -->

Messaging should integrate with CRM without becoming a CRM replacement.

### CRM links

Messages may reference:

* Lead
* Contact
* Company
* Deal
* Customer

The CRM record may display relevant linked conversations.

CRM users should be able to navigate:

**CRM Record → Related Conversations**

Messaging users should be able to navigate:

**Message → Related CRM Record**

---

## 59. Messaging & Project Management Integration

<!-- schema-section:start -->
> **Schema:** `MessageRecordShare` ([message_record_shares](../../api/prisma/schema.prisma#L14646))
<!-- schema-section:end -->

Projects should be able to surface communication context.

### Integration

* Project → Project Channel
* Task → Task Discussion
* Milestone → Milestone Discussion
* Change Request → Change Request Discussion

The project interface should show recent relevant messages without duplicating the complete messaging experience.

---

## 60. Messaging & Support Integration

<!-- schema-section:start -->
> **Schema:** `MessageRecordShare` ([message_record_shares](../../api/prisma/schema.prisma#L14646)) — other modules: `Ticket` ([tickets](../../api/prisma/schema.prisma#L16108)): `channel_id`, `source_message_id` ([13](./13-customer-support-communication-hub.md))
<!-- schema-section:end -->

Support tickets may have linked conversations.

Example:

Customer creates support ticket → system creates or links support conversation → authorized internal support staff discuss the issue → customer sees only the customer-facing portion.

Internal support notes remain private.

---

## 61. Messaging & Finance Integration

<!-- schema-section:start -->
> **Schema:** `MessagingIntegration` ([messaging_integrations](../../api/prisma/schema.prisma#L15137))
<!-- schema-section:end -->

Financial events may optionally be posted to channels as system messages through a 20 Automation Engine rule ("post message to channel" action).

Examples:

* Invoice paid
* Payment failed
* Subscription canceled
* Refund processed

These should be system-generated events rather than manually written messages.

---

## 62. Messaging & Employee Management

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Employee records should link to messaging identity.

### Employee profile may show

* Messaging status
* Department
* Team
* Recent activity where authorized
* Joined channels
* Direct message action

Messaging permissions should remain independent from HR permissions.

---

## 63. Searchable Decision History

<!-- schema-section:start -->
> **Schema:** other modules: `ProjectDecision` ([project_decisions](../../api/prisma/schema.prisma#L6946)): `source_message_id` ([05](./05-project-management.md))
<!-- schema-section:end -->

The messaging system should preserve business context over time.

Users should be able to locate decisions through:

* Search
* Project channels
* Threads
* Pinned messages
* Record-linked conversations
* Saved messages

Important decisions may optionally be converted into structured records such as:

* Task
* Decision
* Note
* Project update
* Change request

This should be a user-controlled action.

---

## 64. Conversation Actions

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `forwarded_from_message_id` · `MessageReport` ([message_reports](../../api/prisma/schema.prisma#L14936)) · enum `MessageReportStatus` ([L13954](../../api/prisma/schema.prisma#L13954)) — other modules: `Ticket` ([tickets](../../api/prisma/schema.prisma#L16108)): `source_message_id` ([13](./13-customer-support-communication-hub.md))
<!-- schema-section:end -->

Every message should expose contextual actions.

### Standard actions

* Reply
* React
* Edit
* Delete
* Copy
* Link to message
* Save
* Remind me
* Pin
* Share
* Forward where allowed
* Mark unread
* Open related record
* Report

---

## 65. Message Permalinks

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392))
<!-- schema-section:end -->

Every message should have a stable internal URL.

A user can:

* Copy message link
* Share link with authorized users
* Open exact message
* Use message URL in project/task records

Permission checks must occur when the URL is opened.

---

## 66. Reporting & Analytics

<!-- schema-section:start -->
> **Schema:** `MessagingUsageDaily` ([messaging_usage_daily](../../api/prisma/schema.prisma#L15251)): `avg_response_seconds`, `unread_snapshot`
<!-- schema-section:end -->

Provide organization-level messaging analytics without turning the module into employee surveillance.

### Metrics

* Active users
* Active channels
* Messages sent
* Messages by channel
* DMs
* Threads
* Average response time where appropriate
* Unread volume
* Most active channels
* External conversations
* File sharing volume

Metrics should focus on system usage and collaboration patterns rather than simplistic employee productivity scoring.

---

## 67. Admin Dashboard

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Administrators should have a messaging administration area.

### Dashboard sections

* Users
* Channels
* Guests
* External users
* Storage
* Retention
* Integrations
* Permissions
* Audit log
* Usage
* Security
* Moderation

---

## 69. Rate Limits & Abuse Prevention

<!-- schema-section:start -->
> **Schema:** `MessageReport` ([message_reports](../../api/prisma/schema.prisma#L14936)) · `MessagingIntegration` ([messaging_integrations](../../api/prisma/schema.prisma#L15137)): `rate_limit_per_minute` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `file_policy`, `rate_limits`
<!-- schema-section:end -->

The messaging API and UI should include protections against abuse.

### Controls

* Message rate limits
* File upload limits
* API rate limits
* Spam detection
* Repeated message protection
* Suspicious activity monitoring
* Integration rate limits

Administrators should receive alerts for significant abuse events.

---

## 71. Mobile & Responsive Experience

<!-- schema-section:start -->
> **Schema:** `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `voice_messages_enabled`
<!-- schema-section:end -->

Messaging should work effectively on:

* Desktop
* Tablet
* Mobile web
* Native mobile app if implemented

Mobile priorities:

* DMs
* Notifications
* Mentions
* Quick replies
* File/image sharing
* Search
* Channel switching
* Voice messages
* Push notifications

---

## 72. Desktop Experience

<!-- schema-section:start -->
> **Schema:** `ChannelSection` ([channel_sections](../../api/prisma/schema.prisma#L14839)) · `MessagingMemberSettings` ([messaging_member_settings](../../api/prisma/schema.prisma#L14908)): `sidebar_preferences`
<!-- schema-section:end -->

The desktop UI should support a Slack-like three-column workflow.

### Suggested layout

**Left sidebar**

* Organization
* Search
* Home
* DMs
* Channels
* Favorites
* Custom sections

**Center**

* Conversation
* Message history
* Composer

**Right panel**

* Thread
* Conversation details
* Members
* Shared files
* Pinned messages
* Related records

The interface should remain configurable and responsive.

---

## 73. Keyboard Shortcuts

<!-- schema-section:start -->
> **Schema:** `MessagingMemberSettings` ([messaging_member_settings](../../api/prisma/schema.prisma#L14908)): `keyboard_shortcuts`
<!-- schema-section:end -->

Support common shortcuts such as:

* New message
* Search
* Navigate channels
* Navigate DMs
* Jump to unread
* Open thread
* Mark read
* Send
* New line
* Focus composer

Shortcut configuration should avoid conflicts with browser and OS shortcuts.

---

## 74. Draft & Offline Behavior

<!-- schema-section:start -->
> **Schema:** `MessageDraft` ([message_drafts](../../api/prisma/schema.prisma#L14808))
<!-- schema-section:end -->

The client should preserve drafts during temporary network outages.

### Offline behavior

Where technically feasible:

* View recently cached conversations
* Compose messages
* Save drafts
* Queue messages for delivery
* Synchronize when connectivity returns

The system must clearly indicate message delivery status.

---

## 75. Message Delivery States

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)) · enum `MessageDeliveryStatus` ([L13860](../../api/prisma/schema.prisma#L13860))
<!-- schema-section:end -->

Messages may have states such as:

* Draft
* Sending
* Sent
* Delivered
* Failed
* Retrying
* Deleted

The UI should provide clear feedback when a message fails to send.

---

## 76. Reliability

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `client_message_id`
<!-- schema-section:end -->

Messaging is a real-time operational system and should prioritize reliability.

### Requirements

* No duplicate messages
* No silent message loss
* Ordered message display where possible
* Reliable event delivery
* Automatic reconnect
* Retry mechanisms
* Idempotent API operations
* Consistent unread state
* Consistent thread state

---

## 77. Performance

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `member_count`
<!-- schema-section:end -->

The system should remain responsive with large organizations and high message volume.

### Requirements

* Pagination/infinite scrolling
* Lazy loading
* Virtualized message lists where needed
* Efficient search
* Attachment lazy loading
* Cached conversations
* Incremental synchronization
* Efficient unread tracking
* Efficient notification delivery

Large channels should not require loading the entire message history.

---

## 78. Message History Loading

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Messages should load incrementally.

### Navigation

* Latest messages
* Scroll upward for history
* Jump to date
* Jump to unread
* Jump to message
* Search result navigation

When opening a permalink, the client should load enough surrounding context to make the message understandable.

---

## 79. Notification Rules Engine

<!-- schema-section:start -->
> **Schema:** `ChannelNotificationSetting` ([channel_notification_settings](../../api/prisma/schema.prisma#L14335)): `priority_customer_messages` · enum `ChannelNotificationLevel` ([L13829](../../api/prisma/schema.prisma#L13829))
<!-- schema-section:end -->

The notification system should support configurable rules.

### Rule examples

* Notify me for all messages in channel
* Notify only when mentioned
* Notify for threads I follow
* Notify for messages containing keyword
* Do not notify during working hours
* Do not notify during DND
* Notify immediately for customer messages

Rules should be evaluated consistently across web and mobile clients.

---

## 80. Customization

<!-- schema-section:start -->
> **Schema:** `MessageReaction` ([message_reactions](../../api/prisma/schema.prisma#L14536)): `emoji` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `allowed_reactions`, `announcement_policy`, `broadcast_mention_policy`, `channel_naming_rules`, `custom_emoji`, `default_channel_ids`, `default_sections`, `external_access_enabled`, `file_policy`
<!-- schema-section:end -->

Organizations should be able to customize:

* Channel naming rules
* Default channels
* Default notification settings
* Message retention
* File limits
* External access
* Guest access
* Mention permissions
* Announcement permissions
* Emoji/reaction availability
* Branding (consumed from 01 §15)
* Channel sections and defaults

---

## 81. Permissions Model

<!-- schema-section:start -->
> **Schema:** other modules: `Membership` ([memberships](../../api/prisma/schema.prisma#L1523)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

> Catalog, roles and scopes defined by → [01](./01-users-organizations-permissions.md) §44–52 · Linear LOG-406. Keys follow 01 §46 (`messaging.channels.manage`, `messaging.messages.delete_any`, `messaging.external_users.manage`).

Messaging permissions apply at organization, channel and conversation levels.

### Organization permissions

* Manage messaging
* Manage channels
* Manage users
* Manage external users
* Manage retention
* Manage integrations
* View audit logs
* Export data

### Channel permissions

* View
* Join
* Post
* Reply
* Edit own messages
* Delete own messages
* Pin
* Manage members
* Manage channel
* Archive

### External permissions

* View assigned channels
* Send messages
* Reply
* Upload files
* View shared records

---

## 82. Guest Users

<!-- schema-section:start -->
> **Schema:** `ChannelInvitation` ([channel_invitations](../../api/prisma/schema.prisma#L15292)) · `ChannelMember` ([channel_members](../../api/prisma/schema.prisma#L14291)): `access_expires_at` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `guest_access_enabled` · enum `ChannelGuestKind` ([L13820](../../api/prisma/schema.prisma#L13820)) · enum `ChannelInvitationStatus` ([L15283](../../api/prisma/schema.prisma#L15283))
<!-- schema-section:end -->

Support limited guest users.

### Guest types

* Single-channel guest
* Multi-channel guest
* Customer guest
* Partner guest
* Temporary guest

Guest access should automatically expire when configured.

Guests and external users cannot join encrypted conversations yet. Keys are already modelled per `User`, so the API can support them later (§56).

---

## 83. External Identity

<!-- schema-section:start -->
> **Schema:** `ChannelInvitation` ([channel_invitations](../../api/prisma/schema.prisma#L15292)): `external_label` · `ChannelMember` ([channel_members](../../api/prisma/schema.prisma#L14291)): `external_label`
<!-- schema-section:end -->

External users should have a clear identity marker.

Example:

`Maria Papadopoulou — ACME Corp — Guest`

This prevents confusion between employees and external participants.

---

## 85. Sensitive Information Controls

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `is_confidential` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `file_policy`, `sensitive_content_controls`
<!-- schema-section:end -->

The platform should provide configurable controls for sensitive content.

Potential future capabilities:

* Sensitive data detection
* External sharing warnings
* Restricted file types
* Confidential channel labels
* Prevent external forwarding
* DLP integrations

These should be optional and configurable rather than mandatory.


> **Admin read of private conversations.** When `MessagingSettings.admin_private_message_access_enabled` is on, reading private conversations needs `messaging.messages.admin_read` (sensitive, audited).
---

## 86. Search & Permissions

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Search must never reveal unauthorized information.

For every result, the system must verify:

* Organization membership
* Team or Branch scope
* Channel access
* Conversation access
* Record access
* Attachment access

A user should not be able to infer private message contents through search metadata.

---

## 87. Notifications & Privacy

<!-- schema-section:start -->
> **Schema:** `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `body_plain` · `MessagingMemberSettings` ([messaging_member_settings](../../api/prisma/schema.prisma#L14908)): `notification_previews_with_text` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `notification_previews_include_text` — other modules: `NotificationRecipientSettings` ([notification_recipient_settings](../../api/prisma/schema.prisma#L17334)): `show_previews` ([14](./14-notifications-activity-center.md))
<!-- schema-section:end -->

Notifications must also respect permissions.

Do not expose sensitive message content through:

* Push notifications
* Email notifications
* Desktop previews
* Browser notifications

Users should be able to configure whether notification previews contain message text.

---

## 88. Message Thread Following

<!-- schema-section:start -->
> **Schema:** `MessageThreadFollower` ([message_thread_followers](../../api/prisma/schema.prisma#L14725)): `last_read_at`
<!-- schema-section:end -->

Users should be able to follow important threads.

### Thread following

* Follow thread
* Unfollow thread
* Notify on replies
* Show followed threads in inbox
* Mark thread read

Thread following should not automatically subscribe users to the entire channel.

---

## 90. Channel Digest

<!-- schema-section:start -->
> **Schema:** `ChannelNotificationSetting` ([channel_notification_settings](../../api/prisma/schema.prisma#L14335)) · enum `ChannelDigestFrequency` ([L13838](../../api/prisma/schema.prisma#L13838))
<!-- schema-section:end -->

Optional digest functionality may summarize activity for channels where users do not need real-time notifications.

Possible digest periods:

* Hourly
* Daily
* Weekly

The digest should link directly to the relevant messages.

---

## 91. System Messages

<!-- schema-section:start -->
> **Schema:** `ChannelCall` ([channel_calls](../../api/prisma/schema.prisma#L15187)): `message_id` · `Message` ([messages](../../api/prisma/schema.prisma#L14392)): `system_event` · enum `MessageKind` ([L13846](../../api/prisma/schema.prisma#L13846))
<!-- schema-section:end -->

The platform should support system-generated messages.

Examples:

* User joined channel
* User left channel
* Channel renamed
* Channel archived
* Integration connected
* Project linked
* Customer added

System messages should be visually distinct from user messages.

---

## 92. Automated System Events

<!-- schema-section:start -->
> **Schema:** `MessagingIntegration` ([messaging_integrations](../../api/prisma/schema.prisma#L15137)): `subscribed_events`
<!-- schema-section:end -->

Internal modules may publish operational events to messaging.

Examples:

**CRM**

* New qualified lead
* Deal won

**Projects**

* Project created
* Milestone completed

**Finance**

* Invoice paid

**Contracts**

* Contract signed

**Support**

* Ticket escalated

These events should be configurable and should not create excessive noise.

---

## 93. Conversation Templates

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `template_id` · `ChannelMember` ([channel_members](../../api/prisma/schema.prisma#L14291)): `is_required` · `ChannelTemplate` ([channel_templates](../../api/prisma/schema.prisma#L14124)): `discussion_sections`, `member_rules`, `pinned_content` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `auto_create_project_channels` · enum `ChannelMembershipSource` ([L13807](../../api/prisma/schema.prisma#L13807)) · enum `ChannelTemplateTrigger` ([L14010](../../api/prisma/schema.prisma#L14010))
<!-- schema-section:end -->

Organizations may define templates for recurring communication spaces.

### New project channel

Automatically create:

* Project channel
* Standard description
* Required members
* Pinned project overview
* Links to project dashboard
* Standard discussion sections

### Customer onboarding channel

Automatically include:

* Customer
* Account manager
* Project manager
* Relevant internal team
* Onboarding documentation


> **Permission.** Creating and editing `ChannelTemplate` rows needs `messaging.templates.manage`.
---

## 94. Channel Naming & Conventions

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `slug` · `ChannelTemplate` ([channel_templates](../../api/prisma/schema.prisma#L14124)): `name_pattern` · `MessagingSettings` ([messaging_settings](../../api/prisma/schema.prisma#L14020)): `channel_naming_rules`
<!-- schema-section:end -->

Organizations may define naming conventions.

Examples:

* `#general`
* `#announcements`
* `#engineering`
* `#sales`
* `#project-website-redesign`
* `#customer-acme`
* `#support-1234`

Naming rules should prevent duplicate/confusing channel names.

---

## 95. Archival & Lifecycle Automation

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `archive_reason`, `expires_at` · `ChannelTemplate` ([channel_templates](../../api/prisma/schema.prisma#L14124)): `archive_rule` · enum `ChannelStatus` ([L13782](../../api/prisma/schema.prisma#L13782))
<!-- schema-section:end -->

> Engine defined by → [20 Automation Engine](./20-automation-engine.md) · Linear LOG-410. Messaging exposes "create channel", "archive channel" and "post message" actions.

Channels may be automatically archived based on rules.

Examples:

* Project completed → archive project channel after configured period
* Customer inactive → archive customer channel
* Temporary channel → archive after expiration

Archived conversations remain searchable according to retention policies.

---

## 96. Cross-Organization Messaging

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Cross-organization messaging may be supported in the future.

Potential use cases:

* Agency ↔ Partner
* Agency ↔ Contractor
* Agency ↔ Customer

Cross-organization access must use explicit invitations and isolated permissions.

---

## 97. API Extensibility

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Messaging resources should behave as first-class API objects.

Conceptual resources:

* `/users`
* `/conversations`
* `/channels`
* `/messages`
* `/threads`
* `/reactions`
* `/attachments`
* `/members`
* `/notifications`
* `/reminders`
* `/webhooks`

The exact API structure can evolve, but resource IDs should remain stable.

---

## 100. Cross-Module Navigation

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

The messaging system should support deep navigation.

Examples:

* Message → Project
* Message → Customer
* Message → Deal
* Message → Task
* Message → Ticket
* Message → Proposal
* Message → Contract
* Project → Project Channel
* Customer → Customer Conversations
* Deal → Deal Discussion
* Ticket → Support Conversation

This should make messaging part of the operating system rather than an isolated chat application.

---

## 101. Home / Messaging Dashboard

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Provide a messaging home page.

### Suggested sections

* Unread
* Mentions
* DMs
* Favorites
* Recent conversations
* Followed threads
* Saved messages
* Reminders
* Customer conversations
* Project conversations

Users should be able to continue work quickly without manually navigating through channels.

---

## 102. Recent Conversations

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `member_count`
<!-- schema-section:end -->

Show recently active conversations.

Each item may display:

* Conversation name
* Latest message
* Sender
* Timestamp
* Unread state
* Mention indicator
* Related project/customer

---

## 103. Conversation Information Panel

<!-- schema-section:start -->
> **Schema:** `Channel` ([channels](../../api/prisma/schema.prisma#L14166)): `settings`
<!-- schema-section:end -->

A conversation details panel should show:

* Members
* Channel description
* Topic
* Files
* Pinned messages
* Shared records
* Notification settings
* Channel settings
* Related project/customer
* Integrations

---

## 104. Message Analytics

<!-- schema-section:start -->
> **Schema:** `MessagingUsageDaily` ([messaging_usage_daily](../../api/prisma/schema.prisma#L15251))
<!-- schema-section:end -->

Per-channel analytics may include:

* Message volume
* Active participants
* Thread count
* Response patterns
* File volume
* Usage over time

Analytics should avoid being presented as a simplistic employee performance score.


> **Permission.** The usage dashboard over `MessagingUsageDaily` needs `messaging.analytics.read`.
---

## 105. Internationalization

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Support:

* Multiple languages
* Timezones
* Locale-aware dates
* Locale-aware timestamps
* Unicode
* RTL languages where required

Search should handle multilingual text correctly.

---

## 106. Compliance

<!-- schema-section:start -->
> **Schema:** `MessagingExportJob` ([messaging_export_jobs](../../api/prisma/schema.prisma#L15104)) · `MessagingLegalHold` ([messaging_legal_holds](../../api/prisma/schema.prisma#L15369))
<!-- schema-section:end -->

The messaging module should provide configurable controls for applicable organizational and legal requirements.

Potential requirements:

* Data retention
* Data export
* Access logging
* Deletion policies
* Consent/guest access
* Administrative controls
* Audit trails

Specific compliance requirements should be configurable based on the organization's jurisdiction and policies.

---

## 108. Multi-Tenant Isolation

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

> Defined by → [01](./01-users-organizations-permissions.md) §3, §9 · Linear LOG-406.

The Agency OS is multi-tenant. Messaging data is isolated by Organization.

No user, API request, search operation, notification, file URL, or integration event should cross organization boundaries without explicit authorization.

---

## 109. Core User Journeys

<!-- schema-section:start -->
> **Schema:** `ChannelInvitation` ([channel_invitations](../../api/prisma/schema.prisma#L15292))
<!-- schema-section:end -->

### Journey 1 — Send a DM

User opens colleague profile → clicks Message → enters message → sends → recipient receives real-time notification → conversation appears in DM history.

### Journey 2 — Create a project channel

Project manager creates project → system offers to create project channel → members are added → channel appears in project and messaging navigation.

### Journey 3 — Discuss a task

User opens task → opens discussion → sends message → task-linked conversation is visible to authorized project members.

### Journey 4 — Customer conversation

Account manager creates customer channel → invites customer → customer receives secure invitation → customer communicates with agency → internal-only channels remain inaccessible.

### Journey 5 — Share a deal

Sales user shares CRM deal into sales channel → users see deal preview → authorized users can open CRM record.

### Journey 6 — Follow a thread

User replies to message → follows thread → receives notifications only for thread replies rather than all channel activity.

---

## 110. Non-Goals

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

The messaging module should not become a replacement for every other communication or business system.

### Not part of the core messaging module

* Email marketing campaigns
* Bulk SMS campaigns
* Email CRM sequences
* Marketing automation
* Full CRM functionality
* Full project management
* Full helpdesk
* Full document management
* Full video conferencing infrastructure
* Payroll/HR management

The messaging system should integrate with these modules rather than duplicate their responsibilities.

---

## 114. Success Criteria

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

The messaging module should achieve the following:

* Employees can communicate without leaving the Agency OS.
* Users can quickly find historical conversations.
* Projects have contextual communication.
* Customers can participate in controlled external conversations.
* Messages are linked to business records.
* Notifications are reliable but configurable.
* Search respects permissions.
* Real-time communication feels immediate.
* High-volume channels remain performant.
* Administrative controls are sufficient for an agency environment.
* Messaging data remains secure and auditable.
* The module can integrate with external systems through APIs and webhooks.
* The messaging system can scale from a small agency to larger organizations.

---

## 115. Module Relationship

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

The Messaging module should sit alongside the other Agency OS modules.

**CRM**
→ Sales relationships and pipeline

**Messaging**
→ Real-time internal/external collaboration

**Projects**
→ Work execution

**Tasks**
→ Individual work items

**Customer Portal**
→ Customer-facing access

**Contracts**
→ Commercial/legal agreements

**Finance**
→ Invoices, payments, expenses, profitability

**Support**
→ Customer issue management

**Communications**
→ Email/SMS and outbound communication

**Employees**
→ People, HR and organizational management

**Documents**
→ Centralized business documentation

Messaging acts as the communication layer connecting these modules while keeping ownership of business data inside the appropriate module.
