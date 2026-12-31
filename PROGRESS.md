# Logiqdev OS — implementation progress

Shared hand-off file for every agent working on the full-stack build. **Read this first, update it before you stop.**
Keep entries short: what exists, where it lives, what is left. Newest notes go at the top of "Log".

Goal: implement the production app from `docs/features/*`, `api/prisma/schema.prisma`, `app/mockups/**`,
`DESIGN.MD` and the rules in `AGENTS.md` / `.cursor/rules/*`, then test in Chrome and fix UI, function and responsiveness issues.
Missing functionality may be added to DB, API and UI.

## How to run

| What | Command | Notes |
| -- | -- | -- |
| API | `cd api && npm run start:staging` | SWC watch build (fast). Port 3000. Swagger at `/api`. Uses `.env.staging` (remote Postgres + Redis). If the port is stuck after a crash, kill the process that owns :3000. |
| API (many agents editing) | `bash api/scripts/dev-forever.sh` | `nest --watch` never settles while many files change on Windows. This loop rebuilds once `src/` is quiet for 6s, restarts the API, and revives it if it dies. Currently used by the coordinator. |
| API typecheck | `cd api && npm run typecheck` | Serialized with `scripts/heavy-lock.mjs` (one heavy job at a time on the machine, with `openapi:generate` and the app typecheck): run ONLY this, never plain tsc. SWC does not typecheck; run this before you finish (~1–2 min, longer when queued). See AGENTS.md "Shared machine". |
| App | `cd app && npm run dev` | Vite on 5173, `VITE_API_URL=http://localhost:3000` in `app/.env`. |
| App typecheck | `cd app && npm run typecheck` | Same lock as the API typecheck. |
| Migrate | `cd api && npx dotenv run -f .env.staging -- npx prisma migrate dev --name <name>` | Then `npx prisma generate` and `node docs/scripts/sync-feature-schema-refs.mjs`. |
| Seed | `cd api && npx dotenv run -f .env.staging -- npx prisma db seed` | Idempotent. Slow over the remote link (~5–10 min). |

Test accounts (staging, test data only):
- `petrosrodinos@gmail.com` / same as the email — the user's own account, org "Petros Studio": OpenAI + Resend (send-only key) connected through Integrations; seeded with `scripts/demo-data.mjs` + `scripts/demo-data-extra.mjs` (colleagues `kim|jonas|sofia|marco|elena|nikos|laura@demo.logiqdev.test`, password `Password123!`). Notifications there are in-app only (email would try fake addresses through the live Resend).
- `owner@logiqdev.test` / `Password123!` — owner of org "Logiqdev" (all permissions, demo data from `scripts/demo-data.mjs`).
- `portal.customer@logiqdev.test` / `PortalTest-2026!` — customer portal user of Helios Energy (open `/portal`).
- `sam.signup@logiqdev.test` / `SignupTest-2026!` — owner of a fresh, nearly empty org "Sweep Studio" (sign-up flow test).
- `scoped.dev@logiqdev.test` / `ScopedDev-2026!` — Developer limited to the WEB team (TEAM scope audit).
- `branch.manager@logiqdev.test` / `BranchMgr-2026!` — Sales Manager limited to branch "Headquarters" (BRANCH scope audit).
- `branch.admin@logiqdev.test` / `BranchAdmin-2026!` — Admin limited to branch "Headquarters" (BRANCH scope audit).
Get a token: `curl -s -X POST localhost:3000/auth/email/login -H 'content-type: application/json' -d '{"email":"owner@logiqdev.test","password":"Password123!"}'`.

DB facts: staging DB was wiped and rebuilt from the repo migrations on 2026-11-11 (user approved).
`prisma migrate reset` fails on this server (`max_locks_per_transaction`); wipe with a batched drop script instead (ask the user first).

## Architecture (keep consistent)

### API (`api/src`)
- **Platform services** (global, no import needed) in `shared/platform.module.ts`: `AuthorizationService`, `CredentialsService`,
  `AuditService`, `EventsService`, `McpRegistry`, `PrismaService`, guards.
- **Auth context**: `JwtGuard` accepts a user JWT or an API key (`lqk_…`, `Authorization: Bearer` or `X-Api-Key`).
  `PermissionsGuard` builds the `OrgContext` (`@CurrentOrg() ctx`): org from `X-Organization-Id` (users) or from the key.
  Decorators: `@RequirePermission(...keys)` (all), `@RequireAnyPermission(...)`, `@RequireOrgMember()` (self-service), `@Public()`.
  No decorator on an org endpoint = 403 (default deny).
- **Authorization**: `ctx.can(key)`, `ctx.scopeOf(key)` → `{organization, branch_ids, team_ids, project_ids, customer_ids, resource_ids}`;
  `authorization.inScope(ctx, key, record)`; `authorization.invalidate(orgId)` after any role/assignment/grant/module/membership change.
  Role templates (org_id null) are assigned directly; org custom roles live in `roles` with the org id.
- **Audit**: `audit.record(ctx, 'event.type', { resource_type, resource_id, branch_id, metadata: { before, after } })` on every write.
  Event types live in `shared/constants/audit-event-types.ts` (module 01); other modules may use their own `<resource>.<action>` strings.
- **Events**: `events.publish(ctx, { event_key: 'crm.deal.stage_changed', module, entity_type, entity_id, payload, activity: { summary, ... } })`
  writes `PlatformEvent` (+ `ActivityEvent` when `activity` is given) and emits on `events.bus` ('event') for automation/notifications.
- **MCP**: `POST /mcp` (JSON-RPC: initialize, tools/list, tools/call). Register tools in a `<feature>.mcp.ts` provider (`OnModuleInit`)
  with the same service methods and zod schemas as REST. Name `<module>_<resource>_<action>`. `sensitive: true` for deletes/sends/money/approvals.
- **Lists**: zod query schema extending `BaseListQuerySchema`; return `paginate(items, total, query)` → `{ data, pagination }`.
- **Register a module**: add one import + one line in `api/src/modules/feature-modules.ts`.
- **REFERENCE MODULE**: `api/src/modules/admin/teams/*` (dto, query schema, service with scope + audit + events, controller, mcp, module). Copy it.

### App (`app/src`)
- Rules: `.cursor/rules/app-shadcn-code-structure-and-best-practices.mdc`, `app/AGENTS.md` (shadcn only, never `<select>`).
- **Features are data-only**: `features/<area>/<resource>/{interfaces,services,hooks,validation-schemas}`. UI lives in `pages/<area>/**`.
- **Enum labels** only in `config/constants/dropdowns/<area>/*.options.ts` + `getDropdownOptionLabel()` from `lib/dropdown-option-label.utils.ts`.
- **API routes**: `config/api/modules/<area>.routes.ts`, added to `config/api/routes.ts` (one import + one key).
- **Routing**: each area has `pages/<area>/routes.tsx` (default export with nested `<Routes>`, lazy-loaded by `routes/module-routes.tsx`).
  Public/customer routes (portal, signing pages, booking pages) go in `routes/public-routes.tsx`.
- **Navigation**: one file per app in `config/apps/modules/<app>.app.ts` (rail entry, context panel nav with per-item permissions, "New" action).
- **Session & permissions**: `useSession()`, `usePermissions()` / `usePermission(key)`, `<Can permission|anyOf|allOf>`, `<RequirePermission>` route gate.
- **Shared UI**: `components/ui/page.tsx` (Page, PageHeader, Section, KeyValueList), `data-table.tsx` (DataTable, TableToolbar),
  `states.tsx` (EmptyState, ErrorState, NoAccessState, ListSkeleton, PageSkeleton), `stat-card.tsx`, `badge.tsx` (variants info/success/warning/danger/violet/neutral),
  `confirmation-dialog.tsx`, `hooks/use-list-params.ts` (URL-synced page/search/filters), `lib/format.ts` (dates, money, minutes, names), `lib/api-error.ts`.
- **Theme**: semantic tokens only (`bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-info-soft text-info`, …). Never hard-code colors. Check light + dark.
- **Responsive**: rail hidden < md (sheet nav), context panel → sheet < lg. Pages must work at 375px: stack toolbars, `hideBelow` on table columns, no horizontal page scroll.
- **REFERENCE PAGE**: `pages/admin/pages/teams/*` + `features/admin/teams/*` (list with URL filters, form dialog, row actions, confirm dialog, toasts).

### Mutations, autosave and feedback (Linear-style — every screen)
- **No success toasts, ever.** The UI itself shows the result. Every failed mutation is toasted ONCE by the global
  `MutationCache` in `components/providers/query-provider.tsx`; components must not toast errors themselves. Give the
  title with `meta: { errorTitle: "Could not update deal" }`; use `meta: { errorToast: false }` when the error is shown
  inline (form field errors, `<SaveStatus />`). Partial failures of bulk actions may toast as destructive.
- **Optimistic updates** (`lib/query/optimistic.ts`): `useEntityUpdate({ root, mutationFn })` patches the entity by id
  in every cached list/detail under `root` at once (`mutate({ id, ...body, optimistic: { status: pickedStatus } })` —
  `optimistic` holds display objects for id fields and is never sent), rolls back on failure and refreshes on settle.
  `useEntityRemove` for archive/delete, `useOptimisticMutation({ roots, apply })` + `patchEntity` / `insertEntity` /
  `removeEntity` for anything else (reorder, toggles, nested items).
