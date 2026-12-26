# Test the whole app

Create a test user with the following credentials:

* Email: `petros@test.com`
* Password: `petros@test.com`

Then take full ownership of testing and validating the entire application.

### 1. Test the entire application

Use the browser MCP and appropriate burner test scripts/tools to thoroughly test the application from end to end.

Test **every major feature, workflow, configuration, and possible combination**, including:

* User registration and login
* Authentication and permissions
* All CRUD operations
* Forms and validation
* Navigation and routing
* Settings and configuration options
* Different user roles and permissions
* All application modules
* Search, filtering, sorting, pagination, etc.
* Empty states
* Error states
* Loading states
* Edge cases
* Different combinations of settings and configurations
* Integrations and external services
* Data relationships between different parts of the application
* Create → edit → delete → restore/use workflows where applicable
* Any other functionality available in the application

Do not only test the happy paths. Intentionally try invalid inputs, unusual combinations, missing data, boundary cases, and unexpected user actions to identify potential bugs.

### 2. Test thoroughly and fix issues

If you discover any issue, bug, broken workflow, UI problem, validation problem, or unexpected behavior:

1. Investigate the root cause.
2. Fix the issue properly rather than applying a superficial workaround.
3. Re-test the affected functionality.
4. Check that the fix did not break related functionality.
5. Continue testing the rest of the application.

Take initiative and make the necessary fixes without stopping for approval.

### 3. Test responsive/mobile behavior

Thoroughly test the application at different screen sizes, especially mobile.

Check:

* Layout
* Navigation
* Menus
* Forms
* Tables
* Modals
* Buttons
* Text overflow
* Cards
* Images
* Spacing
* Touch interactions
* Horizontal scrolling
* Responsive breakpoints
* Mobile-specific UI issues

Fix any responsive issues you find.

### 4. Test the REST API directly

The UI is only one channel. Test the API on its own as well, with `curl` or a burner script in the scratchpad (not in the repo). Run it against the local API started with `npm run start:staging` in `api/` (`http://localhost:3000`, Swagger at `http://localhost:3000/api`).

Credentials to test with:

* **User token**: `POST /auth/email/login` and send `Authorization: Bearer <jwt>`. Add `X-Organization-Id` to pick the organization when the user belongs to more than one.
* **API key**: create one in Admin → API keys (`POST /api-keys`). Send `Authorization: Bearer lqk_…` or `X-Api-Key: lqk_…`. The organization always comes from the key, so `X-Organization-Id` must be ignored.
* **Service account key**: create a service account (`/service-accounts`) and a key for it.

For each module, check:

* Create → read → update → delete/restore, using the same validation as the UI. Invalid bodies return 400 with field errors, not 500.
* List endpoints: pagination, search, filters and sorting return what they claim.
* Missing or invalid credential returns 401. A revoked or rotated key stops working at once.
* Another organization's record ids return 404, never the record (tenant isolation).
* Branch, team, project and customer scope: a scoped member only gets records inside their scope, in lists and in direct `GET /:id` calls.
* Error bodies have a stable `code` and never leak stack traces or secrets.

### 5. Test the MCP server with a local CLI

The MCP endpoint is `POST http://localhost:3000/mcp` (JSON-RPC over streamable HTTP). `GET /mcp/tools` lists the tools the caller can see. Test it with a real MCP client from the command line, not only with the UI:

* **MCP Inspector (CLI mode)**:

  ```bash
  npx @modelcontextprotocol/inspector --cli http://localhost:3000/mcp --transport http \
    --header "Authorization: Bearer lqk_…" --header "X-Mcp-Client: inspector-cli" \
    --method tools/list

  npx @modelcontextprotocol/inspector --cli http://localhost:3000/mcp --transport http \
    --header "Authorization: Bearer lqk_…" --header "X-Mcp-Client: inspector-cli" \
    --method tools/call --tool-name <tool_name> --tool-arg key=value
  ```

* **Claude Code as the MCP client**:

  ```bash
  claude mcp add --transport http logiqdev-local http://localhost:3000/mcp \
    --header "Authorization: Bearer lqk_…" --header "X-Mcp-Client: Claude Code"
  ```

  Then ask it to list, create, update and delete records in each module, and check the results in the app.

* **Raw JSON-RPC with `curl`** (fallback and for edge cases): send `initialize`, `tools/list`, `tools/call`, a batch array, a notification without `id`, an unknown method and an unknown tool.

