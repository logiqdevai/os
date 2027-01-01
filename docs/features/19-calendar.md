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
| `CalendarEventType` | `calendar_event_types` | [L21228](../../api/prisma/schema.prisma#L21228) | 19 §4 — configurable event types (meeting, customer meeting, kickoff, review, interview, deadline, out of office, focus time, booking …). System types are se… |
| `CalendarPreference` | `calendar_preferences` | [L21263](../../api/prisma/schema.prisma#L21263) | 19 §5, §9 — per-member calendar preferences (default calendar, reminder defaults, view settings). Reminder timing is a user preference (§9). |
| **Calendars** | | | |
| `Calendar` | `calendars` | [L21302](../../api/prisma/schema.prisma#L21302) | 19 §2, §5 — a named collection of events. Exactly one scope column is set according to kind: PERSONAL → owner_membership_id, TEAM → team_id, PROJECT → projec… |
| `CalendarShare` | `calendar_shares` | [L21360](../../api/prisma/schema.prisma#L21360) | 19 §7, §10, §11 — explicit sharing of a calendar with a Member or a Team. Sharing is audited. |
| `CalendarResource` | `calendar_resources` | [L21384](../../api/prisma/schema.prisma#L21384) | 19 §6 — bookable resources (meeting rooms, equipment). Each resource has a RESOURCE calendar (Calendar.resource_id) that holds its bookings for conflict dete… |
| **Events** | | | |
| `CalendarEvent` | `calendar_events` | [L21425](../../api/prisma/schema.prisma#L21425) | 19 §3–4 — the event record. Recurring series: the master row carries recurrence_rule; modified or cancelled occurrences are stored as child rows with recurri… |
| `CalendarEventAttendee` | `calendar_event_attendees` | [L21532](../../api/prisma/schema.prisma#L21532) | 19 §3, §9 — attendees: Members (membership_id), Customer Portal users (user_id, 01 §79), CRM contacts (contact_id, 02) or plain external emails. Exactly one … |
| `CalendarEventResource` | `calendar_event_resources` | [L21578](../../api/prisma/schema.prisma#L21578) | 19 §6 — resource booking (room / equipment) attached to an event, with optional approval. Conflicts are detected against other APPROVED rows for the same res… |
| `CalendarEventReminder` | `calendar_event_reminders` | [L21602](../../api/prisma/schema.prisma#L21602) | 19 §3, §9 — reminders. membership_id null = event default for every attendee; set = a Member's personal override. Emitted to 14 at scheduled_at (next_occurre… |
| `CalendarEventLink` | `calendar_event_links` | [L21625](../../api/prisma/schema.prisma#L21625) | 19 §3 — related records: project, customer, deal, contract, ticket (13), task, lead, proposal, invoice … Polymorphic via RecordEntityType; company_id / proje… |
| `CalendarEventAttachment` | `calendar_event_attachments` | [L21643](../../api/prisma/schema.prisma#L21643) | 19 §3 — attachments are Documents (17); id only. |
| **Availability** | | | |
| `CalendarAvailabilitySchedule` | `calendar_availability_schedules` | [L21668](../../api/prisma/schema.prisma#L21668) | 19 §6 — a scheduling availability schedule (weekly hours + date overrides) for free/busy, slot suggestions and booking links. Employee working hours, leave a… |
| `CalendarAvailabilityRule` | `calendar_availability_rules` | [L21696](../../api/prisma/schema.prisma#L21696) | 19 §6 — weekly recurring availability window. Several rows per weekday allow split shifts. |
| `CalendarAvailabilityOverride` | `calendar_availability_overrides` | [L21713](../../api/prisma/schema.prisma#L21713) | 19 §6 — date-specific override: block a day / hours (UNAVAILABLE) or open extra hours (AVAILABLE). Null start/end times mean the whole day. |
| **Booking links** | | | |
| `BookingLink` | `booking_links` | [L21734](../../api/prisma/schema.prisma#L21734) | 19 §6, §8 — self-scheduling page for customers and prospects (used by 02 and 13; portal users see them in 07 §11). Slots are computed from the hosts' availab… |
| `BookingLinkHost` | `booking_link_hosts` | [L21813](../../api/prisma/schema.prisma#L21813) | 19 §6 — Members who can be booked through a link. For ROUND_ROBIN the next host is chosen by priority then least-recently-booked; COLLECTIVE requires every h… |
| `CalendarBooking` | `calendar_bookings` | [L21833](../../api/prisma/schema.prisma#L21833) | 19 §6, §8, §12 — a booked slot. Confirmed bookings own one CalendarEvent (source BOOKING) and emit `calendar.booking_created`. The invitee is a portal user (… |
| `BookingLinkStatsDaily` | `booking_link_stats_daily` | [L21899](../../api/prisma/schema.prisma#L21899) | 19 §6, §12 — daily funnel counters of a booking link: page views, slot picks and bookings, with a source breakdown. Incremented by the public booking page / … |
| **External sync** | | | |
| `CalendarConnection` | `calendar_connections` | [L21929](../../api/prisma/schema.prisma#L21929) | 19 §7, §10 — a connection to Google Calendar or Microsoft 365 made through Composio (the platform's integration broker, COMPOSIO_API_KEY): Composio runs the … |
| `CalendarConnectionCalendar` | `calendar_connection_calendars` | [L21975](../../api/prisma/schema.prisma#L21975) | 19 §7 — a remote calendar discovered on a connection and its mapping to a local Calendar. Local events of calendar_id are pushed and remote events are pulled… |
| `CalendarEventSyncMapping` | `calendar_event_sync_mappings` | [L22014](../../api/prisma/schema.prisma#L22014) | 19 §7 — one row per (synced app item, connected calendar): the remote id, the provider's last-modified timestamp used to resolve conflicts and the sync state… |
| `CalendarSyncRun` | `calendar_sync_runs` | [L22048](../../api/prisma/schema.prisma#L22048) | 19 §7 — queryable history of sync runs per connection (full or incremental), for diagnostics. |
| **Conferencing** | | | |
| `CalendarConferencingAccount` | `calendar_conferencing_accounts` | [L22075](../../api/prisma/schema.prisma#L22075) | 19 §3 — connected video-conferencing accounts used to auto-create meeting links for events and bookings. GOOGLE_MEET / MICROSOFT_TEAMS may reuse the Calendar… |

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

- `CrmActivity.calendar_event_id` ([02](./02-crm-sales-management.md), [L3954](../../api/prisma/schema.prisma#L3954)) — Calendar event id (19); id only.
- `ProjectMilestone.customer_visible` ([05](./05-project-management.md), [L6765](../../api/prisma/schema.prisma#L6765)) — Shown in the Customer Portal (05 §60) and projected onto the Calendar (19).
- `EmployeeAvailabilityEntry.calendar_event_id` ([10](./10-employee-management-system.md), [L11334](../../api/prisma/schema.prisma#L11334)) — 19 CalendarEvent — the projected or originating event.
- `LeaveRequest.calendar_event_id` ([10](./10-employee-management-system.md), [L11511](../../api/prisma/schema.prisma#L11511)) — 19 CalendarEvent created for approved leave.
- `PerformanceReview.meeting_event_id` ([10](./10-employee-management-system.md), [L11802](../../api/prisma/schema.prisma#L11802)) — 19 CalendarEvent — review meeting.
- `ChannelCall.calendar_event_id` ([12](./12-messaging-team-communication.md), [L15219](../../api/prisma/schema.prisma#L15219)) — 19 CalendarEvent when scheduled as a meeting; id only.
- `SlaPolicy.calendar_id` ([13](./13-customer-support-communication-hub.md), [L16088](../../api/prisma/schema.prisma#L16088)) — 19 Calendar id used for holidays when business hours apply; id only.
- `TimeEntry.calendar_event_id` ([18](./18-time-tracking.md), [L20540](../../api/prisma/schema.prisma#L20540)) — Calendar event (19) this entry was captured from; id only.
- `TimeSuggestion.calendar_event_id` ([18](./18-time-tracking.md), [L20753](../../api/prisma/schema.prisma#L20753)) — Calendar event (19) the suggestion came from; id only.
- `AutomationApprovalPolicy.delegate_when_out_of_office` ([20](./20-automation-engine.md), [L22908](../../api/prisma/schema.prisma#L22908)) — Route to the next approver of the policy while one is on leave (10) or has an out-of-office event (19).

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
> **Schema:** `Calendar` ([calendars](../../api/prisma/schema.prisma#L21302)) · enum `CalendarKind` ([L21032](../../api/prisma/schema.prisma#L21032))
<!-- schema-section:end -->

### Event

A scheduled item with start, end, time zone, attendees, location or meeting link, description, visibility and related records.

### Calendar Source

What can show on a member's calendar comes from a registry of calendar sources (`api/src/modules/calendar/sources/`). Each source has a key, a group and a lister scoped by the source module's permissions:

* **events** (always on): calendar events.
* **reminders** (always on, cannot be disabled because they make the member busy for 15 minutes): standalone reminders (events of the system type `reminder`), message reminders (12 `MessageReminder`), CRM calls and follow-ups (02 `CrmActivity` CALL / FOLLOW_UP / REMINDER owned by the member).
* **dates** (optional, chosen in Calendar settings, stored in `CalendarPreference.calendar_sources`): project milestones and handovers (05), my task due dates (06), approved leave and company holidays (10), ticket due times (07), contract dates and reviews (04), invoice and bill due dates (08, 09), access reviews (01). CRM follow-ups are CRM activities (02), not a date source. Read only; editing means editing the source record.

A source may also be syncable to Google / Microsoft (§7): today events and the reminders group. New sources join the registry without schema changes.

### Calendar

A named collection of events: personal, team, project, customer, branch, resource (meeting room), or external (synced).

### Availability

Free/busy state derived from events, working hours (01 §121), holidays (01 §122) and leave (10).

## 3. Event Model

<!-- schema-section:start -->
> **Schema:** `CalendarConferencingAccount` ([calendar_conferencing_accounts](../../api/prisma/schema.prisma#L22075)) · `CalendarEvent` ([calendar_events](../../api/prisma/schema.prisma#L21425)): `guests_can_see_guests` · `CalendarEventAttachment` ([calendar_event_attachments](../../api/prisma/schema.prisma#L21643)): `document_id` · `CalendarEventAttendee` ([calendar_event_attendees](../../api/prisma/schema.prisma#L21532)) · `CalendarEventLink` ([calendar_event_links](../../api/prisma/schema.prisma#L21625)) · `CalendarEventReminder` ([calendar_event_reminders](../../api/prisma/schema.prisma#L21602)) · enum `CalendarAttendeeKind` ([L21083](../../api/prisma/schema.prisma#L21083)) · enum `CalendarAttendeeResponse` ([L21098](../../api/prisma/schema.prisma#L21098)) · enum `CalendarAttendeeRole` ([L21091](../../api/prisma/schema.prisma#L21091)) · enum `CalendarEventSource` ([L21075](../../api/prisma/schema.prisma#L21075)) · enum `CalendarEventStatus` ([L21060](../../api/prisma/schema.prisma#L21060)) · enum `CalendarEventVisibility` ([L21067](../../api/prisma/schema.prisma#L21067)) · enum `ConferencingAccountStatus` ([L21218](../../api/prisma/schema.prisma#L21218)) · enum `ConferencingProvider` ([L21210](../../api/prisma/schema.prisma#L21210))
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
> **Schema:** `CalendarEvent` ([calendar_events](../../api/prisma/schema.prisma#L21425)): `auto_decline_invitations`, `auto_reply_message` · `CalendarEventType` ([calendar_event_types](../../api/prisma/schema.prisma#L21228))
<!-- schema-section:end -->

Configurable, for example: meeting, customer meeting, kickoff, review, interview, deadline, out of office, focus time, booking.

CRM meetings (02 §15) are Calendar events of type customer meeting linked to CRM records. CRM stores outcome notes and follow-ups on its records; the event itself lives here.

Out-of-office events can reply and decline for the organizer: `auto_reply_message` is used as the decline comment and `auto_decline_invitations` declines new invitations while the event runs.

## 5. Views

<!-- schema-section:start -->
> **Schema:** `Calendar` ([calendars](../../api/prisma/schema.prisma#L21302)) · `CalendarPreference` ([calendar_preferences](../../api/prisma/schema.prisma#L21263)): `calendar_sources`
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
> **Schema:** `BookingLink` ([booking_links](../../api/prisma/schema.prisma#L21734)) · `BookingLinkHost` ([booking_link_hosts](../../api/prisma/schema.prisma#L21813)) · `BookingLinkStatsDaily` ([booking_link_stats_daily](../../api/prisma/schema.prisma#L21899)) · `CalendarAvailabilityOverride` ([calendar_availability_overrides](../../api/prisma/schema.prisma#L21713)) · `CalendarAvailabilityRule` ([calendar_availability_rules](../../api/prisma/schema.prisma#L21696)) · `CalendarAvailabilitySchedule` ([calendar_availability_schedules](../../api/prisma/schema.prisma#L21668)) · `CalendarBooking` ([calendar_bookings](../../api/prisma/schema.prisma#L21833)) · `CalendarEventResource` ([calendar_event_resources](../../api/prisma/schema.prisma#L21578)) · `CalendarResource` ([calendar_resources](../../api/prisma/schema.prisma#L21384)) · enum `BookingHostAssignment` ([L21136](../../api/prisma/schema.prisma#L21136)) · enum `BookingLinkAudience` ([L21143](../../api/prisma/schema.prisma#L21143)) · enum `BookingLinkStatus` ([L21128](../../api/prisma/schema.prisma#L21128)) · enum `CalendarAvailabilityOverrideKind` ([L21122](../../api/prisma/schema.prisma#L21122)) · enum `CalendarBookingSource` ([L21160](../../api/prisma/schema.prisma#L21160)) · enum `CalendarBookingStatus` ([L21150](../../api/prisma/schema.prisma#L21150)) · enum `CalendarResourceBookingStatus` ([L21106](../../api/prisma/schema.prisma#L21106)) · enum `CalendarResourceKind` ([L21044](../../api/prisma/schema.prisma#L21044))
<!-- schema-section:end -->

* Free/busy lookup across attendees respecting working hours, branch holidays and leave
* Suggested slots
* Booking links for customers to self-schedule with selected Members (used by 02 and 13)
* Resource booking (rooms, equipment)
* Conflict warnings
* Booking links keep daily counters (`BookingLinkStatsDaily`: page views, slot selections, bookings, sources) and no per-visitor rows. Slots are not held while the invitee fills the form: the slot is re-checked on submit and a conflict returns 409 with fresh slots.

## 7. External Sync

<!-- schema-section:start -->
> **Schema:** `Calendar` ([calendars](../../api/prisma/schema.prisma#L21302)): `feed_token` · `CalendarConnection` ([calendar_connections](../../api/prisma/schema.prisma#L21929)) · `CalendarConnectionCalendar` ([calendar_connection_calendars](../../api/prisma/schema.prisma#L21975)) · `CalendarEventSyncMapping` ([calendar_event_sync_mappings](../../api/prisma/schema.prisma#L22014)) · `CalendarShare` ([calendar_shares](../../api/prisma/schema.prisma#L21360)) · `CalendarSyncRun` ([calendar_sync_runs](../../api/prisma/schema.prisma#L22048)) · enum `CalendarConnectionStatus` ([L21174](../../api/prisma/schema.prisma#L21174)) · enum `CalendarProvider` ([L21168](../../api/prisma/schema.prisma#L21168)) · enum `CalendarShareRole` ([L21052](../../api/prisma/schema.prisma#L21052)) · enum `CalendarSyncDirection` ([L21183](../../api/prisma/schema.prisma#L21183)) · enum `CalendarSyncMappingStatus` ([L21190](../../api/prisma/schema.prisma#L21190)) · enum `CalendarSyncRunStatus` ([L21202](../../api/prisma/schema.prisma#L21202))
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
> **Schema:** `BookingLink` ([booking_links](../../api/prisma/schema.prisma#L21734)) · `CalendarBooking` ([calendar_bookings](../../api/prisma/schema.prisma#L21833)) · enum `CalendarEventVisibility` ([L21067](../../api/prisma/schema.prisma#L21067))
<!-- schema-section:end -->

Customer-visible events (meetings, approval deadlines, milestone dates marked visible in 05) appear in the portal calendar. Internal events are never exposed.

## 9. Notifications

<!-- schema-section:start -->
> **Schema:** `CalendarConnection` ([calendar_connections](../../api/prisma/schema.prisma#L21929)): `sync_reminders` · `CalendarEvent` ([calendar_events](../../api/prisma/schema.prisma#L21425)): `guests_can_see_guests` · `CalendarEventAttendee` ([calendar_event_attendees](../../api/prisma/schema.prisma#L21532)): `proposed_starts_at` · `CalendarEventReminder` ([calendar_event_reminders](../../api/prisma/schema.prisma#L21602)) · `CalendarPreference` ([calendar_preferences](../../api/prisma/schema.prisma#L21263)) · enum `CalendarReminderMethod` ([L21114](../../api/prisma/schema.prisma#L21114))
<!-- schema-section:end -->

Invitations, responses, updates, cancellations and reminders are emitted as events to 14. Reminder timing is a user preference.

Attendees can propose a new time (`proposed_starts_at`, `proposed_ends_at`, comment on `CalendarEventAttendee`); the organizer accepts, which reschedules the event and re-sends invitations, or dismisses it. `guests_can_see_guests` controls whether non-organizers see the guest list.

## 10. Permissions

<!-- schema-section:start -->
> **Schema:** `CalendarConnection` ([calendar_connections](../../api/prisma/schema.prisma#L21929)) · `CalendarShare` ([calendar_shares](../../api/prisma/schema.prisma#L21360)) · enum `CalendarShareRole` ([L21052](../../api/prisma/schema.prisma#L21052)) — other modules: `Permission` ([permissions](../../api/prisma/schema.prisma#L1821)) ([01](./01-users-organizations-permissions.md))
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
> **Schema:** `CalendarShare` ([calendar_shares](../../api/prisma/schema.prisma#L21360)) — other modules: `AuditEvent` ([audit_events](../../api/prisma/schema.prisma#L2917)) ([01](./01-users-organizations-permissions.md))
<!-- schema-section:end -->

Audit event creation, changes to attendees, cancellation, sync overwrites and calendar sharing.

## 12. API & Webhooks

<!-- schema-section:start -->
> **Schema:** `BookingLinkStatsDaily` ([booking_link_stats_daily](../../api/prisma/schema.prisma#L21899)) · `CalendarBooking` ([calendar_bookings](../../api/prisma/schema.prisma#L21833)) — other modules: `OutboundWebhook` ([outbound_webhooks](../../api/prisma/schema.prisma#L23157)) ([20](./20-automation-engine.md))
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