- **Autosave** (`hooks/use-autosave.ts`): detail pages and settings save as you edit — no Save buttons. Titles/names:
  `<InlineText>` (blur/Enter saves, Esc reverts); descriptions/notes: `<MarkdownField>` or `<InlineTextarea>`;
  selects/switches/date pickers: save on change through an optimistic mutation; settings forms (react-hook-form):
  `useFormAutosave(form, (v) => mutation.mutateAsync(v))` + `<SaveStatus state={…} />` in the header (invalid fields
  keep inline errors and are not sent). Creation flows (new X dialogs/pages) keep an explicit Create button.
- More helpers: `appendEntity(qc, root, temp, field?)` + `tempId()` / `isTempId()` for rows added at the end (comments,
  checklist items, messages — show "Sending…", keep failed ones with Retry); `patchEntity` also patches arrays inside a
  detail object (grants, items…). Copy actions use `<CopyButton>` / `useCopyFeedback()` from `components/ui/copy-button`
  (shows "Copied", never a toast). Edit dialogs: autosave while open, primary button "Done" (flushes, then closes).
- Server side: docs pages and help articles merge consecutive saves by the same editor within 10 minutes into one history
  version (the page version number still advances, so 409 conflict detection is unchanged).
- Reference implementation: Tasks (`features/tasks/hooks/use-tasks.ts`, `pages/tasks/components/task-detail-view.tsx`).

### Notifications payload contract (14 fan-out)

Any module gets in-app notifications for free by publishing an event with these payload fields (`api/src/modules/notifications/notifications.fanout.ts`).
Include a field only when that person should be told (e.g. send `owner_membership_id` only when ownership is newly given). The actor is never notified;
one notification per person per event (strongest reason wins, in this order):

| Payload field | Category | Default title |
| -- | -- | -- |
| `mentioned_membership_ids: string[]` | MENTION | "X mentioned you in <label>" |
| `approver_membership_ids: string[]` | APPROVAL (shows under "Waiting on you") | "X requested your approval: <label>" |
| `assignee_membership_id` / `assignee_membership_ids` | ASSIGNMENT on assigning events (key ends in `.created`, `.assigned`, `.reassigned`, `.owner_changed`, `.reviewer_changed`, `.handed_over`, `.started`, `.member.added`); STATUS_CHANGE on any other event | "X assigned <label> to you" / "X <activity.summary>" |
| `owner_membership_id` | same as assignees | same |
| `attendee_membership_ids: string[]` | INVITATION | "X invited you to <label>" |
| `watcher_membership_ids: string[]` | STATUS_CHANGE | `activity.summary` |
| `recipient_membership_ids: string[]` | `notification_category` ?? GENERAL | `activity.summary` |

Optional: `notify: false` (publish without notifying anyone, e.g. a deal stage change that `crm.deal.won` already announces), `link` (in-app path opened on click, e.g. `/tasks/WEB-142`), `notification_title`, `notification_body`, `notification_priority` (LOW/NORMAL/IMPORTANT/CRITICAL),
`entity_label` (else `activity.entity_label`), `project_id` / `company_id`. Pass `entity_type` + `entity_id` on the event so record mutes work.
Or call `NotificationsService.notify(ctx, { recipient_membership_ids, event_key, module, title, body, link, category, priority, requires_action, actions, entity_type, entity_id, entity_label, idempotency_key })`
(import `NotificationsModule`). Event types register themselves in the catalog on first use. Never put PRIVATE content in `activity` (the org feed shows it).

## Known pitfalls

- **Prisma: `{}` inside `OR` matches nothing** (verified on this Prisma 7 client: `OR: [{}]` → 0 rows). Scope helpers that
  return `{}` for organization-wide scope are safe when spread into a where object, but NOT inside `OR: [...]`. When
  combining "scope OR own records", return a real condition (e.g. `{ organization_id: ctx.organization_id }`) or skip
  the `OR` for organization-wide scope. Owner-level list totals were audited against DB counts for 30 list endpoints
  on 2026-11-11 (all match). Team scope (WEB Developer) and branch scope (CRM companies/deals/leads, projects,
  support tickets, invoices: own branch visible, other branch hidden from lists and 404 on direct GET) verified 2026-11-12.
- **API `strictNullChecks` is off**: `if (!res.available)` does NOT narrow a `{ available: true } | { available: false }`
  union; use `res.available === false`. zod v4: `z.record(z.string(), z.string())` (two arguments).
- **Shared git index**: parallel agents must commit with explicit pathspecs (`git commit -m … -- <paths>`), never a bare
  `git commit` or `--amend` (a race swapped two commit messages: 07082d5 / 7f16f8c — contents are correct).
- **Typecheck memory**: the API tsc needs ~5 GB (`scripts/typecheck.sh` sets 6 GB; at 4 GB it aborted with exit 134
  and printed nothing).

## Schema change requests

Parallel agents must NOT run migrations (shared DB). If a feature truly needs a schema change, add a line here
(`module — model/field — why`) and work around it with existing fields until the coordinator applies it.

- (none yet)
- ⏳ PENDING (hand-written migration `20261112120000_user_auth_method_secret_ciphertext`, not applied; run `prisma migrate deploy` + `prisma generate`) 01 — `UserAuthMethod.secret_ciphertext String?` (TOTP seed must be decryptable, so it is secret-boxed, not hashed). Until generated, `secret_ciphertext` in `auth/mfa/mfa.service.ts` does not typecheck.
- ⏳ PENDING (hand-written migration `20261112140000_web_push_keys_and_notification_retention`, not applied; run `prisma migrate deploy` + `prisma generate`) 14 — new `PlatformWebPushKey` (deployment VAPID key pair, private key secret-boxed) and `NotificationOrgSettings.retention_days @default(365)`. Until generated, `prisma.platformWebPushKey` does not typecheck (only `notifications/push/web-push-keys.service.ts`).
- ✅ APPLIED (migration 20261112020000) 06 — `Release.notes_published_at DateTime?` (+ `notes_published_by_membership_id`) — release notes have no draft/published state; today "publish" saves `notes` and is recorded only as the `release.notes_published` audit event.
- ✅ APPLIED (migration 20261112020000; `Proposal.public_token_hash` dropped, `issueAccessToken`/`revokeAccessTokens` in proposals utils) 03/07 — per-recipient proposal access tokens (e.g. `ProposalAccessToken { proposal_id, token_hash, contact_id?, portal_membership_id?, expires_at }`) — `Proposal.public_token_hash` is single, so opening a proposal from the portal rotates it and the emailed link stops working.
- ✅ APPLIED (migration 20261111220000) 03 — `ProposalComment.author_name String?` — customers commenting on the public link are not always the CRM contact; today a non-matching name is prefixed into `body`.
- ✅ DONE (code; column already existed) 04 — store drawn signatures as a Document (17) in `Signer.signature_document_id`; until Documents storage is wired the PNG data URL lives in the `SignatureEvent` payload (SIGNED).
- ✅ APPLIED (migration 20261111220000) 06 — `Task @@unique([organization_id, number])` → `@@unique([team_id, number])` (+ per-team counter) — Linear numbers per team (WEB-1, APP-1). Today numbers are org-wide (NumberSequence `task`/`TASK`), so identifiers read WEB-12, APP-13. Workaround works; change only if per-team numbering is wanted.

## Status by area

Legend: ✅ done · 🟡 partial · ⬜ not started