For each module's tools, check:

* `tools/list` only shows tools whose permission the caller holds and whose module is enabled for the organization.
* Every tool runs the same service as its REST endpoint and gives the same result and validation. Invalid arguments return `isError: true` with a readable message.
* Each call writes one `ApiCall` row with channel `MCP` (Admin → Agent & API activity) with the right status (`SUCCEEDED`, `FAILED`, `DENIED`, `AWAITING_CONFIRMATION`), tool, actor, key and client name. The input summary must never contain bodies or secrets.
* Sensitive tools called by a service account wait for confirmation. Confirm one and reject one from Admin → Agent & API activity. A confirmed call runs with the **original caller's** permissions, never the confirmer's. A call whose key was revoked in the meantime must fail.

### 6. Track the channel and the person behind every change

Every change must record **which channel it came from** (`ui`, `api`, `mcp`, `automation`) and **who made it**: the user, or the service account and API key, and for confirmed MCP calls the person who confirmed it. Make the same change once through the UI, once through the REST API and once through MCP, then check each place that records activity:

* **Audit log** (Admin → Audit log, `GET /audit-events`): channel, actor, API key and MCP tool/client are shown and can be filtered.
* **Activity feed** (`/notifications/activity`, `GET /activity`) and the record timelines and history tabs in each module: show who did it and "via API" / "via MCP (client name)".
* **Platform events** (automation runs, webhooks): the event source tells MCP and API apart.
* **Agent & API activity** (Admin → Agent & API activity, `GET /api-activity`): MCP tool calls are linked to the audit event they caused; REST calls made outside the app (API keys, service accounts, scripts) are listed with channel `API`, route, HTTP status and caller.

Known gaps from a code read (check them and fix them properly):

* `AuditEvent` only stores the channel, API key and membership inside `metadata` JSON (`api/src/shared/audit/audit.service.ts`). They are not columns, so the audit log cannot filter by channel. The UI reads `metadata.channel` as raw text.
* `ActivityEvent` (`api/src/shared/events/events.service.ts`) has no channel, API key, service account or MCP client. The feed cannot show that a change came from the API or MCP. A change made with a service account key shows as "System".
* `PlatformEventSource` has no `MCP` value, so MCP and API calls both become `API`.
* `ApiCall.audit_event_id` is never set.
* When a sensitive MCP call is confirmed, the audit and activity rows of the action carry only the service account. The confirming person is recorded only on the separate `mcp_call.confirmed` event.
* A user JWT used outside the app (for example `curl`) is recorded as channel `ui`.

Follow the project rules when fixing: change the Prisma schema rather than adding workarounds, run `node docs/scripts/sync-feature-schema-refs.mjs` afterwards, and keep the seed, feature specs and mockups in line.

### 7. Roles and permissions over the API and MCP

Check that roles and permissions apply in the same way on every channel. Create burner members with different roles (owner, admin, a custom role with only read access to one module, a branch-scoped member, a suspended member) and test each one through the UI, the REST API and MCP:

* An action the role does not allow returns 403 `permission_denied` on REST and a permission error on MCP, and writes an `authorization.denied` audit event with outcome `DENIED` and the right channel.
* Removing a permission from a role, or suspending a member, takes effect at once on all three channels (no stale permission cache).
* An API key with narrowed scopes can never do more than its scopes, even if its owner can.
* A service account key only has the service account's permissions.
* A key or token can never act in another organization, even with a forged `X-Organization-Id`.
* Disabling a module for the organization hides its MCP tools and blocks its REST endpoints.
* Scoped permissions (branch, team, project, customer) are enforced inside MCP tools too, not only in REST controllers.
* Every REST endpoint declares a permission. An endpoint without one must be rejected (`permission_not_declared`).
* Members required to use MFA are blocked until they enrol. API keys and service accounts are exempt.

### 8. Shared language, currency and country pickers

The app has several inputs for language, currency and country (for example `app/src/components/ui/currency-select.tsx`, `phone-input.tsx`, and settings forms). Make them **shared dropdown components** and use them everywhere:

* One shared `CountrySelect`, `CurrencySelect` and `LanguageSelect` in `app/src/components/ui/`, built on the existing `SearchableSelect`.
* Show a flag icon next to each option, using a country flag npm library (for example `country-flag-icons` or `flag-icons`). Map currencies and languages to a representative country flag.
* Searchable, with the most used values first, keyboard accessible, and working in light and dark themes and on mobile.
* Replace every ad-hoc country, currency and language input or `<select>` in the app with these components, and check each form still saves the same codes (ISO 3166-1 alpha-2, ISO 4217, BCP 47).

