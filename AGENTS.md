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

## Local development

For local API work, use `.env.staging` (`npm run start:staging` in `api/`), not `.env.local` — `.env.local` has empty/placeholder integration keys (e.g. `RESEND_API_KEY`), so flows like email sending fail locally with it. `.env.staging` has working keys.

## Development stage — no real data, clean fixes only (all of `api/**`, `app/**`, `docs/**`)

This project is in **development with no real data**. Every database (local, staging) holds only seed or test data and can be wiped at any time.

- Prefer the **clean, correct fix** over a workaround. Do big refactors when they are the right fix: rename or drop tables and columns, split or merge models, change enums and types, restructure relations.
- Never keep legacy columns, compatibility shims, dual-write code, "deprecated" fields, backfill scripts or data-preserving migration steps just to protect existing rows. Delete the old thing.
- Destructive migrations are fine. Do not add guards for existing data unless the user asks. Resetting the database and re-seeding is an acceptable way to apply a change.
- Do not add feature flags, fallbacks or "temporary" code paths to avoid a schema change. Change the schema.
- Still keep the schema, migrations, generated client, seed (`api/prisma/seed/**`), feature specs and mockups consistent with each other in the same change.
- This stops applying once the user says the product has real customers or production data.

## UI mockups (`app/mockups/**`)

Every module has a schema-aligned mockup under `app/mockups/modules/NN-name/` (NN = number of `docs/features/NN-*.md`). Before building a screen in `app/`, open `app/mockups/index.html` (catalog of all screens) or the module's `README.md`, then read the screen function: its comment block gives route, permission keys, API, MCP tool, data, states and audit events. Shared shell and styles are in `app/mockups/core/`. Folder guide: `app/mockups/README.md`.