| # | Area | API | App | Owner / notes |
| -- | -- | -- | -- | -- |
| — | DB: migrations + seed on staging | ✅ | — | |
| F | Foundation: auth+orgs, authz, audit, events, MCP, API keys, shell, theme, auth pages | ✅ | ✅ | coordinator |
| 01 | Admin + personal settings | ✅ | ✅ | Typechecked only — needs a live curl + Chrome pass. 2026-11-12 added (API `modules/admin/{sessions,security,domains,sso,delegations,access-reviews,retention}`, app `/admin/...`): **sessions** (list/revoke/revoke-all via `markSessionRevoked`); **security policy** (`/security-policy`; enforced: password rules on invite sign-up/change/reset, session lifetime + IP allow-list when issuing sessions, `password_change_required` on login, invitation policy + allowed domains in invitations; allowed countries enforced at sign-in via offline IP lookup `@ip-location-db/geo-whois-asn-country`, 2026-12-31); **domains** (DNS TXT `_logiq-verify.<domain>` via `node:dns/promises`); **SSO** (SAML/OIDC settings, client secret via secret-box, group mappings; no handshake, status "configured · not tested", never enabled); **delegations** honoured in `AuthorizationService.compute` (`delegatedSources`, `NON_DELEGABLE_PERMISSIONS`, `baseEffectiveFor`; minute job syncs status + invalidates); **access reviews** (start snapshot, reviewer strategies, decide, apply through Members/Permissions services, complete; MODIFIED changes in `access_snapshot.requested_changes`); **retention** (per class, legal hold, run now, daily 03:00 job; audit ARCHIVE = keep in place); **portal users** = `/admin/portal-users` renders the Client portal users page. MCP tools for each. **MFA + idle timeout + webhooks (2026-11-12, typecheck only, not run live):** TOTP (RFC 6238 on node:crypto, `auth/mfa/totp.utils.ts`; seed secret-boxed in new `UserAuthMethod.secret_ciphertext`, 10 recovery codes = RECOVERY_CODES rows with sha256), `/auth/mfa` (status, `totp/setup|confirm`, `recovery-codes`, `disable`), two-step login (`/auth/email/login` → `{ mfa_required, mfa_token }` 5-min JWT → `@Public POST /auth/mfa/verify`), rate limits (`AuthRateLimitService`, Redis + memory fallback: login, register, forgot/reset, MFA), policy enforcement via shared `MfaRequirementService` (ALL / ADMIN = holds a key in `MFA_ADMIN_PERMISSION_KEYS` / SENSITIVE = holds any `is_sensitive` key / PORTAL) — `PermissionsGuard` + `PortalGuard` answer 403 `mfa_enrollment_required` until enrolled, `/auth/me.mfa`, app gate → `/mfa-setup` (outside the shell), `/settings/security`; admin reset `POST /members/:id/mfa/reset` (+ MCP `users_members_mfa_reset`, sensitive; member notified) on the member profile tab. Idle timeout in `CredentialsService.sessionState` (throttled `last_activity_at`, 401 `session_idle_timeout`, session revoked `idle_timeout`; app sends `X-Client-Active: 0` for background requests → sign-in shows "signed out for inactivity"). Webhooks admin `/admin/webhooks` + `/admin/webhooks/:id` on the existing 20 Automation outbound webhook API (event picker from `/automation/triggers`, now also allowed with `automation.webhooks.read`) + 9 MCP tools `automation_webhooks_*`/`automation_webhook_deliveries_*`. Left: SSO login handshake + SCIM, trusted devices (UserDevice skip-MFA), step-up MFA for secrets, reviewer reminders, spec "Permissions" sections not updated. Note: commit 07082d5 carries the wrong message (it is the Admin security-policy commit, made during a commit race; 3372e15 restored the reminder files it dropped). |
| 00/14/19 | Home, Notifications, Calendar | ✅ | ✅ | `api/src/modules/notifications` (inbox, preferences, activity, announcements, **event-bus fan-out**, `NotificationsService.notify()`), `api/src/modules/calendar` (events + RRULE expansion, calendars/sharing, event types, prefs, availability/free-busy/suggest, resources, booking links, bookings, public `/public/booking-links/*`, reminders job). App `pages/home`, `pages/notifications`, `pages/calendar`, public `/book/:orgSlug/:slug`, rail unread badge (30s poll). Typechecked; notifications API curl-tested before the servers stopped, calendar API not yet run live. **2026-11-12 (typecheck only, not run live):** email delivery (`notifications/delivery/*`: NotificationDelivery per channel → CommMessage kind NOTIFICATION via `CommDispatchService` + org's own Resend; no provider → SKIPPED `CHANNEL_NOT_AVAILABLE`; quiet hours hold; HOURLY/DAILY/WEEKLY NotificationDigest; 30s tick sends due rows, syncs from 11, sends digests), delivery rules (suppress/dedup/throttle/coalesce, in-app + email), admin API `/notification-event-types|templates|defaults|delivery-rules|deliveries|events|digests|settings` + 7 MCP tools, admin screens `/notifications/admin/{events,templates,defaults,rules,log,settings}`, announcement audience picker (`GET /announcements/audience-options`, shared `components/ui/multi-picker.tsx`); calendar: rooms picker in the event form, edit one occurrence (`POST /calendar/events/:id/occurrences` → exception row + EXDATE), iCal feed (`POST/DELETE /calendar/calendars/:id/feed`, hashed token, public `GET /calendar/feed/:token.ics`), projected milestones / my task due dates / approved leave (`GET /calendar/projected`, toggles in the Calendars popover, saved in `projected_modules`). **2026-11-12 follow-up (typecheck only, not run live):** SMS channel (org's own Twilio via 11 `CommDispatchService`, opt-in `sms_enabled` + `User.phone` — phone added to `/settings/profile` + `PATCH /auth/me`; held in quiet hours; `CHANNEL_NOT_AVAILABLE` / `NO_ADDRESS` skips), Web Push (`notifications/push/*`: deployment VAPID keys generated on first use, `web-push` package, `/notifications/devices` (+`push-config`, `:id/test`), 404/410 subscriptions deleted, 5 failures disable; push mirrors the inbox, skipped in quiet hours; `app/public/sw.js`, `lib/web-push.ts`, "Enable browser notifications" in preferences, `/notifications/preferences/devices`), SMS/Push in org settings + preference matrix, nightly retention purge (03:30, read/archived non-mandatory older than `retention_days`, default 365), `notification.created/delivered/failed/read` on the bus when `webhook_events_enabled` (+ trigger catalog), own digest history (`GET /notifications/digests`, MCP `notifications_digests_list`). Needs the pending migration. Left: NotificationKeyword screen, desktop/mobile (APNs/FCM) push, portal SMS, SMS phone verification, external calendar sync + conferencing, live curl + Chrome pass. |
| 02 | CRM | ✅ | ✅ | `api/src/modules/crm` (CrmModule: companies, contacts, leads+convert, deals+board/stage/won/lost/line items, pipelines, activities, notes, settings, dashboard, forecast, platform tags + saved views; `GET /crm/companies/lookup`, `/crm/contacts/lookup`, `/crm/members`). App `pages/crm`. 2026-11-12 added (typecheck only, not run live): **custom fields** (`/custom-fields`, `/custom-field-groups`; values as `custom_fields {key: value}` on every create/update, `cf_key`/`cf_value` list filter, `cf_<key>` export columns; other modules can reuse `CrmCustomFieldValuesService` (exported) for their own entity types), **saved views UI** (views menu + column chooser on the 4 lists, `sv`/`hide` URL params), **targets** (`/crm/targets`, dashboard panel), **lead assignment + scoring rules** (`/crm/assignment-rules`, `/crm/scoring-rules`, applied in `CrmLeadsService.create/update` and imports), **CSV import** (`/crm/imports/*`, file in StorageService at `org/<org>/crm-imports/<jobId>.csv`, background run in-process via setImmediate, rollback), **duplicates + merge** (`/crm/duplicates`, `/crm/merge`; FK list in `crm/merge/merge.config.ts` — add new relations to CRM records there), **bulk actions** (`POST /crm/bulk`), **reports** (`/crm/reports/:report` + CSV). No new permission keys (all existed). Left: scheduled report e-mails (CrmReportSchedule), dashboard layouts per role (CrmDashboardLayout), role-based custom-field visibility, reference custom field types (team/company/contact/deal), import jobs stuck in IMPORTING after an API restart are not resumed, import file is not stored as a Document (17) so `document_id` stays null. |
| 03/04 | Proposals, Contracts | ✅ | ✅ | Follow-up 2026-11-12 (agent 03/04): PDFs (proposal versions, signed contract + certificate, invoices; `modules/pdf`, pdf-lib), expiry/signing reminder crons via 11 Communications, `/proposals/tracking` + engagement beacon, `/contracts/analytics`, AI proposal drafts + AI contract review / obligation extraction (BYOK), SMS signing codes (Twilio BYOK, email fallback). Typecheck clean; not run live. Left: AI improve/review of proposal sections (ProposalAiFinding), risk recompute without AI, PDF channel in the send dialog UI, portal accept/sign inside the portal, Chrome pass |
| 05/06 | Projects, Tasks | ✅ | ✅ | `api/src/modules/projects` (projects CRUD + lifecycle complete/reopen/archive, members, favorites, portfolio KPIs, cross-project milestones/RAID/workload, children: milestones, workstreams, deliverables (+submit/review, accept on behalf), risks, issues, decisions, dependencies, status updates (+publish → health), change requests (+decide), allocations; types/statuses/templates with lazy defaults + create-from-template; `GET /projects/lookup`, `/projects/people`). `api/src/modules/tasks` (tasks with atomic `<KEY>-<n>` numbering, board/move with fractional rank, bulk, comments internal/customer, checklist, links, watchers, attachments (metadata → Document), activity, workload, `GET /tasks/lookup`, `/tasks/people`; per-team workflows, types, labels; cycles + burndown + complete/carry-over; releases + deployments). App `pages/projects`, `pages/tasks` (quick create on "c"). Follow-up (agent 05/06, 2026-11-12, typechecked; not yet run live): **timeline/Gantt** `GET /projects/timeline` + `/projects/:id/timeline` → `/projects/timeline` + project Timeline tab (shared `pages/projects/components/gantt/*`: pointer drag/resize, keyboard arrows + Enter/Esc, "Change dates" dialog, dependency connectors, list by month < md; writes go through the owning PATCH endpoints); **governance** `/projects/:id/{gates (+decide/reopen), reviews (+actions → task), checklists (+items, item → task), handovers (+accept, ownership transfer), closeout (+close)}` → "Gates & reviews" + "Closeout" tabs; completion now also blocks on open required checklist items (`ProjectsService.completionBlockers`); **saved views** for tasks (SavedView TASK via the CRM `SavedViewsMenu`, `?sv=` URLs) listed in the Tasks context panel through the new `AppDefinition.navExtra`; **reports** `GET /tasks/reports` → `/tasks/reports` (throughput, created vs completed, lead/cycle time, by assignee/label/priority, cycle burn-up); **AI (BYOK via `OrgAiService`)** `POST /projects/:id/status-updates/draft` (unpublished `is_ai_generated` draft, facts fallback) and `POST /releases/:id/notes/draft|publish`. MCP added: `projects_timeline_read`, `projects_project_timeline_read`, `projects_gates_list|create|decide`, `projects_reviews_list|create`, `projects_checklists_list`, `projects_checklist_items_update`, `projects_handovers_create`, `projects_closeout_read|close`, `projects_status_updates_draft`, `tasks_reports_read`, `tasks_releases_notes_draft|publish`. Left: live curl + Chrome pass (drag on the Gantt not automatable), per-team task timeline/calendar (`/tasks/teams/:slug/timeline`), customer-approver gates from the portal, escalations UI, spec "Permissions/API" sections not yet updated. |
| 08/09 | Billing, Income & expenses | ✅ | ✅ | API `modules/billing` (`/finance/*`, `/webhooks/payments/:id`), `modules/ledger` (`/ledger/*`), shared `modules/finance-shared`, Stripe adapter `integrations/payments`. App `/billing/*`, `/expenses/*`, print `/print/invoices/:id`. Not yet curl-tested (servers stopped). |
| 10/18 | People, Time | ✅ | ✅ | agent 10/18 — typecheck clean (own files), not run against a live API. 2026-11-12 follow-up added: `/people/org-chart` (collapsible tree, search, branch filter, phone drill-down), `/people/changes` (personal values masked server-side without `personal_data.read`), `/people/settings` (general + default schedule, leave types, policies + assignments, company & branch holidays, attendance, capacity, self-service/directory; new API: `PATCH /people/holidays/:id`, `/people/branch-holidays`, `/people/leave-policies/:id/assignments`, `default_schedule` on HR settings), onboarding/offboarding checklists via `DocsChecklistsService` (auto-start on hire/offboarding, profile tab "Onboarding", `/people/employees/:id/checklist-runs`), `/people/import` (EmployeeImportJob: upload → mapping → dry run → background run; CSV kept in StorageService `org/<id>/imports/employees/<job>.csv`, `document_id` stays null), performance tabs Feedback requests / Improvement plans / Calibration (`/people/performance/{improvement-plans,feedback-requests,cycles/:id/calibration,reviews/:id/calibrate}`). Time: `/time/suggestions` (calendar events + task status changes, accept/edit/dismiss/accept all), `/time/import` (TimeImportJob, idempotent by `external_ref`), `/time/schedules` (TimeReportSchedule, 60 s worker, runs as creator, CSV stored + in-app notification + e-mail via `MessagesService` — needs creator's `communications.messages.send` and the org's Resend key, else `last_error`), `/time/projects` (TimeProjectSettings list/edit). 10 + 6 new MCP tools. Left: recurring calendar series are not suggested (only single events), commit/attendance suggestion sources, XLSX/PDF report formats, drag-to-re-parent in the org chart, Chrome pass of all of the above. |
| 11/12 | Campaigns, Messages | ✅ | ✅ | agent 11/12 — typechecked; not yet run against a live API. Done since: topics + public preference center `/communications/p/:token` (topic enforced on audience + every send), A/B variants (test %, open/click winner after `ab_wait_hours` or manual pick), recurring campaigns (RRULE, next run on completion), send in recipient time zone, AI writing assistant (`/communications/ai/*`, org OpenAI via OrgAiService, CommAiGeneration log), threads `/communications/threads` + `/campaigns/threads`; Messages: attachments (`POST /messaging/channels/:id/attachments` → 17 Documents, signed URLs, image previews), huddles/calls (`/messaging/calls`, session + participants only, no media; needs MessagingSettings.calls_enabled — off by default, turn on in Messages → Admin → Settings), report + moderation queue/restrictions, retention policies + legal holds + nightly job (02:00) + exports, admin overview/guests/settings/integrations (inbound webhooks `POST /messaging/hooks/:token`). 2026-11-12 follow-up: real huddle audio + optional camera (WebRTC mesh, see Log). Left: guest invitation send/accept flow (list/revoke only), BRANCH/TEAM retention scopes are API-only (UI offers org / kind / channels), MessagingUsageDaily rollup job (overview counts live), TURN relay (no settings field; STUN only), screen sharing / recording, AI in template editor + compose dialog, spec docs update, two-browser Chrome test of calls. |
| 07/13 | Client portal, Support | ✅ | ✅ | agent 07/13 — typechecked (whole tree), not yet run live — needs curl + Chrome pass. API `modules/support` (`/support/*`, public `/help/:orgSlug`, `/help/csat/:token`, widget `/support/widget/*`, inbound email `/support/email/inbound/:channelId`, Socket.IO `/support`, SLA cron) and `modules/portal` (agency `/portal/admin/*`, customer `/portal/*` behind `PortalGuard` + `X-Portal-Membership-Id`). App `/support/*` (3-pane live inbox, tickets, incidents, AI review, automation tab, KB with category order, channels with widget + email setup), `/client-portal/*`, customer shell `/portal/*` (upload, accept/sign, notifications). Test the widget with `app/public/widget-demo.html?key=<wk_…>&api=http://localhost:3000`. 2026-11-12 follow-up: AI auto-answer per channel, widget office hours, typing indicator (see Log). Left: widget identity verification (signed user hash) + attachments, email attachments in/out, notifications fan-out honoring portal topic switches (`module:<KEY>` prefs for `p:<portal_membership_id>`), AI retrieval by embeddings (keyword grounding today), live curl + Chrome pass of the AI / office-hours / typing flows. **Needs coordinator (shared files):** after accepting a CUSTOMER_PORTAL invitation, `pages/auth/pages/invite` and sign-up go to `/home`, and `components/layout/no-organization.tsx` shows "create organization" — route users with `session.customer_memberships.length` (or invite audience CUSTOMER_PORTAL) to `/portal`. |
| 15/17/20 | Docs, Files, Automation | ✅ | ✅ | API: `modules/{docs,files,automation}` · App: `pages/{docs,files,automation}`, public `/f/:formId`, `/share/:token`. 2026-11-12 follow-up (see Log): date-relative triggers, AI steps (BYOK `OrgAiService`), approval policies, inbound webhook editing/linking, team/project scope, agents & MCP overview; docs permissions UI, edit conflicts, AI Q&A, Markdown import/export, analytics; files retention UI, vault grants (+portal users), previews, folder + document templates. Typechecked only. Left: portal-side vault view, PDF thumbnails, DOCX/PDF templates, retention sweep job, approval quorum, Chrome/curl pass |
| T | Chrome testing pass (functionality, responsiveness, both themes) | ✅ | 🟡 | 2026-11-11: automated sweep of all 175 nav routes + ~31 detail pages at 1280px and 390px (crashes, load errors, overflow); manual flows verified (see Log). Left: drag-and-drop (not automatable here), remaining manual flows listed in Log. |