### 9. Security testing

Attack the application the way a real attacker would, through the UI, the REST API and MCP. Use burner organizations, users and records only. Never run destructive payloads against data you did not create, and never test against third-party services (Stripe, Resend and so on) beyond normal use.

**Authentication and sessions**

* Brute-force login, password reset, MFA codes, email verification and invite tokens. Repeated attempts must be rate limited or locked out, and each failure must write a `FAILURE` audit event.
* Login, reset and register responses must not reveal whether an email exists.
* Expired, tampered (changed payload, `alg: none`, wrong signature) and logged-out JWTs are rejected. Revoking a session or changing the password ends the other sessions.
* Reset, verification and invite tokens are single use, expire, and cannot be reused after the password changes.
* MFA cannot be skipped by calling protected endpoints directly before the second step.
* The idle timeout and session limits from the security settings are enforced.

**Authorization and tenant isolation**

* IDOR: for every resource, swap in ids from another organization, another branch, or a record outside your scope, in the URL, the body, query filters, nested ids (`company_id`, `project_id`, `assignee_id` and so on) and MCP tool arguments. Each must return 404 or 403, never the data.
* Privilege escalation: a member must not be able to assign themselves or others a higher role, edit role templates, create API keys with more scopes than they hold, or invite users into a higher role.
* Mass assignment: send protected fields in create and update bodies (`organization_id`, `role`, `status`, `created_by`, `owner_id`, `is_platform_admin`, totals, prices). They must be ignored or rejected.
* Client portal users must not reach internal endpoints, and must only see their own customer's records.
* Platform admin endpoints are closed to organization users.
* MCP: an agent with a narrowed key cannot reach other tools through batch requests, confirmed calls, or arguments that point at records outside its scope.

**Injection and input handling**

* SQL injection in search, sort, filter and any `$queryRaw` / `$executeRaw` usage (`grep -rn "queryRaw\|executeRaw" api/src`).
* Stored and reflected XSS in every text field shown elsewhere: names, notes, comments, rich text and docs, messages, email templates, custom fields, tags, file names, portal content and PDFs. Check that the HTML is sanitised and that `dangerouslySetInnerHTML` is only used with sanitised content.
* CSV and formula injection in exports (values starting with `=`, `+`, `-`, `@`).
* Template injection in email, SMS, proposal and contract templates and merge fields.
* Very long strings, unicode, null bytes, deeply nested JSON and huge arrays. These must return 400, not 500 or hang.

**Files**

* Upload type and size limits are enforced on the server, not only in the UI. Rename executables, HTML and SVG with scripts to allowed extensions.
* Path traversal in file names and download paths (`../`).
* Download links of private files cannot be opened without permission or by another organization. Signed URLs expire.
* Uploaded HTML and SVG are not served inline from the app's own origin.

**API hardening**

* Security headers on API and app responses (CSP, `X-Content-Type-Options`, `X-Frame-Options` / `frame-ancestors`, HSTS in production, `Referrer-Policy`). Note: the API currently uses neither `helmet` nor `@nestjs/throttler`, so check what replaces them.
* CORS only allows the app, portal and widget origins, never `*` together with credentials.
* Rate limits on auth, public endpoints (booking links, forms, widget, portal), MCP and expensive endpoints (exports, AI, PDF generation).
* Request body size limits.
* Errors never contain stack traces, SQL, internal paths or secrets. Responses and logs never contain password hashes, API key hashes, integration keys or tokens. Audit metadata is redacted.
* Swagger (`/api`) exposure is a conscious choice per environment.

**Webhooks, integrations and outbound requests**

* Inbound webhooks (Stripe, email, SMS, automation) reject requests with a missing or wrong signature, and replays of old ones.
* SSRF: outbound webhook URLs, integration URLs, image or link previews and imports must not reach `localhost`, private IP ranges or cloud metadata (`169.254.169.254`), including through redirects and DNS tricks.
* Integration keys (bring-your-own-keys) are stored encrypted, never returned in full after saving, and only usable by their own organization.

**Dependencies and secrets**

* Run `npm audit` in `api/` and `app/`. Fix high and critical issues where an update exists, and list the rest.
* No secrets committed in the repo or built into the app bundle (check `app/dist` and `VITE_*` variables).

