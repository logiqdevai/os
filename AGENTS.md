## API rules (`api/**`)

@.cursor/rules/api-code-structure-and-best-practices.mdc

## App rules — HeroUI starter (`app/**`)

@.cursor/rules/app-code-structure-and-best-practices.mdc

## App rules — shadcn/ui starters (`react-starter/**`, `nextjs-app/**`)

@.cursor/rules/app-shadcn-code-structure-and-best-practices.mdc

## Roles, permissions and access channels — every feature (`api/**`, `app/**`, `react-starter/**`, `nextjs-app/**`)

@.cursor/rules/roles-and-permissions-in-every-feature.mdc

Build every feature with roles, permissions, scope and tenant isolation from the first commit, and for every access channel at once: UI, REST API, MCP tools, API keys, service accounts, webhooks and automation. Permission keys go in the catalog, role templates are updated, and everything goes through the central authorization service (`docs/features/01-users-organizations-permissions.md` §136, built first). Never add any of this later. Each feature spec has a generated "Access channels & permissions" block.

## Light/dark theme — every UI section (`app/**`, `react-starter/**`, `nextjs-app/**`, `app/mockups/**`)

Always build every UI section with light and dark theme support by default. Use theme tokens / semantic colors (never hard-coded colors), and check both themes before considering a section done. Never add dark mode later.

## Feature specs ↔ database (`docs/features/**`)

Each feature spec has a generated **"Data model (Prisma)"** section near the top. It lists the tables the module owns (with schema line links), the tables it reuses from other modules, the platform tables (audit events, custom fields, tags, notes, numbering, signatures, webhooks) and the plain-id references between modules. Read it before you implement a feature in `api/` or `app/`. Reuse the existing models, services and endpoints of the owning module. Never redefine a table or build a parallel service for something another module owns.

After any change to `api/prisma/schema.prisma`, run `node docs/scripts/sync-feature-schema-refs.mjs` to refresh those sections. Don't edit them by hand.

## Guide (product documentation) — every user-facing change (`api/src/assets/help/**`)

The in-app Guide (`/guide`, public) and the AI assistant answer from the Markdown articles in `api/src/assets/help/<category>/<slug>.md` (format: `api/src/assets/help/_authoring.md`). When a change adds, renames or removes a screen, button, field, permission or MCP tool, update the matching articles in the same change. After changing app routes or nav, run `npm run help:app-map` in `api/`; always finish with `npm run help:check` (checks links, permission keys, MCP tool names and related slugs).

## OpenAPI — every endpoint change (`api/src/**/*.controller.ts`, `*.dto.ts`)

The REST API reference (`/api`, `/api-json`, and the committed `api/openapi.json`) is built by `api/src/openapi/openapi.ts` from decorators, the swagger plugin metadata (`src/openapi/plugin-metadata.ts`), response schemas derived from handler return types (`src/assets/openapi/responses.json`) and the Zod schemas of Zod pipes. Every handler needs `@ApiOperation({ summary })` and its controller `@ApiTags`. Two DTO classes with the same name need `@ApiSchema({ name: '<Module><Name>' })` on one of them. After adding or changing endpoints, DTOs or what a handler returns, run `npm run openapi:generate` in `api/` (slow: it type-checks the whole program) and commit the regenerated files. `npm run openapi:check` fails on a missing summary or tag, a duplicate schema name or a stale `openapi.json`.

## Local development

For local API work, use `.env.staging` (`npm run start:staging` in `api/`), not `.env.local` — `.env.local` has empty/placeholder integration keys (e.g. `RESEND_API_KEY`), so flows like email sending fail locally with it. `.env.staging` has working keys.

## Schema changes — always migrate staging, then test (`api/prisma/**`)

When a feature changes `api/prisma/schema.prisma`, apply the change to the **staging database in the same task, without asking**, then test the feature against it. Never leave a schema change unapplied or untested. Run everything in `api/`:

1. Add a new migration in `api/prisma/migrations/` (never edit one that has been applied). Run `npx prisma generate` and `node docs/scripts/sync-feature-schema-refs.mjs` (see above).
2. Check what is pending: `npx dotenv run -q -f .env.staging -- npx prisma migrate status`. If it lists migrations that are not part of your change (another session's work in progress), stop and ask before deploying, because `migrate deploy` applies all of them.
3. Apply: `npx dotenv run -q -f .env.staging -- npx prisma migrate deploy`.
4. If the change touches the permission catalog, role templates or other seeded data (`api/prisma/seed/**`), run `npx dotenv run -q -f .env.staging -- npx prisma db seed` (idempotent). Then run `INCR authz:v:<organizationId>` for every organization in the shared Redis (`REDIS_URL` in `.env.staging`), or browsers keep the old permission sets for up to 5 minutes.
5. Test the feature end to end against staging: a local API on `.env.staging` (`npm run start:staging`, or a build on a free port), the app pointed at it, and a click-through in the browser with a test account (see `PROGRESS.md`).

Staging is also the database of the live site (os.logiqdev.com). Migrations still go to staging right away (development stage, see below). When a migration drops or renames something the deployed code still reads, say so in your reply, because the live site breaks until that code is pushed. Pushing still needs the user's go-ahead.

## Development stage — no real data, clean fixes only (all of `api/**`, `app/**`, `docs/**`)

This project is in **development with no real data**. Every database (local, staging) holds only seed or test data and can be wiped at any time.

- Prefer the **clean, correct fix** over a workaround. Do big refactors when they are the right fix: rename or drop tables and columns, split or merge models, change enums and types, restructure relations.
- Never keep legacy columns, compatibility shims, dual-write code, "deprecated" fields, backfill scripts or data-preserving migration steps just to protect existing rows. Delete the old thing.
- Destructive migrations are fine. Do not add guards for existing data unless the user asks. Resetting the database and re-seeding is an acceptable way to apply a change.
- Do not add feature flags, fallbacks or "temporary" code paths to avoid a schema change. Change the schema.
- Still keep the schema, migrations, generated client, seed (`api/prisma/seed/**`) and feature specs consistent with each other in the same change, and apply the migration to staging (see "Schema changes" above).
- This stops applying once the user says the product has real customers or production data.

## UI mockups (`app/mockups/**`)

Every module has a schema-aligned mockup under `app/mockups/modules/NN-name/` (NN = number of `docs/features/NN-*.md`). Before building a screen in `app/`, open `app/mockups/index.html` (catalog of all screens) or the module's `README.md`, then read the screen function: its comment block gives route, permission keys, API, MCP tool, data, states and audit events. Shared shell and styles are in `app/mockups/core/`. Folder guide: `app/mockups/README.md`.