## Log

- 2026-11-12 — **Linear-style mutations across the whole app.** Infrastructure (46b8d70, 5bee5f9) + six module passes
  (CRM/Proposals/Contracts, Projects/Tasks/Time/Calendar, People/Admin/Settings, Billing/Expenses/Files/Docs,
  Support/Portals/Campaigns/Messages, Notifications/Automation/Home/shared): no success toasts anywhere (only failures, once,
  from the MutationCache), optimistic updates with rollback, autosave instead of Save buttons on edit screens. Kept explicit
  buttons for create, destructive confirms, send/publish/approve/sign, and the calendar event edit (it notifies attendees).
  Verified in Chrome: autosave + persistence (task description, org profile), refused save shown inline with Retry/Revert
  (security IP lock-out), forced network failure rolls back the optimistic change with one error toast, all 206 screens render.

- 2026-11-12 — **Coordinator: live feature test pass on the user's account.** ~330 checks across AI (proposal draft, contract review/obligations,
  support suggest/summarize/auto-answer grounded in a published article, comm AI x5, docs Q&A, status update, release notes), MFA (TOTP, recovery
  codes, rate limit, enforcement), idle timeout, security policy, sessions, domains, SSO secret handling, delegations, access reviews, retention,
  webhooks (secret once, rotate, pause), calendar (room conflict 409, one-occurrence edit, iCal feed, projected dates), push devices, messaging
  (huddle, moderation, export), CRM (custom fields, saved views, merge, bulk, import, reports), PDFs, public proposal links, portal, people, time,
  all 568 GET routes, page sweep at 1280px and 390px over seeded data. Fixed: OpenAI strict schema + missing assumptions list, Resend send-only keys,
  webhook URL shown in the app, `organization.name` → `display_name` (iCal feed, notification delivery, forms), duplicate task-assigned notification,
  widget (script origin, localhost origin, page URL query stripped), AI summaries rendered as Markdown, SSRF guard for hostnames resolving to private
  addresses, status-update period ordering. Not testable without outside access: real email delivery (Resend has no verified domain: only the account
  owner's address can receive), SMS (no Twilio), real SSO login, external calendar sync. Registration is rate limited per IP (1 hour block) — reuse accounts.
- 2026-11-12 — **13 Support AI auto-answer + office hours + typing; 12 huddle audio** (agent 07/13 + 11/12 follow-up). Typechecked; not run live.
  - **AI auto-answer** (`support/ai/support-ai-agent.service.ts`, event bus after `support.conversation.created|customer_replied`): per channel
    `SupportChannel.config.ai = { mode: OFF|SUGGEST|AUTO_REPLY, min_confidence, max_turns, handover_phrases }` (`ai_agent_enabled` mirrors mode),
    set with `PUT /support/channels/:id/ai-agent` (support.ai.configure; generic PATCH keeps the `ai` / `office_hours` keys). Grounding = PUBLISHED +
    PUBLIC KB articles (keyword retrieval); the model returns JSON {answer, confidence, article_ids, needs_human}; sends an AI_AGENT message only when
    confident and citing a provided article, with article links (`APP_URL/help/:orgSlug/articles/:slug`, new public page) and the AI label; never sees
    internal notes. Hands over (SupportAiSession HANDED_OVER + customer notice that does not count as a response + SYSTEM note + `support.ai.handed_over`
    to the assignee) on low confidence (draft kept as a PENDING suggestion), no grounding, "human"/"agent"/configured phrases, `max_turns`, an agent reply
    or "Take over". No key → session FAILED with the reason once (audit `support_ai.auto_answer_skipped`). SUGGEST = PENDING REPLY suggestion per customer
    message. Email conversations: AI replies go out through the email listener (now also `AI_AGENT`). `AddMessageInput.counts_as_response`.
    API: `GET /support/channels/:id/automation`, `GET /support/ai/conversations/:id/sessions`, `POST …/take-over`. MCP: `support_ai_sessions_list`,
    `support_ai_take_over`, `support_channels_automation_get`, `support_channels_ai_agent_update`*, `support_channels_office_hours_update`.
  - **Office hours** (`config.office_hours`, `PUT /support/channels/:id/office-hours`, support.inboxes.manage; org hours or custom per weekday + tz):
    widget config returns `office_hours {open, next_open_at, offline_message}`; when closed the widget asks for an email and the conversation is created
    with `channel_type EMAIL` if the inbox has an active email channel (agent replies go out by email) + SYSTEM note.
  - **Typing**: `/support` socket `typing` both ways (visitor ↔ agents watching; internal-note typing never reaches visitors; AI typing while it drafts).
    App: channel cards "AI answers" + "Office hours" dialogs, inbox typing line + AI session banner, `/help/:orgSlug/articles/:slug`.
  - **Huddle media** (`messaging.gateway.ts` `call.media.join|signal|state|leave`, ack with peers + ICE): WebRTC mesh, max 6 media peers
    (`MAX_MEDIA_PEERS`), public STUN only (no TURN field exists), same checks as REST join (it runs `ChannelCallsService.join`, now idempotent), relay only
    inside the `call:<id>` room; closing the last tab of a member = leave (participant rows stay in sync); REST leave / end drop media sockets.
    App `features/messaging/hooks/use-call-media.ts` (fixed audio+video transceivers, newcomer offers, mute, camera toggle, speaking levels, permission
    denied / no device → listen only, call full / no WebRTC / insecure page → presence only), call bar controls + video grid, floating "in a huddle" pill.

- 2026-11-12 — **Coordinator: release verification pass.** All nine module agents finished (01, 02, 03/04, 05/06, 07/13,
  10/18, 11/12, 14/19, 15/17/20 — see their rows). Fixed 37 API type errors from the parallel work (AI result narrowing,
  zod records, org `display_name`, exported row types). Applied schema requests: `ProposalAccessToken` (per-delivery
  proposal links; `Proposal.public_token_hash` dropped) and `Release.notes_published_at/by` (migration 20261112020000).
  Portal invitees land on `/portal`. Verified: API smoke (335 parameter-free GET routes as owner: no 5xx; the only 4xx
  are endpoints that require query parameters), drag and drop in Chrome (task board across columns and reordering
  inside a column, CRM deal stages; both persist after reload — fixed an optimistic-update gap and a wrong neighbour
  when moving a card down its own column), team + branch scope audits, app lint clean, both typechecks clean,
  production build OK (largest chunk vendor-charts 390 kB).

- 2026-11-12 — 13 Support + 07 Client portal follow-up (agent 07/13). Website chat widget: `GET /support/widget/:key.js` (Shadow-DOM launcher, key + API base only), public config/start/thread/send endpoints (per-IP rate limits, allowed-origins check, visitor token `<conversation_id>.<secret>` with sha256 in `visitor_key`), CORS for `/support/widget/*` opened in `main.ts`; Socket.IO `/support` (agents: credential + support.conversations.read, scope-checked `conversation.watch`; visitors: widget token) fed by the event bus with ids only. Email in/out: agent replies on EMAIL conversations → TRANSACTIONAL CommMessage via the org's Resend (CommDispatch now passes `provider_metadata.headers` Message-ID/In-Reply-To/References; `CommProviderService` exported); inbound webhook verified by Svix (Resend) or `X-Logiq-Signature` HMAC with the channel's encrypted secret; threads by HMAC reply token (plus address / `[#token]`), then In-Reply-To/References. Incidents UI, AI review queue (accept/edit/reject; `OrgAiService`), automation tab (module 20 rules `module=SUPPORT`), KB category drag/keyboard order. Portal: upload into `Client uploads/<Company>` (Files), signed downloads, proposal open (`ProposalFlowService.portalLink`) and contract signing (`SignaturesService.portalSigningLink`) redirecting to `/p/:token` / `/sign/:token`, notification preferences on the 14 tables.

- 2026-11-12 — **03/04 follow-up** (agent 03/04). Package: `pdf-lib` (api). **PDF**: `shared/utils/pdf` (layout engine: wrapped text, markdown, tables,
  images, branded header, page footers; WinAnsi sanitizing) + `modules/pdf` `GeneratedPdfService` (org branding incl. https logo, store via
  `DocumentsService`, stream stored files). `GET /proposals/:id/pdf?version_id=` (sent versions stored once → `ProposalVersion.pdf_document_id`),
  public `GET /public/proposals/:token/pdf` (DOWNLOADED event), `GET /contracts/:id/versions/:vid/pdf`, `GET /signature-requests/:id/certificate/pdf`,
  public `/public/sign/:token/document.pdf|certificate.pdf`; signed document + certificate stored automatically on full signature
  (`SignatureRequest.signed_document_id`, `audit_certificate_document_id`, `ContractVersion.signed_document_id`); `GET /finance/invoices/:id/pdf`
  (`Invoice.pdf_document_id`); PDF delivery channel accepted on proposal send. App: shared `features/files/services/file-download.services.ts`.
  **Reminders**: `ProposalRemindersService` (hourly, one email per `reminder_days` offset, fresh link) and `SignatureRemindersService` (hourly,
  `reminder_settings` + final 48 h reminder) send TRANSACTIONAL email through `MessagesService.create(ctx, dto, { authorized_by_permission })`
  (new option: the module key authorizes the send) as the record owner. **Tracking**: `GET /proposals/tracking`, MCP `proposals_tracking_read`,
  public beacon `POST /public/proposals/:token/engagement` (time on page + per-section seconds in VIEWED metadata). **Analytics**:
  `GET /contracts/analytics`, MCP `contracts_analytics_read`. **AI** (`integrations/ai/utils/org-ai-structured.utils.ts`, org OpenAI key, degrades
  with a message): `POST /proposals/:id/ai/generate|apply`, `GET /proposals/ai/status`; contracts `POST …/versions/:vid/ai/review` (ContractAiFinding +
  risk_score/level/factors), `GET …/ai/findings`, `PATCH /contracts/:id/ai/findings/:fid`, `POST …/ai/extract-obligations`,
  `GET|POST /contracts/:id/ai/obligation-suggestions[/:oid/review]`, `GET /contract-ai/status`; MCP `proposals_ai_generate`, `proposals_ai_apply`*,
  `contracts_ai_review`, `contracts_ai_findings_decide`*, `contracts_ai_extract_obligations`, `contracts_ai_obligations_review`*. Obligation lists hide
  PENDING_REVIEW/REJECTED AI suggestions. **SMS**: signer code by SMS when `Signer.phone` + active Twilio connection (`CommProviderService`
  registered in ContractsModule), email fallback, `auth_method` SMS_OTP/EMAIL_OTP. No new permission keys or schema changes.
- 2026-11-12 — **15 Docs, 17 Files, 20 Automation — follow-up** (agent 15/17/20). Typechecked only (no servers / browser in this pass).
  - **Automation**: date-relative triggers (`DATE_RELATIVE`, keys `date.<source>` in `catalog/date-trigger-catalog.ts`: task due date, contract end date / notice deadline,
    invoice due date, project target completion, deal expected close; config `{ offset_days, direction: before|after|on }`). `engine/date-trigger.service.ts` scans
    hourly (+ immediately on publish / enable): per record writes a PlatformEvent with dedupe key `daterel:<rule>:<record>:<date>` and starts one run (2-day catch-up,
    never before `enabled_at`; principal must hold the source read key). Builder preview `POST /automation/rules/date-preview`.
    AI step `ai.step` (SUMMARIZE / CLASSIFY / DRAFT) through `integrations/ai/services/org-ai.service.ts` (**OrgAiService** — org's own OpenAI IntegrationConnection, BYOK,
    `generateText` / `embed`, never throws: `available:false` + reason) → AutomationAiStep row (model, tokens, cost, confidence); no key → step fails `ai_not_configured`
    (non-retryable, clear message); CLASSIFY below threshold stops the run; output is data only (never sends). Approval policies: `/automation/approval-policies` CRUD +
    archive (automation.approval_policies.manage), `policy_id` on approval steps → approvers = members ∪ team members ∪ role holders (skip on-leave, rule owner excluded
    unless allowed), `requested_from.membership_ids` (first decision wins), policy expiry, escalation in the worker tick. Inbound webhooks: edit dialog (auth, header,
    IP allow-list, rate limit, pause) + link a workflow — the linked workflow runs for every accepted request. Builder team / project scope (`GET /automation/scope-options`).
    AI agents & MCP overview `/automation/agents` (`GET /automation/agents`, McpToolCall stats only with organizations.mcp_calls.read; service accounts used by
    workflows; links to Admin). MCP: `automation_approval_policies_list|create|update`, `automation_inbound_webhooks_list|update`, `automation_agents_overview`.
  - **Docs**: page permissions panel (page view → Permissions; PUT /docs/pages/:id/permissions). Optimistic version check: PATCH page accepts `base_version_number`
    and the update is guarded by `current_version_number` in the WHERE → 409 `wiki_page_version_conflict` with latest/base content; editor shows a diff + "use theirs /
    save mine / merge in editor (conflict markers)". AI Q&A `/docs/ask` (`POST /docs/ai/ask`, `GET status`, `POST reindex`; MCP `docs_ai_ask`): pages chunked into
    WikiAiIndexEntry (re-indexed on every docs.page.* event), embeddings with the org key when connected, retrieval restricted with `readablePageWhere`, answers cite [n];
    keyword fallback returns passages. Markdown import / export: `GET /docs/export?scope=PAGE|SUBTREE|SPACE` (zip, front matter, docs.pages.export) and `POST /docs/import`
    (.md or .zip, folders → parent pages, through DocsPagesService.create), logged in WikiTransferJob. Zip without deps: `shared/utils/zip/zip.utils.ts`.
    Analytics screen `/docs/analytics` (existing API).
  - **Files**: retention policy admin `/files/retention`; vault grants dialog (members, teams and — for customer credentials — the customer's portal users; API now accepts
    PORTAL_USER grants + `GET /files/vault/entries/:id/portal-users`); grid thumbnails for images (lazy signed URL) + text/Markdown inline preview; folder templates
    (`/files/folder-templates` CRUD + `/:id/apply`) and document templates (`/files/document-templates` from a text document with `{{placeholders}}`, `/:id/generate` →
    new GENERATED document through DocumentsService.upload) at `/files/templates`. MCP: `documents_folder_templates_list|apply`, `documents_templates_list|get|generate`.
  - Left: portal-side vault view for PORTAL_USER grants (07 portal API/UI), PDF first-page thumbnails (needs a renderer), DOCX/PDF document templates, retention
    enforcement job (policies are stored; no scheduled sweep yet), approval quorum (Phase 2), Chrome/curl pass for all of the above.

- 2026-11-11 — Integration + Chrome QA pass (coordinator). Demo data via `scripts/demo-data.mjs`. Verified in Chrome: sign-up → new org,
  task create/checklist/comment, CRM company → deal → stage change, board "Move to", invoice create → approve (number + ledger
  income) → record payment, proposal send → public link accept, contract approve → send → OTP verify → sign → certificate,
  messages send, support internal note, calendar event, timer start/stop, customer portal (Helios), automation (deal won runs
  the published workflow), file upload/download (API). Owner list totals == DB counts for 30 endpoints.
  Fixed (one commit each): Automation module not registered; profile form inputs; Campaigns/CRM/portal grid overflow (+ global
  `.grid > * { min-width: 0 }`); CRM owner placeholder; task sidebar width; board menu click-through; task descriptions as
  Markdown; Markdown renderer infinite loop (froze tabs); Tailwind v4 `w-[var(--…)]` classes (picker widths); leave activity
  'Unknown' name; contract `{{placeholders}}` reaching signers (fill on approval + guard) and header Send for signature;
  Messages conversation width + duplicate sidebar (`ownSidebar` app flag); CORS for X-Portal-Membership-Id/X-Proposal-Access;
  app-wide TooltipProvider + error boundary on public routes; automation catalog deal fields.
  Follow-up pass: docs edit/save (versions), campaign wizard to Review (pre-send compliance checks block sending
  without consent/provider/sender), admin invite UI, leave request UI, vault reveal, public booking page, command
  palette verified. Team-scoped Developer sees only WEB tasks/projects (scope OK). Added Channel.auto_join behaviour +
  default #general; portal.requests.read for read-only portal users; shared Select remounts on value change; app is
  lint clean; vendor chunks split (largest 392 kB).
  Still open: drag-and-drop can't be automated here (the "Move to" menus cover the same action); email/SMS delivery
  needs each org's own Resend/Twilio keys (BYOK); features listed as "Left" in each module row above.
- 2026-11-11 — 13 Support + 07 Client portal (API + app). Support: settings (lazy defaults: 6 statuses, default inbox, "Standard"
  SLA), inboxes/channels/agent profiles, unified-inbox conversations (views + counts, reply vs INTERNAL_NOTE, @mentions, assign,
  snooze, pending, resolve/reopen, merge, participants), shared message engine that updates linked tickets (first/next response,
  customer reply reopens), tickets (numbering via NumberingService `ticket` → `<prefix>-<n>`, workflow transitions with history,
  assign/escalate/merge/follow/relations/link conversation, convert to task reusing `tasks/utils` numbering + TaskLink/TicketTaskLink),
  SLA policies + timers (business hours from Organization.business_hours, pause on `pauses_sla`, minute cron: at-risk, breached,
  unsnooze, auto-close), CSAT (request on resolve, public token page, portal rating), canned responses with placeholder render,
  knowledge base (versions, review/publish, public help center per org slug), incidents + updates, analytics overview, optional AI
  (org OpenAI connection; degrades to KB matches). MCP: `support_*` (19 tools). Portal: `PortalGuard` evaluates only `portal.*`
  keys of the membership's customer role on every request; agency admin (overview, settings/branding/features, clients enable/
  disable, users, invitations with audience CUSTOMER_PORTAL, profile-change review → CRM write, activity, approvals); customer API
  (me/memberships, dashboard, projects, deliverable review, requests = PORTAL tickets, conversations, documents, proposals,
  contracts, invoices with pay link, help, company + profile changes, team invites). Internal notes/SYSTEM messages never leave
  the agency API. MCP: `portal_*` (6 tools). App: Support (inbox, tickets, ticket, new ticket, KB list/editor, SLA, saved replies,
  inboxes & channels, analytics + CSAT, settings incl. statuses/categories), Client portal admin (overview, clients, client, users +
  invite, requests, approvals, profile changes, activity, settings), customer portal shell `/portal/*` (company picker, no-access
  state, branded top nav, 13 screens).

