# Calendar

> Linear: [LOG-409](https://linear.app/logiqdev/issue/LOG-409/calendar) · Status: Backlog

> **Canonical for:** calendar events, meetings, scheduling, availability lookup and external calendar sync. Other modules create or project dates onto the calendar; this module owns the event record.
>
> **Depends on:** [01 Users, Organizations & Permissions](./01-users-organizations-permissions.md) (LOG-406) for time zones, branch business hours and holidays (§120–122) · [10 Employee Management](./10-employee-management-system.md) (LOG-107) for leave and availability · [14 Notifications](./14-notifications-activity-center.md) (LOG-403) for invitations and reminders.
>
> **Consumed by:** 02 CRM (§15 meetings), 04 Contracts (§63 contract dates), 05 Projects (§26, §66 project calendar), 06 Tasks (calendar view of due dates), 07 Customer Portal (customer-visible dates), 10 Employees (leave calendar), 12 Messaging (calls, huddles), 13 Support (scheduled callbacks), 18 Time Tracking (calendar-based entries).

<!-- schema-refs:start -->

## Data model (Prisma)

> Generated from [`api/prisma/schema.prisma`](../../api/prisma/schema.prisma) by `node docs/scripts/sync-feature-schema-refs.mjs` — do not edit by hand.
> Before implementing API or app code for this module, read these models in the schema and reuse the existing
> tables, enums and services of the modules listed under "Reuses". Never redefine a table owned by another module.

**Platform tables to reuse, not rebuild:** `audit_events` (activity & change history, [01](./01-users-organizations-permissions.md)) · `custom_field_definitions` (custom fields, [02](./02-crm-sales-management.md)) · `taggings` (tags, [02](./02-crm-sales-management.md)) · `saved_views` (saved views, [02](./02-crm-sales-management.md)) · `crm_notes` (notes, polymorphic by entity type, [02](./02-crm-sales-management.md)) · `number_sequences` (document numbering, [03](./03-proposal-quotation-generator.md)) · `signature_requests` (e-signatures, [04](./04-contracts.md)) · `provider_webhook_events` (idempotent provider webhooks, [08](./08-financial-management-stripe-integration.md))

### Owned tables (23)

| Model | Table | Schema line | Purpose |
| -- | -- | -- | -- |
| **Configuration** | | | |
| `CalendarEventType` | `calendar_event_types` | [L21170](../../api/prisma/schema.prisma#L21170) | 19 §4 — configurable event types (meeting, customer meeting, kickoff, review, interview, deadline, out of office, focus time, booking …). System types are se… |
| `CalendarPreference` | `calendar_preferences` | [L21205](../../api/prisma/schema.prisma#L21205) | 19 §5, §9 — per-member calendar preferences (default calendar, reminder defaults, view settings). Reminder timing is a user preference (§9). |
| **Calendars** | | | |
| `Calendar` | `calendars` | [L21244](../../api/prisma/schema.prisma#L21244) | 19 §2, §5 — a named collection of events. Exactly one scope column is set according to kind: PERSONAL → owner_membership_id, TEAM → team_id, PROJECT → projec… |
| `CalendarShare` | `calendar_shares` | [L21302](../../api/prisma/schema.prisma#L21302) | 19 §7, §10, §11 — explicit sharing of a calendar with a Member or a Team. Sharing is audited. |
| `CalendarResource` | `calendar_resources` | [L21326](../../api/prisma/schema.prisma#L21326) | 19 §6 — bookable resources (meeting rooms, equipment). Each resource has a RESOURCE calendar (Calendar.resource_id) that holds its bookings for conflict dete… |
| **Events** | | | |
| `CalendarEvent` | `calendar_events` | [L21367](../../api/prisma/schema.prisma#L21367) | 19 §3–4 — the event record. Recurring series: the master row carries recurrence_rule; modified or cancelled occurrences are stored as child rows with recurri… |
| `CalendarEventAttendee` | `calendar_event_attendees` | [L21474](../../api/prisma/schema.prisma#L21474) | 19 §3, §9 — attendees: Members (membership_id), Customer Portal users (user_id, 01 §79), CRM contacts (contact_id, 02) or plain external emails. Exactly one … |
| `CalendarEventResource` | `calendar_event_resources` | [L21520](../../api/prisma/schema.prisma#L21520) | 19 §6 — resource booking (room / equipment) attached to an event, with optional approval. Conflicts are detected against other APPROVED rows for the same res… |
| `CalendarEventReminder` | `calendar_event_reminders` | [L21544](../../api/prisma/schema.prisma#L21544) | 19 §3, §9 — reminders. membership_id null = event default for every attendee; set = a Member's personal override. Emitted to 14 at scheduled_at (next_occurre… |
| `CalendarEventLink` | `calendar_event_links` | [L21567](../../api/prisma/schema.prisma#L21567) | 19 §3 — related records: project, customer, deal, contract, ticket (13), task, lead, proposal, invoice … Polymorphic via RecordEntityType; company_id / proje… |
| `CalendarEventAttachment` | `calendar_event_attachments` | [L21585](../../api/prisma/schema.prisma#L21585) | 19 §3 — attachments are Documents (17); id only. |
| **Availability** | | | |
| `CalendarAvailabilitySchedule` | `calendar_availability_schedules` | [L21610](../../api/prisma/schema.prisma#L21610) | 19 §6 — a scheduling availability schedule (weekly hours + date overrides) for free/busy, slot suggestions and booking links. Employee working hours, leave a… |
| `CalendarAvailabilityRule` | `calendar_availability_rules` | [L21638](../../api/prisma/schema.prisma#L21638) | 19 §6 — weekly recurring availability window. Several rows per weekday allow split shifts. |
| `CalendarAvailabilityOverride` | `calendar_availability_overrides` | [L21655](../../api/prisma/schema.prisma#L21655) | 19 §6 — date-specific override: block a day / hours (UNAVAILABLE) or open extra hours (AVAILABLE). Null start/end times mean the whole day. |
| **Booking links** | | | |
| `BookingLink` | `booking_links` | [L21676](../../api/prisma/schema.prisma#L21676) | 19 §6, §8 — self-scheduling page for customers and prospects (used by 02 and 13; portal users see them in 07 §11). Slots are computed from the hosts' availab… |
| `BookingLinkHost` | `booking_link_hosts` | [L21755](../../api/prisma/schema.prisma#L21755) | 19 §6 — Members who can be booked through a link. For ROUND_ROBIN the next host is chosen by priority then least-recently-booked; COLLECTIVE requires every h… |
| `CalendarBooking` | `calendar_bookings` | [L21775](../../api/prisma/schema.prisma#L21775) | 19 §6, §8, §12 — a booked slot. Confirmed bookings own one CalendarEvent (source BOOKING) and emit `calendar.booking_created`. The invitee is a portal user (… |
| `BookingLinkStatsDaily` | `booking_link_stats_daily` | [L21841](../../api/prisma/schema.prisma#L21841) | 19 §6, §12 — daily funnel counters of a booking link: page views, slot picks and bookings, with a source breakdown. Incremented by the public booking page / … |
| **External sync** | | | |
| `CalendarConnection` | `calendar_connections` | [L21871](../../api/prisma/schema.prisma#L21871) | 19 §7, §10 — a connection to Google Calendar or Microsoft 365 made through Composio (the platform's integration broker, COMPOSIO_API_KEY): Composio runs the … |
| `CalendarConnectionCalendar` | `calendar_connection_calendars` | [L21917](../../api/prisma/schema.prisma#L21917) | 19 §7 — a remote calendar discovered on a connection and its mapping to a local Calendar. Local events of calendar_id are pushed and remote events are pulled… |
| `CalendarEventSyncMapping` | `calendar_event_sync_mappings` | [L21956](../../api/prisma/schema.prisma#L21956) | 19 §7 — one row per (synced app item, connected calendar): the remote id, the provider's last-modified timestamp used to resolve conflicts and the sync state… |
| `CalendarSyncRun` | `calendar_sync_runs` | [L21990](../../api/prisma/schema.prisma#L21990) | 19 §7 — queryable history of sync runs per connection (full or incremental), for diagnostics. |
| **Conferencing** | | | |
| `CalendarConferencingAccount` | `calendar_conferencing_accounts` | [L22017](../../api/prisma/schema.prisma#L22017) | 19 §3 — connected video-conferencing accounts used to auto-create meeting links for events and bookings. GOOGLE_MEET / MICROSOFT_TEAMS may reuse the Calendar… |

**Owned enums (24):** `CalendarKind`, `CalendarResourceKind`, `CalendarShareRole`, `CalendarEventStatus`, `CalendarEventVisibility`, `CalendarEventSource`, `CalendarAttendeeKind`, `CalendarAttendeeRole`, `CalendarAttendeeResponse`, `CalendarResourceBookingStatus`, `CalendarReminderMethod`, `CalendarAvailabilityOverrideKind`, `BookingLinkStatus`, `BookingHostAssignment`, `BookingLinkAudience`, `CalendarBookingStatus`, `CalendarBookingSource`, `CalendarProvider`, `CalendarConnectionStatus`, `CalendarSyncDirection`, `CalendarSyncMappingStatus`, `CalendarSyncRunStatus`, `ConferencingProvider`, `ConferencingAccountStatus`

### Reuses from other modules (foreign keys)

| Module | Model (table) | Referenced by |
| -- | -- | -- |
| [01](./01-users-organizations-permissions.md) | `Branch` (`branches`) | `Calendar.branch`, `CalendarEvent.branch`, `CalendarResource.branch` |
| [01](./01-users-organizations-permissions.md) | `Membership` (`memberships`) | `BookingLink.owner`, `BookingLinkHost.membership`, `Calendar.owner`, `CalendarAvailabilitySchedule.membership` +8 more |
| [01](./01-users-organizations-permissions.md) | `Organization` (`organizations`) | `BookingLink.organization`, `BookingLinkStatsDaily.organization`, `Calendar.organization`, `CalendarAvailabilitySchedule.organization` +6 more |
| [01](./01-users-organizations-permissions.md) | `Team` (`teams`) | `Calendar.team`, `CalendarShare.team` |
| [01](./01-users-organizations-permissions.md) | `User` (`users`) | `CalendarBooking.invitee_user`, `CalendarEventAttendee.user` |
| [02](./02-crm-sales-management.md) | `CrmCompany` (`crm_companies`) | `BookingLink.company`, `Calendar.company`, `CalendarBooking.company`, `CalendarEvent.company` |
| [02](./02-crm-sales-management.md) | `CrmContact` (`crm_contacts`) | `CalendarBooking.contact`, `CalendarEventAttendee.contact` |
| [05](./05-project-management.md) | `Project` (`projects`) | `Calendar.project`, `CalendarEvent.project` |
| [17](./17-documents-file-management.md) | `Document` (`documents`) | `CalendarEventAttachment.document` |

**Reused enums:** `RecordEntityType` ([02](./02-crm-sales-management.md))

### Referenced by other modules

- [01](./01-users-organizations-permissions.md): `Membership`
- [02](./02-crm-sales-management.md): `CrmActivity`

### Plain-id references from other modules

Columns in other modules that point at this module by plain string id or JSON (no Prisma relation). Keep them consistent when changing this module.

- `CrmActivity.calendar_event_id` ([02](./02-crm-sales-management.md), [L3907](../../api/prisma/schema.prisma#L3907)) — Calendar event id (19); id only.
- `ProjectMilestone.customer_visible` ([05](./05-project-management.md), [L6714](../../api/prisma/schema.prisma#L6714)) — Shown in the Customer Portal (05 §60) and projected onto the Calendar (19).
- `EmployeeAvailabilityEntry.calendar_event_id` ([10](./10-employee-management-system.md), [L11280](../../api/prisma/schema.prisma#L11280)) — 19 CalendarEvent — the projected or originating event.
- `LeaveRequest.calendar_event_id` ([10](./10-employee-management-system.md), [L11457](../../api/prisma/schema.prisma#L11457)) — 19 CalendarEvent created for approved leave.
- `PerformanceReview.meeting_event_id` ([10](./10-employee-management-system.md), [L11748](../../api/prisma/schema.prisma#L11748)) — 19 CalendarEvent — review meeting.
- `ChannelCall.calendar_event_id` ([12](./12-messaging-team-communication.md), [L15165](../../api/prisma/schema.prisma#L15165)) — 19 CalendarEvent when scheduled as a meeting; id only.
- `SlaPolicy.calendar_id` ([13](./13-customer-support-communication-hub.md), [L16034](../../api/prisma/schema.prisma#L16034)) — 19 Calendar id used for holidays when business hours apply; id only.
- `TimeEntry.calendar_event_id` ([18](./18-time-tracking.md), [L20482](../../api/prisma/schema.prisma#L20482)) — Calendar event (19) this entry was captured from; id only.
- `TimeSuggestion.calendar_event_id` ([18](./18-time-tracking.md), [L20695](../../api/prisma/schema.prisma#L20695)) — Calendar event (19) the suggestion came from; id only.
- `AutomationApprovalPolicy.delegate_when_out_of_office` ([20](./20-automation-engine.md), [L22850](../../api/prisma/schema.prisma#L22850)) — Route to the next approver of the policy while one is on leave (10) or has an out-of-office event (19).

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
| `calendar.availability` | read, manage |
| `calendar.booking_links` | manage |
| `calendar.bookings` | read, manage |
| `calendar.calendars` | manage, read_team |
| `calendar.conferencing` | manage* |
| `calendar.event_types` | manage |
| `calendar.events` | read, manage, create, delete_own, read_own, update_own |
| `calendar.resources` | manage |
| `calendar.sync` | manage_own, manage* |
| `calendar.trash` | manage* |

Definition of done for each resource of this module: permission keys in the catalog and in the role templates, seed re-run, REST endpoint, MCP tool, service-account and API-key access verified, webhook events and automation triggers declared, audit events written, tests for allow / deny / wrong scope / wrong organization.

<!-- access-channels:end -->

## 1. Purpose

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Calendar is the scheduling layer of the Agency Operating System. It stores events, resolves availability and synchronizes with external calendars.

Core rule:

**Modules own their dates (milestone date, contract expiry, invoice due). Calendar owns events (meetings, bookings, reminders) and renders both together.**

## 2. Core Concepts

<!-- schema-section:start -->
> **Schema:** `Calendar` ([calendars](../../api/prisma/schema.prisma#L21244)) · enum `CalendarKind` ([L20974](../../api/prisma/schema.prisma#L20974))
<!-- schema-section:end -->

### Event

A scheduled item with start, end, time zone, attendees, location or meeting link, description, visibility and related records.

### Calendar Source

What can show on a member's calendar comes from a registry of calendar sources (`api/src/modules/calendar/sources/`). Each source has a key, a group and a lister scoped by the source module's permissions:

* **events** (always on): calendar events.
* **reminders** (always on, cannot be disabled because they make the member busy for 15 minutes): standalone reminders (events of the system type `reminder`), message reminders (12 `MessageReminder`), CRM calls and follow-ups (02 `CrmActivity` CALL / FOLLOW_UP / REMINDER owned by the member).
* **dates** (optional, chosen in Calendar settings, stored in `CalendarPreference.calendar_sources`): project milestones and handovers (05), my task due dates (06), approved leave and company holidays (10), ticket due times (07), contract dates and reviews (04), invoice and bill due dates (08, 09), lead follow-ups (02), access reviews (01). Read only; editing means editing the source record.

A source may also be syncable to Google / Microsoft (§7): today events and the reminders group. New sources join the registry without schema changes.

### Calendar

A named collection of events: personal, team, project, customer, branch, resource (meeting room), or external (synced).

### Availability

Free/busy state derived from events, working hours (01 §121), holidays (01 §122) and leave (10).

## 3. Event Model

<!-- schema-section:start -->
> **Schema:** `CalendarConferencingAccount` ([calendar_conferencing_accounts](../../api/prisma/schema.prisma#L22017)) · `CalendarEvent` ([calendar_events](../../api/prisma/schema.prisma#L21367)): `guests_can_see_guests` · `CalendarEventAttachment` ([calendar_event_attachments](../../api/prisma/schema.prisma#L21585)): `document_id` · `CalendarEventAttendee` ([calendar_event_attendees](../../api/prisma/schema.prisma#L21474)) · `CalendarEventLink` ([calendar_event_links](../../api/prisma/schema.prisma#L21567)) · `CalendarEventReminder` ([calendar_event_reminders](../../api/prisma/schema.prisma#L21544)) · enum `CalendarAttendeeKind` ([L21025](../../api/prisma/schema.prisma#L21025)) · enum `CalendarAttendeeResponse` ([L21040](../../api/prisma/schema.prisma#L21040)) · enum `CalendarAttendeeRole` ([L21033](../../api/prisma/schema.prisma#L21033)) · enum `CalendarEventSource` ([L21017](../../api/prisma/schema.prisma#L21017)) · enum `CalendarEventStatus` ([L21002](../../api/prisma/schema.prisma#L21002)) · enum `CalendarEventVisibility` ([L21009](../../api/prisma/schema.prisma#L21009)) · enum `ConferencingAccountStatus` ([L21160](../../api/prisma/schema.prisma#L21160)) · enum `ConferencingProvider` ([L21152](../../api/prisma/schema.prisma#L21152))
<!-- schema-section:end -->

* Event ID
* Title, description
* Start, end, all-day flag, time zone
* Recurrence rule
* Organizer
* Attendees (Members, Customer Portal users, external emails) with response state
* Location, meeting link (external video provider)
* Related records: project, customer, deal, contract, ticket, task
* Visibility: private, team, organization, customer-visible
* Reminders
* Attachments (17 Documents)
* Source: internal, synced (provider and external ID)

## 4. Event Types

<!-- schema-section:start -->
> **Schema:** `CalendarEvent` ([calendar_events](../../api/prisma/schema.prisma#L21367)): `auto_decline_invitations`, `auto_reply_message` · `CalendarEventType` ([calendar_event_types](../../api/prisma/schema.prisma#L21170))
<!-- schema-section:end -->

Configurable, for example: meeting, customer meeting, kickoff, review, interview, deadline, out of office, focus time, booking.

CRM meetings (02 §15) are Calendar events of type customer meeting linked to CRM records. CRM stores outcome notes and follow-ups on its records; the event itself lives here.

Out-of-office events can reply and decline for the organizer: `auto_reply_message` is used as the decline comment and `auto_decline_invitations` declines new invitations while the event runs.

## 5. Views

<!-- schema-section:start -->
> **Schema:** `Calendar` ([calendars](../../api/prisma/schema.prisma#L21244)) · `CalendarPreference` ([calendar_preferences](../../api/prisma/schema.prisma#L21205)): `calendar_sources`
<!-- schema-section:end -->

* Day, week, month, agenda
* Personal, team, project, customer and branch calendars
* Overlay multiple calendars
* Filter on /calendar: show or hide events, reminders and each optional source the member turned on (URL `hide=`); default shows everything enabled
* Calendar settings: optional sources on/off; events and reminders shown as always on
* Saved views use `SavedView` with entity type CALENDAR_EVENT and layout `day`, `week`, `month` or `agenda`; filters hold calendar ids, event types, calendar sources and statuses.

Project timeline and roadmap views remain in 05; the Calendar only renders dated items.

## 6. Scheduling & Availability

<!-- schema-section:start -->
> **Schema:** `BookingLink` ([booking_links](../../api/prisma/schema.prisma#L21676)) · `BookingLinkHost` ([booking_link_hosts](../../api/prisma/schema.prisma#L21755)) · `BookingLinkStatsDaily` ([booking_link_stats_daily](../../api/prisma/schema.prisma#L21841)) · `CalendarAvailabilityOverride` ([calendar_availability_overrides](../../api/prisma/schema.prisma#L21655)) · `CalendarAvailabilityRule` ([calendar_availability_rules](../../api/prisma/schema.prisma#L21638)) · `CalendarAvailabilitySchedule` ([calendar_availability_schedules](../../api/prisma/schema.prisma#L21610)) · `CalendarBooking` ([calendar_bookings](../../api/prisma/schema.prisma#L21775)) · `CalendarEventResource` ([calendar_event_resources](../../api/prisma/schema.prisma#L21520)) · `CalendarResource` ([calendar_resources](../../api/prisma/schema.prisma#L21326)) · enum `BookingHostAssignment` ([L21078](../../api/prisma/schema.prisma#L21078)) · enum `BookingLinkAudience` ([L21085](../../api/prisma/schema.prisma#L21085)) · enum `BookingLinkStatus` ([L21070](../../api/prisma/schema.prisma#L21070)) · enum `CalendarAvailabilityOverrideKind` ([L21064](../../api/prisma/schema.prisma#L21064)) · enum `CalendarBookingSource` ([L21102](../../api/prisma/schema.prisma#L21102)) · enum `CalendarBookingStatus` ([L21092](../../api/prisma/schema.prisma#L21092)) · enum `CalendarResourceBookingStatus` ([L21048](../../api/prisma/schema.prisma#L21048)) · enum `CalendarResourceKind` ([L20986](../../api/prisma/schema.prisma#L20986))
<!-- schema-section:end -->

* Free/busy lookup across attendees respecting working hours, branch holidays and leave
* Suggested slots
* Booking links for customers to self-schedule with selected Members (used by 02 and 13)
* Resource booking (rooms, equipment)
* Conflict warnings
* Booking links keep daily counters (`BookingLinkStatsDaily`: page views, slot selections, bookings, sources) and no per-visitor rows. Slots are not held while the invitee fills the form: the slot is re-checked on submit and a conflict returns 409 with fresh slots.

## 7. External Sync

<!-- schema-section:start -->
> **Schema:** `Calendar` ([calendars](../../api/prisma/schema.prisma#L21244)): `feed_token` · `CalendarConnection` ([calendar_connections](../../api/prisma/schema.prisma#L21871)) · `CalendarConnectionCalendar` ([calendar_connection_calendars](../../api/prisma/schema.prisma#L21917)) · `CalendarEventSyncMapping` ([calendar_event_sync_mappings](../../api/prisma/schema.prisma#L21956)) · `CalendarShare` ([calendar_shares](../../api/prisma/schema.prisma#L21302)) · `CalendarSyncRun` ([calendar_sync_runs](../../api/prisma/schema.prisma#L21990)) · enum `CalendarConnectionStatus` ([L21116](../../api/prisma/schema.prisma#L21116)) · enum `CalendarProvider` ([L21110](../../api/prisma/schema.prisma#L21110)) · enum `CalendarShareRole` ([L20994](../../api/prisma/schema.prisma#L20994)) · enum `CalendarSyncDirection` ([L21125](../../api/prisma/schema.prisma#L21125)) · enum `CalendarSyncMappingStatus` ([L21132](../../api/prisma/schema.prisma#L21132)) · enum `CalendarSyncRunStatus` ([L21144](../../api/prisma/schema.prisma#L21144))
<!-- schema-section:end -->

* Two-way sync with Google Calendar and Microsoft 365 per member (`calendar.sync.manage_own`), several accounts per member; sync on by default and switchable per account and per remote calendar (direction TWO_WAY / PULL_ONLY / PUSH_ONLY)
* Organization-level sync for shared calendars (`calendar.sync.manage`): remote calendars become EXTERNAL organization calendars
* One default target calendar per member: receives the events they organize or attend on other app calendars and the syncable sources (message reminders, CRM calls, follow-ups), chosen in `CalendarConnection.push_sources`. A single event goes elsewhere by picking its calendar
* Event reminders sync both ways (`sync_reminders`)
* Google Meet / Teams links: `conferencing` on event create/update pushes the event at once to the organizer's calendar of that provider and writes `meeting_url` back (`GET /calendar/connections/conferencing` says what is available)
* Sync conflicts resolved per provider timestamp (newer wins); the losing side is kept in `conflict_snapshot` and audited as `calendar.sync_overwritten`
* Mappings are generic (`CalendarEventSyncMapping.source` + `source_id`), so any calendar source can be pushed; moving a pushed reminder / call in the provider moves it in its module
* External events never expose content to other Members beyond free/busy unless the user shares the calendar
* Read-only iCalendar subscription feed per calendar, addressed by a secret `Calendar.feed_token` that can be rotated (`calendar.calendars.manage`); it honours free/busy-only calendars.
* Provider OAuth runs through Composio (platform environment `COMPOSIO_API_KEY`, optional `COMPOSIO_WEBHOOK_SECRET`) with Composio-hosted auth (Composio's own Google / Microsoft OAuth apps; no OAuth client or auth config of ours): Composio holds the tokens, the app stores only `CalendarConnection.composio_account_id`. Provider calls go through the Composio proxy; Google changes arrive by Composio trigger webhook (`POST /webhooks/composio`), every connection is also polled every 5 minutes (Microsoft uses polling only).
* Sync runs as jobs of the BullMQ queue `calendar-sync` (`CalendarSyncQueue` producer, `CalendarSyncProcessor` worker, concurrency 3 per instance). One deduplication id per connection with `replace` + `keepLastIfActive`: app changes are debounced 4 s, requests merge (pull over push only, full over webhook over incremental), and a connection never syncs twice at once across instances. A job scheduler runs `poll` every minute, which queues a pull for connections not synced for 5 minutes. First sync after connecting and **Sync now** are `full` jobs (calendars re-discovered). A run still marked RUNNING when a new one starts was interrupted and is closed as FAILED.

## 8. Customer Portal

<!-- schema-section:start -->
> **Schema:** `BookingLink` ([booking_links](../../api/prisma/schema.prisma#L21676)) · `CalendarBooking` ([calendar_bookings](../../api/prisma/schema.prisma#L21775)) · enum `CalendarEventVisibility` ([L21009](../../api/prisma/schema.prisma#L21009))
<!-- schema-section:end -->

Customer-visible events (meetings, approval deadlines, milestone dates marked visible in 05) appear in the portal calendar. Internal events are never exposed.

## 9. Notifications

<!-- schema-section:start -->
> **Schema:** `CalendarConnection` ([calendar_connections](../../api/prisma/schema.prisma#L21871)): `sync_reminders` · `CalendarEvent` ([calendar_events](../../api/prisma/schema.prisma#L21367)): `guests_can_see_guests` · `CalendarEventAttendee` ([calendar_event_attendees](../../api/prisma/schema.prisma#L21474)): `proposed_starts_at` · `CalendarEventReminder` ([calendar_event_reminders](../../api/prisma/schema.prisma#L21544)) · `CalendarPreference` ([calendar_preferences](../../api/prisma/schema.prisma#L21205)) · enum `CalendarReminderMethod` ([L21056](../../api/prisma/schema.prisma#L21056))
<!-- schema-section:end -->

Invitations, responses, updates, cancellations and reminders are emitted as events to 14. Reminder timing is a user preference.

Attendees can propose a new time (`proposed_starts_at`, `proposed_ends_at`, comment on `CalendarEventAttendee`); the organizer accepts, which reschedules the event and re-sends invitations, or dismisses it. `guests_can_see_guests` controls whether non-organizers see the guest list.

## 10. Permissions

<!-- schema-section:start -->
> **Schema:** `CalendarConnection` ([calendar_connections](../../api/prisma/schema.prisma#L21871)) · `CalendarShare` ([calendar_shares](../../api/prisma/schema.prisma#L21302)) · enum `CalendarShareRole` ([L20994](../../api/prisma/schema.prisma#L20994)) — other modules: `Permission` ([permissions](../../api/prisma/schema.prisma#L1819)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

* `calendar.events.read_own / create / update_own / delete_own`
* `calendar.calendars.read_team / manage`
* `calendar.availability.read`
* `calendar.sync.manage_own`
* `calendar.booking_links.manage`
* `calendar.availability.manage`, `calendar.event_types.manage`, `calendar.conferencing.manage`, `calendar.sync.manage` (organization-level connections)
* `calendar.bookings.read / manage` (list bookings; confirm, decline, cancel, reschedule, mark no-show)
* `calendar.events.read` views every event the Member can reach through scope, calendar sharing or free/busy; `calendar.events.read_own` limits that to events they organize or attend.

Calendar-source items inherit the permissions of the source record.

## 11. Audit

<!-- schema-section:start -->
> **Schema:** `CalendarShare` ([calendar_shares](../../api/prisma/schema.prisma#L21302)) — other modules: `AuditEvent` ([audit_events](../../api/prisma/schema.prisma#L2893)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

Audit event creation, changes to attendees, cancellation, sync overwrites and calendar sharing.

## 12. API & Webhooks

<!-- schema-section:start -->
> **Schema:** `BookingLinkStatsDaily` ([booking_link_stats_daily](../../api/prisma/schema.prisma#L21841)) · `CalendarBooking` ([calendar_bookings](../../api/prisma/schema.prisma#L21775)) — other modules: `OutboundWebhook` ([outbound_webhooks](../../api/prisma/schema.prisma#L23099)) ([20](./20-automation-engine.md))
<!-- schema-section:end -->

API: CRUD events, list by range and calendar, free/busy, booking links, sync management.

Webhooks: `calendar.event_created`, `calendar.event_updated`, `calendar.event_cancelled`, `calendar.attendee_responded`, `calendar.booking_created`.

## 13. Recommended MVP

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

* Personal and project calendars
* Events with attendees and reminders
* Calendar sources from 05, 06, 04, 10 (and the reminders group)
* Week and month views
* Google and Microsoft sync for personal calendars

## 14. Phase 2

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

* Availability and slot suggestions
* Booking links
* Resource booking
* Customer Portal calendar
* Shared organization calendars