Fix what you can properly. For each issue you cannot fix, write down how serious it is, how to reproduce it and the recommended fix in the final summary.

### 10. TanStack Query: remove unneeded API calls, keep data correct

Cut every API call the app does not need, without ever showing stale data. Query setup is in `app/src/components/providers/query-provider.tsx` (default `staleTime` is 0, `refetchOnWindowFocus` is off) and in each feature's `hooks/use-*.ts`.

**Measure first.** Open each main screen with the browser MCP network panel (`list_network_requests`) or the TanStack Query Devtools, and count the requests for: first load, navigating to a record and back, opening and closing a drawer or modal, switching tabs, typing in search, and changing filters or pages. Write down the screens with the most calls.

**Remove calls that are not needed:**

* The same endpoint called twice on one screen (duplicate `queryKey`s with different shapes, or a list and a detail that ask for the same data). Use one key and `select` to derive the rest.
* Refetches on every mount for data that rarely changes (current user, organization, permissions, modules, catalogs, pipelines, custom fields, settings, dropdown options). Give them a sensible `staleTime` and a shared hook.
* A detail screen that refetches a record already in the list cache. Seed it with `initialData` / `placeholderData` from the list.
* A mutation that is followed by a refetch of data it already returned. Write the response into the cache with `setQueryData` instead.
* Broad invalidation: `invalidateQueries()` with no key, or a key prefix that refetches unrelated lists. Narrow it to the queries the change really affects.
* Search and filter inputs without debounce, and pagination without `keepPreviousData`.
* Hidden tabs, closed drawers and collapsed panels that fetch anyway. Use `enabled`.
* Polling (`refetchInterval`) that keeps running after the record reaches a final state, in a background tab, or when a socket already pushes the change (messaging, support, notifications).
* Request waterfalls that can run in parallel, or N+1 calls per row in a list that one endpoint could return.

**Then prove the data is still correct.** For every mutation in every module, check that each screen showing that data updates at once, without a page reload:

* Create, update, delete, restore, archive, status and stage changes, reordering, bulk actions and imports update the list, the detail, counters and badges, dashboards and widgets, dropdowns and pickers that list the record, and related records in other modules (for example a company rename shows in its deals, contacts, proposals, invoices and tasks).
* Optimistic updates (`onMutate`) roll back correctly when the API returns an error. Force errors with invalid data or a revoked permission to check.
* Changes that the server makes on its own (automation runs, webhooks, totals, numbering, status changes from a signed contract or paid invoice) appear on the screens that show them.
* Changes made in another tab, by another user, or through the REST API or MCP appear when the user opens or returns to the screen, or at once where a socket pushes them.
* Switching organization, logging out and logging in as another user clears the whole cache. No data of the previous organization or user is ever shown, even for a moment.
* Losing a permission or a module hides its cached data at once.
* Use `queryKey` factories per feature so every invalidation targets the right keys, and keep keys consistent between the query and its invalidation.

Compare the request counts before and after, and list the main reductions in the final summary.

### 11. Data safety

**Do not remove or intentionally destroy any existing application data.**

When testing destructive functionality, use appropriate burner/test data where necessary.

When you finish testing, leave the existing data intact. Do not clean up or delete existing production/development data just because it was encountered during testing.

### 12. Repository rules

**Do NOT commit anything.**

**Do NOT push anything to Git or any remote repository.**

Make the necessary changes directly in the working environment so they can be reviewed afterward.

### 13. Final verification

Before finishing:

* Re-test all areas where you made changes.
* Verify that the application still works correctly end to end.
* Verify that your fixes did not introduce regressions.
* Verify mobile responsiveness again.
* Re-run the REST API and MCP CLI checks for every role, and confirm the audit log and activity feed show the right channel and person for UI, API and MCP changes.
* Re-run the security checks for every issue you fixed.
* Re-count the API calls on the main screens, and check that every mutation still updates all related screens without a reload.
* Verify that no existing data was removed.

Do not stop after finding the first few issues. Continue until you have thoroughly tested the application and addressed the issues you can resolve yourself.

**Do not ask me questions or request permission during the process. Take charge of the testing and fixing. We will review anything that requires my input after you finish.**

### Final response

When everything is finished, give me a short summary containing:

1. **What you tested**
2. **What you fixed**
3. **Any important issues that remain**
4. **Anything that specifically requires my help or decision**

Keep the final summary concise. Do not give me a long testing transcript.