- 2026-11-11 — **15 Docs, 17 Files, 20 Automation** (API + app).
  - **Docs** (`api/src/modules/docs`): spaces + members, page tree (move/order), Markdown pages with a version per save + restore, publish/unpublish,
    page permissions, comments, favorites, acknowledgements, templates, links/backlinks (`[[Page]]`), search (title + content), trash/archive,
    view analytics, checklists + runs, custom forms (builder schema, versions on publish, assignments, submissions, review, summary) and a
    `@Public()` form endpoint (`/public/forms/:id`, published + anonymous forms only). App: home/search, spaces, space tree layout (sheet on
    mobile), page view (comments/history/backlinks sheets), Markdown editor + preview (`components/ui/markdown.tsx`, safe renderer, no deps),
    templates, checklists + runs, forms builder/responses/assign/share, fill page, public form `/f/:formId`, trash.
  - **Files** (`api/src/modules/files`): `StorageService` (local disk under `api/storage/`, GCS driver when configured), folders tree, documents +
    versions, multipart upload (size/MIME/executable checks, quota), signed download tokens, favorites/recent, shares (member/team/link with
    token + expiry + bcrypt password, public resolve/access), version-bound approvals, retention + legal hold, deletion requests (2-person),
    storage usage, vault (AES-GCM via `shared/utils/crypto/secret-box.utils.ts`, reveal/copy logged in VaultAccessLog + audit, grants). App:
    browser (folder tree, grid/list, drag & drop upload with per-file progress), document detail (preview, versions, shares, approvals, hold),
    recent & favorites, shared, approvals, trash (+ delete-forever request/approve), vault (confirm → reveal with auto-hide), public `/share/:token`.
  - **Other modules attach files** by injecting `DocumentsService` (exported by `FilesModule`): `documents.attachToEntity(ctx, { buffer, filename,
    mimetype, entity_type, entity_id, title?, folder_id?, project_id?, company_id?, role? })`, or over HTTP: `POST /files/upload` multipart with
    field `file` + optional `folder_id`, `document_id` (new version), `title`, `category_id`, `entity_type` + `entity_id`, `change_note`
    (needs `documents.documents.create` or `.update`) → the document row. Download: `GET /files/documents/:id/download-url` → `{ path }` (signed, public).
  - **Automation** (`api/src/modules/automation`): trigger catalog (+ keys discovered on the bus), action catalog — module actions run through the
    module's **MCP tool** under `AuthorizationService.contextFor(run-as service account | owner)`, so permissions are never bypassed; built-ins:
    condition gate, wait, approval, notify (NotificationsService), call webhook, run any tool. Rules: CRUD, drafts of live rules, publish →
    immutable versions, restore version, enable/disable, duplicate, import/export, templates, dry run / test run, run now. Engine consumes
    `EventsService.bus` ('event'), sets `PlatformEvent.rules_processed_at`, loop protection via AsyncLocalStorage → `causation_run_id` +
    `trigger_depth`, idempotency keys, per-rule/org rate limits, per-record locks, retries with backoff → dead letter + alert, approvals.
    Scheduled jobs on `SchedulerRegistry` (cron/interval/once, DB lease, retries); outbound webhooks (HMAC `t=…,v1=…` signing, retries,
    auto-disable, test send, secret rotation with 24 h grace); inbound webhooks `POST /automation/hooks/in/:slug` (`@Public()`, HMAC / bearer / basic,
    IP allow-list, rate limit) → event `inbound_webhook.<slug>`; event log + reprocess; usage; settings. App: overview, workflows, form-based
    builder (trigger → conditions → ordered steps → settings), workflow detail (versions, runs, test, publish), runs + run detail (steps,
    approve inline), approvals, event log, webhooks (outbound/inbound/deliveries), scheduled jobs + detail, settings + usage.
  - **For other modules**: publish events with `EventsService.publish` and add the key to `automation/catalog/trigger-catalog.ts`; expose
    actions as MCP tools and list them in `catalog/action-catalog.ts`; host recurring work with `JobHandlerRegistry.register({ key, module, name,
    description, run })` + `SchedulerService.ensureJob({ organization_id, module, key, name, handler, kind, cron_expression|interval_seconds })`
    (both exported by `AutomationModule`).

- 2026-11-11 — 08 Billing + 09 Income & expenses (API + app). Billing: catalog (products/prices/tax rates/coupons), billing profiles,
  invoices (draft → approve with FinanceApprovalRule + separation of duties → send/finalize with gap-free NumberingService numbers →
  paid/partially paid/overdue/void/write-off, Decimal line + coupon math), payments + allocations, refunds (approval rule aware,
  Stripe refund through the adapter), credit notes, subscriptions (daily `billing-daily` cron: invoice each period in advance, roll
  periods, scheduled cancel, overdue marking, dunning steps), payment links, BYOK Stripe connections (keys verified, stored encrypted in
  an IntegrationConnection via `shared/utils/crypto`), hosted checkout, signature-verified idempotent webhook, dashboard KPIs + CSV
  reports, approval inbox, MCP tools. Ledger: settings, default category tree (lazy), payment methods, suppliers (CRM vendors + profile,
  encrypted bank details), records with VAT calc / approval threshold / period lock / settlements / attachments metadata / void,
  invoice+payment sync from Billing (`LedgerSyncService`, one record per invoice, settlements rebuilt from Billing), recurring expenses
  (`ledger-recurring-expenses` cron), expense claims (own vs approve → reimbursement payroll entry → paid expense), budgets with
  actuals, periods (close/reopen/lock + stored summaries), VAT report + returns, P&L with comparison, profitability (time cost from 18),
  insights (unusual / duplicate / budget alerts, nightly cron). Bodies validated with the same zod schemas as MCP (`ZodBodyPipe`).
  Left: PDF file generation (print view only), e-mail delivery of invoices/reminders (events published for 11), Viva Wallet adapter,
  supplier invoice OCR imports, payroll schedules UI, saved report schedules, invoice templates/numbering settings UI, curl/Chrome test pass.

- 2026-11-11 — **03 Proposals + 04 Contracts** (API `modules/proposals`, `modules/contracts`; app `pages/proposals`, `pages/contracts`; public `/p/:token`, `/sign/:token`).
  Proposals: CRUD + lookups, versions (sent = locked + content hash; revisions/restore/compare), sections (markdown), line items/discounts/tax with
  server-side totals, payment schedule, templates (versioned) + approval rules → submit/approve/reject chain, send (checklist, public token link,
  Resend email when configured), public view (VIEWED tracking, optional items quote, accept with typed-name signature / decline / request changes,
  comments, EMAIL_VERIFIED code access), analytics, convert accepted → contract via `ContractsService.create`, hourly expiry job, 14 MCP tools.
  Contracts: types/templates/clauses/approval rules, contracts CRUD (confidential terms stripped without `contracts.confidential_terms.read`),
  parties/signatories, projects, versions + compare, review/approval, comments (internal/external, blocking), obligations, renewals, renew/amend/terminate,
  in-house e-signature (sequential/parallel, emailed one-time code, typed or drawn signature, consent text, event trail, certificate).
  Events carry `owner_membership_id` / `approver_membership_ids`. Shared `lib/markdown.ts` renders document bodies safely.
- 2026-11-11 — **10 People + 18 Time** (agent 10/18). API `api/src/modules/people` (PeopleModule): employees (member or new hire → pending INVITED membership, EMP numbers via NumberingService, field-level stripping with `restricted_fields`, position history, onboarding/offboarding, availability, self-service edits + change requests), emergency contacts, languages, compensation (sensitive, read audited), equipment, HR documents, HR notes, work schedules, leave types/policies/holidays (defaults created lazily), leave requests (working days = schedule − company/branch holidays, half days, overlap/notice/balance checks, approval chain from `leave_approver_strategy`, balance ledger, availability projection), leave calendar, balances + adjust, attendance (clock in/out, breaks, lateness/overtime, who-is-in board, manual edits), capacity (available − leave − holidays vs 05 allocations vs 18 logged, materialized to EmployeeCapacityPeriod), skills + find-people, performance (cycles/launch, review workflow, goals + check-ins with roll-up, feedback), HR settings, dashboard overview; 20 MCP tools `employees_*`. Time API `api/src/modules/time` (TimeModule) as built by the Time sub-agent. Events carry `owner_membership_id` / `approver_membership_ids`. App: `/people` (employees table + directory cards, add employee, profile tabs, leave requests/calendar/balances + request-leave dialog with preview, attendance clock card + board, capacity, skills, performance + review page, dashboard) and `/time` (week grid with inline hours + timer, mobile day list, entries with scopes, team timesheets, approvals, timesheet detail, rates, reports with recharts, ready to invoice, settings).
- 2026-11-11 — **11 Communication Center + 12 Messaging** (agent 11/12). Packages: `@nestjs/websockets` + `@nestjs/platform-socket.io` ~12.2.0 installed in `api/` (matches @nestjs/core 12.2.0).
  **11 API** (`api/src/modules/communications`): `/communications/campaigns` CRUD + `PUT /:id/audience`, `POST /:id/audience/resolve` (dry run), `/:id/preflight`, `/:id/test` (≤5 test sends), `/:id/submit|approve|reject` (approve = communications.campaigns.approve), `/:id/schedule` (omit scheduled_at = send now; communications.campaigns.send), `/:id/unschedule|pause|resume|cancel|duplicate|archive|restore`, `GET /:id/stats|recipients`; `/communications/templates` CRUD + versions (`POST /:id/versions` draft, `/:id/versions/:v/publish`), `POST /templates/preview` (sample or contact values, `{{var | fallback}}`, missing vars, SMS segments); `/communications/lists` (+members add/import/remove), `/communications/segments` (+`fields`, `preview`, `/:id/members`, `/:id/refresh`) — definition `{and|or:[{field,op,value}]}` evaluated read-only on crm_contacts (company fields, tags, consent, dates); `/communications/consents` (+`PUT /:contactId/:channel`), `/communications/suppressions` (+remove); `/communications/messages` (log with filters, compose/send one-off, `/:id/send|resend|cancel|archive`); `/communications/sender-domains` (Resend domain create/verify, DNS records) + `/sender-identities`; `/communications/overview`, `/analytics/summary`, `/provider-status`, `/settings` (approval policy, footer). Delivery: BYOK — `CommProviderService` resolves the org's ACTIVE `IntegrationConnection` (Resend / Twilio; PLATFORM-source rows read env) and never crashes: no connection → message FAILED "No email provider connected. Connect Resend in Admin → Integrations." Suppression + consent enforced in `CommDispatchService.dispatch` on every send. Worker: `CampaignRunnerService` `@Interval(15s)` (BullMQ queues module is not imported in AppModule) — starts due campaigns (re-checks the scheduler still holds communications.campaigns.send, via the audit trail), resolves audience, creates CampaignRun + CampaignRecipient + one CommMessage each, dispatches in batches of 100 with throttling, retries with backoff, recovers stuck SENDING, completes campaigns. Tracking (public): `GET /communications/t/o/:messageId` (pixel), `GET /t/c/:token?m=` (click redirect), `GET|POST /communications/u/:token` (unsubscribe page + RFC 8058 one-click), webhooks `POST /communications/webhooks/resend/:webhookToken` (svix-verified with the connection's webhook_secret) and `/webhooks/twilio/:webhookToken` (X-Twilio-Signature). `CommStatsService` keeps CommDeliveryEvent (idempotent), message/recipient status, Campaign counters, CommDailyStat and auto-suppression (hard bounce, complaint, unsubscribe) consistent. Every write audited (`communications.*`) + published. 33 MCP tools (`communications_campaigns_send|approve|cancel`, `communications_messages_send`, `communications_suppressions_manage`, `communications_consents_manage` sensitive).
  **11 App** (`pages/campaigns`): overview (KPIs gated by analytics.read, provider status, live/upcoming, recent, daily chart), all campaigns, wizard `/campaigns/new` + `/:id/edit` (audience → content with template + live preview → schedule/throttle/consent/tracking → review with preflight, counts, test send, submit/approve/send), detail (results + chart + top links, recipients, content, approvals & runs, pause/resume/cancel/unschedule/duplicate), analytics, segments + rule builder with live count, lists + paste/CSV import, templates + editor (versions, publish, variables, preview), suppressions & consent, message log + compose + message detail (delivery timeline, resend/cancel), senders & settings (identities, domains with DNS records, approval policy, footer). Nav: suppressions gated by suppressions.manage/consents.read, senders by sender_identities.manage/settings.manage.
  **12 API** (`api/src/modules/messaging`): channels (mine with unread/mention counts, browse, CRUD, archive, join/leave, members, preferences favorite/mute), `POST /messaging/dms` (dm_key de-dup), messages (cursor pages, post with client_message_id idempotency, mentions `@[Name](membershipId)` + @channel/@here, edit with MessageVersion, delete, reactions, pins, save, thread + follow + read), read state, drafts, search, threads/mentions/saved inboxes, directory, presence. Socket.IO namespace `/messaging` (handshake via CredentialsService + AuthorizationService, CORS = HTTP CORS): `message.created|updated|deleted`, `reaction.updated`, `typing`, `read`, `channel.created|updated|removed`, `member.updated`, `mention.created`, `saved.updated`, `presence`. 17 MCP tools `messaging_channels_list|browse|get|create|join`, `messaging_channel_members_add`, `messaging_dms_open`, `messaging_messages_list|thread|post|search|react|pin|delete`, `messaging_mentions_list`, `messaging_threads_list`, `messaging_directory_search` (messages_post sensitive=false).
  **12 App** (`pages/messages`): Slack-like layout filling the main area — in-page channel sidebar (favorites, channels, DMs, unread/mention badges, live dot), conversation (day separators, grouping, load-older on scroll, pins popover, members dialog, favorite/mute/archive/leave, join banner for public channels), composer (Enter sends, Shift+Enter newline, @mention autocomplete with Popover+Command, server-side draft autosave, typing, optimistic send), threads side panel (Sheet on mobile, follow), reactions, edit/delete, save, channel browser, create channel, new DM / group DM, threads / mentions / saved / search inboxes. Mobile: channel list and conversation are separate screens.

- 2026-11-11 — **05 Projects + 06 Tasks** (agent 05/06). Scope: org-wide holders see all; others see projects in their branch/team/project/customer scope plus projects they own or are members of; tasks additionally where they are assignee/reporter/watcher (404 out of scope). Every write audited + published (`projects.*`, `tasks.task.created|updated|status_changed|completed|assigned|commented` with `assignee_membership_ids`, `watcher_membership_ids`, `mentioned_membership_ids`). MCP: `projects_projects_list|lookup|get|create|update|complete`, `projects_portfolio_read`, `projects_milestones_list|create|update`, `projects_raid_list`, `projects_risks_create`, `projects_issues_create`, `projects_status_updates_publish`, `tasks_tasks_list|lookup|get|create|update|assign|delete`, `tasks_comments_create`, `tasks_bulk_execute`, `tasks_workload_read`, `tasks_cycles_list`, `tasks_workflows_read`. Shared UI added: `components/ui/member-avatar.tsx`, `entity-picker.tsx` (Popover+Command combobox), `progress-bar.tsx`. Nav fixed: tasks Setup uses `tasks.workflows.manage` (tasks.settings.manage does not exist). Board drag uses native HTML5 DnD + a "Move to" menu for touch (no dnd-kit dependency added).

- 2026-11-11 — **00 Home, 14 Notifications, 19 Calendar** (agent 00/14/19). API `notifications`: `GET /notifications` (state unread|read|all|archived|snoozed|action, module, category, search), `GET /notifications/unread-count`, `PATCH /notifications/:id` (read/archived/snoozed_until), `POST /notifications/:id/open|actions`, `POST /notifications/read-all|seen|bulk`; `/notifications/preferences/settings|events|events/:id|subscriptions` (notifications.preferences.manage_own); `GET /activity` (notifications.activity.read, scope-limited), `GET /activity/mine`; `/announcements` CRUD + publish/withdraw (notifications.announcements.manage*), `GET /announcements/live`, `POST /announcements/:id/acknowledge`; scheduled publish/expiry job; event-bus fan-out + `notify()`; 8 MCP tools. API `calendar`: `/calendar/events` (range list with server-side RRULE expansion DAILY/WEEKLY(BYDAY)/MONTHLY + INTERVAL/COUNT/UNTIL, CRUD, `/respond`, `/cancel` incl. one occurrence), `/calendar/calendars` (+shares, archive), `/calendar/event-types` (system types seeded per org on first use), `/calendar/preferences/me`, `/calendar/people|teams`, `/calendar/availability/schedules|free-busy|suggest`, `/calendar/resources` (+requests approve/decline, conflict 409), `/calendar/booking-links` (+slots preview, 30-day stats), `/calendar/bookings` (+confirm/cancel/no-show/complete), public `GET /public/booking-links/:orgSlug/:slug`, `GET /public/booking-links/:id/slots`, `POST /public/booking-links/:id/bookings` (re-check → 409 with fresh slots, per-IP rate limit); reminders job (60s) → 14; 10 MCP tools. Personal calendar auto-created per member. Private events are masked to "Busy" everywhere. App: Home (overview widgets gated by module read keys, my work, favorites & recent), Notifications (inbox tabs + filters + row actions + snooze, detail, preferences, activity feed, announcements), Calendar (day/week/month CSS-grid views + agenda — default on phones, event dialog, event detail with RSVP/cancel/delete, team availability, booking links, bookings, my availability, calendars + sharing, rooms & resources), public booking page.
- 2026-11-11 — **01 Admin + settings** (agent 01). API (`api/src/modules/admin/*`, bundled in `admin.module.ts`): overview `GET /admin/overview`;
  members (`/members` list+filters, detail, effective-permissions with sources, PATCH, suspend/reactivate/offboard, role-assignments with scope+expiry,
  branches, per-member module-access); invitations (`/invitations` list/create(emails[])/resend/cancel — sha256 token, email via Resend, link returned when not sent);
  branches (CRUD, hierarchy re-rooting, HQ, archive/restore); roles (templates + custom, clone, draft→publish with RoleVersion, deprecate; privilege-escalation check);
  `/permissions` catalog, `/permissions/simulate` (AuthorizationService.explain), `/permission-grants` allow/deny; `/organization` profile, `/organization/branding`,
  `/organization/modules`; `/api-keys` (secret once, rotate, revoke); `/service-accounts` (+roles, suspend/revoke); `/mcp-calls` (+confirm/reject, re-runs as the
  original caller); `/audit-events` (+types, detail); `/integrations` (BYOK, AES-256-GCM in `shared/utils/crypto/secret-box.utils.ts`, live verify for OpenAI/Resend/Stripe/Twilio,
  default per category+mode, enable/disable, disconnect). Last-owner rule = holders of `users.members.transfer_ownership`. MCP tools for each resource.
  Shared edits: `core/mcp/mcp.service.ts` stores parked args in Redis (`mcp:pending:<id>`) and updates the parked row on confirm; `AuthorizationService.compute`
  now enforces `MembershipModuleAccess` (blocked modules per member); audit types `membership.updated`, `service_account.updated`, `mcp_call.confirmed|rejected`.
  App: every /admin screen (overview, members + detail tabs, invitations, teams + team detail, branches tree, roles + editor, catalog, simulate, modules,
  API keys, service accounts + detail, MCP calls, audit + event sheet, integrations + detail, profile, branding) and /settings (profile, password, appearance, sessions).

- 2026-11-11 — CRM (02) built. API `CrmModule` (registered in feature-modules): REST + MCP (`crm_companies_*`, `crm_contacts_*`, `crm_leads_*` incl. convert, `crm_deals_*` incl. board/change_stage/assign, `crm_activities_*`, `crm_notes_*`, `crm_pipelines_*`, `crm_settings_list`, `crm_members_list`, `crm_dashboards_read`, `crm_forecast_read`). Scope = owner/secondary owner, team, branch, customer/resource ids; money fields nulled without `crm.financials.read`; CSV exports audited; 409 `possible_duplicates` on create (name/domain/email) with `allow_duplicate`. Defaults (Sales pipeline, statuses, lifecycle, sources, loss reasons) are provisioned lazily per org (`CrmDefaultsService.ensure`). Events carry `owner_membership_id` / `assignee_membership_ids` (`crm.deal.stage_changed|won|lost|assigned`, `crm.lead.*`, `crm.activity.*`, `crm.note.mentioned`, …). Other modules: import `CrmModule` and use `CrmCompaniesService.search(ctx, q)` / `CrmContactsService.search`, or the `lookup` endpoints; app hooks `useCompanyLookup` / `useContactLookup`. Platform `/tags`, `/taggings` (PUT, record update key checked), `/saved-views` live in the CRM module. App: dashboard, deals board (HTML5 drag + "Move to" menu for touch) + list, deal page (stage stepper, won/lost dialogs, line items, contacts, activities, notes, history, tags), leads list/page + convert wizard + lost-reason status, companies/contacts lists + pages, activities (open/overdue/today…), forecast, pipelines & stages editor, settings (sources, statuses, lifecycle, loss reasons, tags). Verified by typecheck only (servers stopped).
- 2026-11-11 — **Shared numbering** (`api/src/modules/numbering/`): import `NumberingModule`, inject `NumberingService`,
  call `numbering.next(tx, ctx.organization_id, 'invoice')` inside your create transaction → `INV-2026-0001` (NumberSequence;
  default prefixes PRO/CTR/INV/CN/TCK, `options.prefix|reset_policy|padding`; `peek()` previews without allocating).

- 2026-11-11 — Foundation done: API auth (register creates org + HQ branch + owner role + all modules), `/auth/me` session bootstrap,
  central authorization (Redis-cached, deny wins, API-key narrowing), audit, event bus, MCP server, API-key auth; SWC dev build.
  App: tokens from mockups (light/dark), shell (rail, context panel, app bar, ⌘K palette, mobile sheet), auth pages
  (sign in/up, forgot/reset, invitation), permission helpers, shared page/table/state components, Admin → Teams reference.
- 2026-11-11 — Staging DB rebuilt, migrations applied, permission catalog + 18 role templates seeded.
