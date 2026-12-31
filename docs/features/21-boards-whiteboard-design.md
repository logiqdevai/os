# Boards (Whiteboards, Diagrams & Design)

> Linear: not created yet · Status: Backlog

> **Canonical for:** collaborative visual work inside the OS: infinite-canvas whiteboards (Excalidraw-style sketching, sticky notes, workshops), technical diagrams with diagram-as-code (Eraser-style flowcharts, sequence, ERD and cloud architecture diagrams), and UI design files (Figma-style frames, auto layout, components, variables, prototypes and developer handoff) that are compatible with Figma (`.fig` import/export, clipboard). Owns boards, their canvas content, real-time multiplayer editing, board sharing (private, shared and organization-public boards), board comments, versions, templates and shared component libraries.
>
> **Boundaries:** [17 Documents](./17-documents-file-management.md) owns file storage: images, fonts, imported `.fig` files and exports are Documents, referenced by id. [15 Business Docs](./15-notion-business-docs.md) owns long-form pages; a page can embed a board, and a board's side document (§10) is board content, not a wiki page. [12 Messaging](./12-messaging-team-communication.md) owns chat; a board link shared in a channel gets a live preview there. [06 Tasks](./06-task-management.md) owns the only Task entity; a sticky note, comment or frame can be converted into a Task and keeps a link to it. [14 Notifications](./14-notifications-activity-center.md) delivers every notification; Boards only emits events. [19 Calendar](./19-calendar.md) owns meetings; a meeting can link a board as its workspace. Boards are **never** visible outside the organization: no public links, no anonymous access, no Customer Portal surface (decision 2026-12-27).
>
> **Depends on:** [01 Users, Organizations & Permissions](./01-users-organizations-permissions.md) (LOG-406) for Members, Teams, Branches, External Collaborator / Guest memberships (§77–78), API keys and service accounts (§75–76), integrations (§156–161), offboarding transfer (§131) and the central authorization service (§136) · [17 Documents](./17-documents-file-management.md) (LOG-407) for assets, imports and exports · [14 Notifications](./14-notifications-activity-center.md) (LOG-403) · [20 Automation Engine](./20-automation-engine.md) (LOG-410) for events, triggers, actions and webhooks · the shared AI layer (Product Specification §6) for AI diagram and design generation.
>
> **Consumed by:** 05 Projects (project Boards tab: architecture, user flows, designs), 06 Tasks (board and frame links on a task, "convert to task", ready-for-dev status), 12 Messaging (link previews, "open board" from a channel), 15 Business Docs (board embeds in pages), 19 Calendar (board linked to a meeting), 02 CRM (discovery workshop boards on a deal), AI assistants and external agents through MCP (§21).

<!-- schema-refs:start -->

## Data model (Prisma)

> Generated from [`api/prisma/schema.prisma`](../../api/prisma/schema.prisma) by `node docs/scripts/sync-feature-schema-refs.mjs` — do not edit by hand.
> Before implementing API or app code for this module, read these models in the schema and reuse the existing
> tables, enums and services of the modules listed under "Reuses". Never redefine a table owned by another module.

**Platform tables to reuse, not rebuild:** `audit_events` (activity & change history, [01](./01-users-organizations-permissions.md)) · `custom_field_definitions` (custom fields, [02](./02-crm-sales-management.md)) · `taggings` (tags, [02](./02-crm-sales-management.md)) · `saved_views` (saved views, [02](./02-crm-sales-management.md)) · `crm_notes` (notes, polymorphic by entity type, [02](./02-crm-sales-management.md)) · `number_sequences` (document numbering, [03](./03-proposal-quotation-generator.md)) · `signature_requests` (e-signatures, [04](./04-contracts.md)) · `provider_webhook_events` (idempotent provider webhooks, [08](./08-financial-management-stripe-integration.md))

### Owned tables (28)

| Model | Table | Schema line | Purpose |
| -- | -- | -- | -- |
| `BoardSettings` | `board_settings` | [L23223](../../api/prisma/schema.prisma#L23223) | 21 §12, §13 — organization policy for Boards (one row per organization; defaults when missing). |
| `BoardSpace` | `board_spaces` | [L23247](../../api/prisma/schema.prisma#L23247) | 21 §4 — team space: boards created in it start with its members' roles. |
| `BoardSpaceMember` | `board_space_members` | [L23275](../../api/prisma/schema.prisma#L23275) | 21 §4 — principal + role in a space. |
| `BoardFolder` | `board_folders` | [L23292](../../api/prisma/schema.prisma#L23292) | 21 §4 — nested folder in a space, or in a member's personal area (space_id null, owner_membership_id set). |
| `Board` | `boards` | [L23320](../../api/prisma/schema.prisma#L23320) | 21 §2, §12 — a board: metadata, sharing settings and one live collaborative document (board_document_updates + board_snapshots). Templates are boards with is… |
| `BoardPage` | `board_pages` | [L23404](../../api/prisma/schema.prisma#L23404) | 21 §2 — page metadata mirrored from the document for lists and ?page= deep links. |
| `BoardDocumentUpdate` | `board_document_updates` | [L23420](../../api/prisma/schema.prisma#L23420) | 21 §9 — append-only Yjs (V2) updates after the latest snapshot; id orders them. Written before broadcast. |
| `BoardSnapshot` | `board_snapshots` | [L23438](../../api/prisma/schema.prisma#L23438) | 21 §9 — compacted Yjs (V2) state including every update with id <= upto_update_id. |
| `BoardVersion` | `board_versions` | [L23453](../../api/prisma/schema.prisma#L23453) | 21 §13 — immutable snapshot of the whole board. AUTO expires (retention), NAMED kept, RESTORE marks a restore. |
| `BoardShare` | `board_shares` | [L23475](../../api/prisma/schema.prisma#L23475) | 21 §12 — explicit grant of a board role to a member, team, branch, project's members or service account. |
| `BoardAccessRequest` | `board_access_requests` | [L23494](../../api/prisma/schema.prisma#L23494) | 21 §12 — "Request access" from a member who opened a board link without access. |
| `BoardComment` | `board_comments` | [L23515](../../api/prisma/schema.prisma#L23515) | 21 §11 — comment pinned to the canvas (point, node or frame) or a reply (parent_id). |
| `BoardCommentReaction` | `board_comment_reactions` | [L23549](../../api/prisma/schema.prisma#L23549) | 21 §11 — emoji per member per comment. |
| `BoardRecordLink` | `board_record_links` | [L23563](../../api/prisma/schema.prisma#L23563) | 21 §16 — board or node → platform record (RecordEntityType + id), so each module shows its boards. |
| `BoardAsset` | `board_assets` | [L23581](../../api/prisma/schema.prisma#L23581) | 21 §9 — image / font used on a board: content hash → Document (17). Never stored in the Yjs document. |
| `BoardFavorite` | `board_favorites` | [L23597](../../api/prisma/schema.prisma#L23597) | 21 §4 — starred boards. |
| `BoardView` | `board_views` | [L23611](../../api/prisma/schema.prisma#L23611) | 21 §4 — opens per member, for Recent (90 days). |
| `BoardSearchEntry` | `board_search_entries` | [L23626](../../api/prisma/schema.prisma#L23626) | 21 §9 — derived searchable text per node (text content, layer / frame / component names), refreshed asynchronously. |
| `BoardTransferJob` | `board_transfer_jobs` | [L23644](../../api/prisma/schema.prisma#L23644) | 21 §15 — import / export job: sources and results are Documents (17). |
| `BoardReview` | `board_reviews` | [L23672](../../api/prisma/schema.prisma#L23672) | 21 §11 — design review: selected frames sent to reviewers, who approve or request changes per frame. |
| `BoardReviewDecision` | `board_review_decisions` | [L23699](../../api/prisma/schema.prisma#L23699) | 21 §11 — one reviewer's decision on one frame, tied to the version they saw. |
| `BoardFrameStatus` | `board_frame_statuses` | [L23717](../../api/prisma/schema.prisma#L23717) | 21 §7 — frame dev status mirrored out of the document for tasks, lists and automation. |
| `BoardLibrary` | `board_libraries` | [L23743](../../api/prisma/schema.prisma#L23743) | 21 §7 — a board published to the organization as a library of components, styles and variables. |
| `BoardLibraryVersion` | `board_library_versions` | [L23766](../../api/prisma/schema.prisma#L23766) | 21 §7 — immutable published payload of a library: the source document state and a manifest of its assets. |
| `BoardLibrarySubscription` | `board_library_subscriptions` | [L23785](../../api/prisma/schema.prisma#L23785) | 21 §7 — a board using a library; pending update when the library's latest version is newer than the accepted one. |
| `BoardVoteSession` | `board_vote_sessions` | [L23803](../../api/prisma/schema.prisma#L23803) | 21 §5 — time-boxed vote on a whiteboard: N votes per person, named or anonymous, counts shown on the stickies. |
| `BoardVote` | `board_votes` | [L23824](../../api/prisma/schema.prisma#L23824) | 21 §5 — votes one member put on one node in a session. |
| `BoardPlugin` | `board_plugins` | [L23840](../../api/prisma/schema.prisma#L23840) | 21 §28 — organization plugin: a Figma Plugin API script with typed inputs, run from the Plugins menu or as a canvas tool (widget). |

**Owned enums (14):** `BoardKind`, `BoardGeneralAccess`, `BoardRole`, `BoardPrincipalType`, `BoardAccessRequestStatus`, `BoardVersionKind`, `BoardTransferDirection`, `BoardTransferFormat`, `BoardTransferStatus`, `BoardReviewStatus`, `BoardReviewDecisionKind`, `BoardFrameDevStatus`, `BoardVoteSessionStatus`, `BoardPluginPlacement`

### Reuses from other modules (foreign keys)

| Module | Model (table) | Referenced by |
| -- | -- | -- |
| [01](./01-users-organizations-permissions.md) | `Organization` (`organizations`) | `Board.organization`, `BoardFolder.organization`, `BoardLibrary.organization`, `BoardPlugin.organization` +3 more |

**Reused enums:** `RecordEntityType` ([02](./02-crm-sales-management.md))

### Referenced by other modules

- [01](./01-users-organizations-permissions.md): `Organization`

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

**Permission keys in the catalog today:** none. Add `<module>.<resource>.<action>` keys to `api/prisma/seed/permission-catalog.ts` for every resource this module introduces.

Definition of done for each resource of this module: permission keys in the catalog and in the role templates, seed re-run, REST endpoint, MCP tool, service-account and API-key access verified, webhook events and automation triggers declared, audit events written, tests for allow / deny / wrong scope / wrong organization.

<!-- access-channels:end -->

## 1. Purpose

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Boards is the visual workspace of the OS: one app where an organization's members sketch ideas, draw precise technical diagrams and design user interfaces together in real time, then link that work to the projects, tasks, deals and pages it belongs to.

It combines three tools that agencies usually pay for separately:

| Mode | Inspired by | Used for |
| -- | -- | -- |
| **Whiteboard** | Excalidraw, FigJam | Brainstorming, workshops, retros, discovery sessions, quick sketches, hand-drawn explanations |
| **Diagram** | Eraser | Architecture, flowcharts, sequence diagrams, ERDs, cloud diagrams, written as code or drawn, generated by AI |
| **Design** | Figma | Wireframes, UI design, component libraries, clickable prototypes and developer handoff, round-tripping with Figma |

Core rules:

* **Part of the OS, not a separate product.** Boards uses the organization's Members, Teams, Branches, Projects, roles and permission keys (01), stores files in Documents (17), notifies through 14, automates through 20 and links to every other module's records (§16). There is no separate account, workspace or billing.
* **Only signed-in people of the organization.** Every reader and editor is an authenticated user with a membership in the organization (or an API key / service account of it). There are no public links, no anonymous viewers and no Customer Portal access.
* **One board, one canvas engine.** The three modes are tool sets over the same Figma-compatible scene graph (§3). A design file can hold a sticky-note retro and a diagram-as-code block on the same canvas. A board's `kind` only picks the default tools, template gallery and toolbar.
* **Real-time first.** Every board is multiplayer by default. There is no save button and no file locking; every edit syncs live and survives offline gaps.
* **Figma-compatible by design.** The document model mirrors Figma's (pages, frames, auto layout, components, instances, variables, styles), so `.fig` files and Figma clipboard data come in and go out without a lossy translation layer (§8).
* **Every channel, one permission model.** UI, realtime socket, REST API, MCP tools, API keys, service accounts and automation all go through the central authorization service (01 §136) and the per-board role (§12).

## 2. Core Concepts

<!-- schema-section:start -->
> **Schema:** `Board` ([boards](../../api/prisma/schema.prisma#L23320)) · `BoardPage` ([board_pages](../../api/prisma/schema.prisma#L23404))
<!-- schema-section:end -->

### Board

The top-level object: a title, an owner, a `kind` (WHITEBOARD, DIAGRAM, DESIGN), a location (personal area or a team space folder), sharing settings and one live collaborative document. A board has one or more **pages** (tabs, like Figma pages), each with its own infinite canvas.

### Page

A canvas inside a board with its own layers, background and grid settings. Pages can be reordered, duplicated and renamed ("Research", "Wireframes", "Hi-fi", "Archive").

### Node (layer)

Anything on the canvas: frame, group, section, rectangle, ellipse, polygon, star, line, vector path, text, image fill, component, component set, instance, boolean operation, connector, sticky note, stamp, diagram-as-code block, embed card. Node types and properties follow the Figma document model (§3); whiteboard-only kinds (sticky, connector, stamp, hand-drawn style, diagram block, record card) are stored as standard nodes plus Boards metadata in plugin data (`logiq.*` namespace) so they survive a `.fig` round trip as plain shapes.

### Frame

A rectangular container (artboard) with a size preset (desktop, tablet, mobile, A4, slide 16:9, social posts or custom). Frames clip their children, hold auto layout and constraints (§7), and are the unit of prototyping, export, review and developer handoff.

### Component, instance, variant

A reusable design element. Instances follow the main component and keep overrides; variants are grouped in a component set with properties. Compatible with Figma components.

### Library

A published set of components, styles and variables (design tokens with modes such as Light / Dark) that other boards of the organization subscribe to.

### Share

An explicit grant of a board role (§12) to a principal of the organization: a Member, a Team, a Branch, or all members of a Project.

### Version

An immutable snapshot of the whole board: automatic checkpoints while editing, plus named versions ("Design review 2").

### Presence

The live state of each person on a board: cursor, current page, selection, viewport, color and "following" target. Ephemeral, never stored as board content.

## 3. Engine & Building Blocks

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

**Decision (2026-12-27):** build on the open-source **OpenPencil** engine packages instead of writing the canvas engine from scratch, and write our own React UI on top. If a package stops fitting, the adapter boundary below lets us replace it with our own implementation, keeping the same document model.

### Why OpenPencil

[OpenPencil](https://github.com/open-pencil/open-pencil) is an open-source, Figma-compatible design editor (MIT, ~11k GitHub stars, Bun monorepo). Its engine is split into framework-agnostic npm packages (all `0.19.x` at the time of writing; the editor UI itself is Vue, which we do **not** use):

| Package | License | What we use it for |
| -- | -- | -- |
| `@open-pencil/scene-graph` | MIT | The document model: Figma-shaped nodes, pages, components, variables |
| `@open-pencil/core` | MIT | Framework-agnostic editor (`createEditor`): selection, undo, tools, clipboard, vector conversion, document I/O, Figma Plugin API compatibility layer, AI/MCP tool definitions |
| `@open-pencil/canvaskit` | BSD-3-Clause | Skia (CanvasKit WASM) renderer, GPU-accelerated via WebGL (WebGPU later) |
| `@open-pencil/taffy` | MIT | Taffy (Rust → WASM) flexbox and CSS grid layout: auto layout |
| `@open-pencil/kiwi`, `@open-pencil/fig` | MIT | Read and write Figma `.fig` files and Figma's Kiwi clipboard format |
| `@open-pencil/collab` | MIT | Yjs CRDT ↔ scene-graph sync with a pluggable room transport |
| `@open-pencil/mermaid`, `@open-pencil/drawio` | MIT | Mermaid and draw.io readers/writers for diagram import/export |
| `@open-pencil/cli`, `@open-pencil/mcp` | MIT | Reference for headless operations and MCP tool design (we implement our own MCP tools in the API, §21) |

Other MIT building blocks: `yjs`, `y-protocols`, `y-indexeddb` (CRDT, awareness, offline cache), `rough.js` (hand-drawn rendering, emitted as Skia paths), `perfect-freehand` (pressure strokes), `elkjs` (auto-layout of diagrams), `@excalidraw/excalidraw` **utilities only** for `.excalidraw` import (the Excalidraw editor itself is not embedded).

### Alternatives considered

| Option | Why not as the engine |
| -- | -- |
| tldraw SDK | Production use needs a paid license key (watermark-free commercial license); internal company use counts as commercial. No Figma-level design tools. |
| Excalidraw (MIT) | Great whiteboard UX and our reference for it, but its element model has no auto layout, components, variables or `.fig` compatibility; embedding two engines would split the document model. |
| Konva / PixiJS / Fabric.js | Rendering libraries only: we would still have to build the scene graph, layout, text, `.fig` I/O and CRDT mapping ourselves. |
| Fully custom engine | Largest effort and slowest path to Figma compatibility. Remains the fallback behind the adapter if OpenPencil does not hold up. |

### How we integrate it

* **Pinned and wrapped.** Installed from npm at exact pinned versions (no ranges; decision §29.7; 0.x moves fast); all engine calls go through one adapter in the app (`BoardEngine`: load, render, tools, selection, undo, export, import) and one in the API (`HeadlessBoardEngine`). The rest of the code never imports `@open-pencil/*` directly. Upgrades are a deliberate change with the visual regression suite (§24).
* **Fork-ready.** If we need a fix upstream does not take, we fork the package under our scope (MIT allows it) and keep the attribution and license notices. Contributions go upstream when possible.
* **Our own React UI.** The app (HeroUI, light/dark tokens) renders the toolbar, layers panel, inspector, comments, sharing, presence and code panel; the engine owns the `<canvas>`.
* **Our own realtime server.** OpenPencil's peer-to-peer (Trystero/WebRTC) and cloud transports are not used. We implement its `CollabRoomTransport` over the platform's realtime stream (SSE) plus REST posts (§9), so every update is authorized, persisted and audited by the API.
* **Headless in the API.** The same scene-graph, fig, kiwi and collab packages run in Node for REST/MCP edits, `.fig` import/export, thumbnails and exports (CanvasKit runs in Node too), so API and MCP callers never need a browser.
* **Whiteboard and diagram extensions** are our code on top: hand-drawn style (rough.js paths), sticky notes, connectors with binding and orthogonal routing, stamps and voting, diagram-as-code blocks, record cards.

### Performance targets

| Metric | Target |
| -- | -- |
| Render | 60 fps pan/zoom with 20,000 nodes on a 2022 laptop (GPU rendering, viewport culling, tiled caching of static layers) |
| Edit-to-remote-screen latency (same region) | p95 < 150 ms |
| Concurrent editors on one board | 50 editors, 300 viewers |
| Board open | p95 < 1.5 s for 5,000 nodes (snapshot + lazy page loading + engine WASM cached by the service worker) |
| `.fig` import | 50 MB file in < 30 s as a background job |
| Data loss | none for acknowledged updates |

Engine WASM (CanvasKit, Taffy) is lazy-loaded only on board routes so the rest of the OS bundle is unaffected.

## 4. Board Kinds, Spaces & Templates

<!-- schema-section:start -->
> **Schema:** `BoardFavorite` ([board_favorites](../../api/prisma/schema.prisma#L23597)) · `BoardFolder` ([board_folders](../../api/prisma/schema.prisma#L23292)) · `BoardSpace` ([board_spaces](../../api/prisma/schema.prisma#L23247)) · `BoardSpaceMember` ([board_space_members](../../api/prisma/schema.prisma#L23275)) · `BoardView` ([board_views](../../api/prisma/schema.prisma#L23611)) · enum `BoardKind` ([L23108](../../api/prisma/schema.prisma#L23108))
<!-- schema-section:end -->

### Board kinds

| `kind` | Default toolbar | Default style | Template gallery |
| -- | -- | -- | -- |
| `WHITEBOARD` | Select, hand, pen, highlighter, shapes, connector, sticky note, text, stamp, eraser | Hand-drawn, handwriting font | Brainstorm, retro, mind map, journey map, SWOT, kanban, workshop agenda, lean canvas |
| `DIAGRAM` | Select, shapes, connectors, icon library, diagram-as-code panel, text | Clean, Inter | Flowchart, cloud architecture (AWS, Azure, GCP), sequence, ERD, org chart, network, process, C4 |
| `DESIGN` | Select, frame, section, shapes, pen, text, image, components, prototype mode, inspect mode | Clean, Inter | Wireframe kit, mobile app, web app, landing page, dashboard, design system starter, slide deck |

The kind can be changed at any time; nothing on the canvas is lost because every tool works on every board.

### Spaces and folders

* **My boards** — the member's personal area, private by default.
* **Team spaces** — per Team, Department or Branch (01), or free-form ("Design system", "Architecture"). A space has members and a default role; boards created in a space start with its sharing.
* **Project boards** — a board can belong to a Project (05). It appears on the project's **Boards** tab and project members get the project's default role on it (configurable per board).
* Nested folders, drag-and-drop, favorites, recent, tags (02 `taggings`), trash (soft delete, restored within the organization's recovery window, then purged).

### Templates

* Built-in templates per kind, plus the organization's own templates (`boards.templates.manage`). Any `.fig` file can be imported as a template.
* **Save as template** from a board or from selected frames. Using a template copies its content into a new board.
* Template gallery with search, kind filter, categories, a Featured row and live preview.

## 5. Whiteboard Tools (Excalidraw / FigJam style)

<!-- schema-section:start -->
> **Schema:** `Board` ([boards](../../api/prisma/schema.prisma#L23320)): `facilitation`, `hand_drawn` · `BoardVote` ([board_votes](../../api/prisma/schema.prisma#L23824)) · `BoardVoteSession` ([board_vote_sessions](../../api/prisma/schema.prisma#L23803)) · enum `BoardVoteSessionStatus` ([L23211](../../api/prisma/schema.prisma#L23211))
<!-- schema-section:end -->

* **Infinite canvas** with smooth pan (space-drag, trackpad, middle mouse) and zoom (0.02×–256×, zoom to fit / selection, minimap).
* **Shapes:** rectangle, rounded rectangle, ellipse, diamond, triangle, hexagon, star, cylinder, cloud, speech bubble, arrow block; fill, stroke, width, dash style, corner radius, opacity.
* **Hand-drawn style:** per-node "sloppiness" (architect, artist, cartoonist) and fill style (solid, hachure, cross-hatch), rendered with rough.js (seeded per node so it never jitters); a board-wide toggle switches to clean rendering.
* **Connectors:** straight, elbow (orthogonal) and curved; arrowheads (arrow, triangle, dot, bar, diamond, crow's foot); **binding** to shapes so connectors follow when shapes move; labels on connectors.
* **Pen and highlighter** with pressure (perfect-freehand), smoothing and shape recognition (rough rectangle → offer a clean rectangle).
* **Sticky notes** in a palette, auto-sizing text, author on hover; bulk-create from pasted lines or CSV; cluster by color or author; arrange in a grid.
* **Text** (handwritten, sans, mono), sizes, alignment, bold/italic/strike, links, lists.
* **Images** by upload, paste or drag (stored as Documents, 17), crop, replace, alt text.
* **Record cards and embeds:** platform records (§16) rendered as live cards; links to YouTube, Loom and Google Docs as previews.
* **Stamps, emoji reactions and voting:** time-boxed votes (N per person, named or anonymous among members) with counts shown on the stickies.
* **Facilitation:** timer for everyone, "bring everyone to me", spotlight, lock board for non-facilitators, hide cursors, private mode (stickies hidden from others until revealed).
* **Laser pointer** (fading trail, never stored), **eraser**.
* **Editing basics:** multi-select, marquee, lasso, group, lock, duplicate (Alt-drag), copy/paste between boards (and to/from Figma, §8), align/distribute, rotate, flip, z-order, snap with smart guides, per-person undo (§9).
* **Mind map mode:** Tab adds a child, Enter a sibling, auto-layout of branches, collapse/expand.
* **Keyboard shortcuts** for every tool (cheat sheet on `?`): `V` select, `H` hand, `R` rectangle, `O` ellipse, `L` line, `A` connector, `T` text, `P` pen, `S` sticky, `F` frame, `C` comment.

## 6. Diagrams & Diagram-as-Code (Eraser style)

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

### Drawn diagrams

* **Connectors** with automatic orthogonal routing around shapes, attached to shape ports, re-routed when shapes move.
* **Icon libraries:** AWS, Azure, Google Cloud, Kubernetes, technology logos and UI icons in one searchable panel; organizations upload their own SVG sets (`boards.libraries.manage`).
* **Containers** for VPCs, regions, subnets, swimlanes and bounded contexts; children move with the container.
* **Auto-layout** of a selection (top-down, left-right, layered, radial) with elkjs.

### Diagram-as-code

A **diagram block** is a node whose source is text; the canvas renders it as real nodes inside a locked group. The code panel opens beside the canvas and edits round-trip live: change the code and the diagram updates; drag a node and its position is kept as a layout hint without rewriting the code.

| Type | Example syntax |
| -- | -- |
| Flowchart | `Start > Check stock [shape: diamond] > Ship order` |
| Cloud architecture | `API [icon: aws-lambda]` · `Users DB [icon: aws-rds]` · `API > Users DB: reads` · `VPC { … }` |
| Sequence | `Browser > API: POST /orders` · `API > Stripe: create payment intent` |
| Entity-relationship | `orders { id string pk; customer_id string }` · `orders.customer_id > customers.id` |
| Mind map / tree | indented lines |

* **Mermaid** blocks are first class (via `@open-pencil/mermaid`): import, edit as Mermaid and export (flowchart, sequence, ER, class, state).
* Syntax highlighting, autocomplete for icons and node names, inline errors; a broken line never wipes the last good render.
* **Convert to shapes:** detach a block into editable nodes (one-way).
* **ERD from a schema:** paste a Prisma schema, SQL DDL or dbdiagram file to get an ERD block.
* Theme-aware rendering (§17).

## 7. Design Tools (Figma style)

<!-- schema-section:start -->
> **Schema:** `BoardFrameStatus` ([board_frame_statuses](../../api/prisma/schema.prisma#L23717)) · `BoardLibrary` ([board_libraries](../../api/prisma/schema.prisma#L23743)) · `BoardLibrarySubscription` ([board_library_subscriptions](../../api/prisma/schema.prisma#L23785)) · `BoardLibraryVersion` ([board_library_versions](../../api/prisma/schema.prisma#L23766)) · enum `BoardFrameDevStatus` ([L23202](../../api/prisma/schema.prisma#L23202))
<!-- schema-section:end -->

### Frames and layout

* Frames and sections with device presets and custom sizes; nested frames.
* **Auto layout** (Taffy): horizontal, vertical and wrap, **CSS grid**, gap, padding, alignment, hug / fill / fixed sizing per child, absolute children, min/max sizes.
* **Constraints** for non-auto-layout children; **layout grids** per frame.
* Rulers, guides, pixel grid, snapping to pixels and grids, distance measurement with Alt.

### Drawing and styling

* Rectangle, ellipse, polygon, star, line, arrow, **pen tool** (vector networks, bezier handles, corner and smooth points), pencil.
* **Boolean operations** (union, subtract, intersect, exclude), flatten, outline stroke, masks.
* Fills: solid, linear/radial/angular/diamond gradients, image fills (fill, fit, crop, tile); multiple fills and strokes; stroke alignment, dash patterns, per-side strokes.
* Effects: drop shadow, inner shadow, layer blur, background blur; blend modes; per-corner radius and corner smoothing.
* **Text:** Google Fonts plus organization-uploaded fonts (Documents, 17), weight, size, line height, letter and paragraph spacing, auto width/height/fixed, truncation, lists, mixed styles in one text node.

### Layers and inspector

* **Layers panel:** tree per page with rename, hide, lock, drag reorder, search, collapse.
* **Inspector:** position, size, rotation, constraints, auto layout, fills, strokes, effects, export settings; mixed values on multi-selection; math in number fields.

### Components, styles and variables

* Components, component sets with **variants** and properties (boolean, text, instance swap, variant); instances with overrides, reset, detach, go to main.
* **Styles:** color, text, effect and grid styles.
* **Variables:** color, number, string and boolean variables in collections with **modes** (Light / Dark, brand A / B); frames pick a mode. Exported as CSS custom properties, Tailwind config and W3C design-tokens JSON; imported from and exported to Figma with the `.fig` file.
* **Libraries:** publish components, styles and variables to the organization (`boards.libraries.manage`); subscriber boards get an "Updates available" review with a per-component diff before accepting.

### Prototyping and presentation

* Interactions (on click, hover, press, after delay, key) and actions (navigate, open / swap / close overlay, back, scroll to, open URL) with transitions (instant, dissolve, move, push, slide, smart animate) and easing.
* Flow starting points; **Present** in a full-screen player for signed-in members with access.
* Frames in a section present as **slides** with speaker notes; export to PDF or PPTX.

### Developer handoff (Inspect mode)

* Measurements, spacing, colors with variable names, typography and generated code: CSS, Tailwind, React JSX (OpenPencil's JSX/Tailwind emitters as the base), with our organization's component names when a library is mapped.
* Frame status: `DRAFT`, `IN_REVIEW`, `READY_FOR_DEV`, `CHANGED_AFTER_READY` (set automatically when a ready frame changes), `DONE`; shown on the linked Task (06) and on the project's Boards tab.
* Export assets per layer: PNG, JPG, WebP (0.5×–4×), SVG, PDF; batch export as a ZIP Document (17).

## 8. Figma Compatibility

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

The goal: a designer can move work between Figma and Boards without rebuilding it.

| Path | How | Phase |
| -- | -- | -- |
| **Import `.fig`** | Upload or drag a `.fig` file (Figma → File → Save local copy). Parsed server-side with `@open-pencil/fig` into a new board (or new pages of an existing board); images become Documents (17); a report lists anything not supported. | MVP |
| **Export `.fig`** | Board, page or selected frames → `.fig` file (Kiwi + Zstd + ZIP, with the `thumbnail.png` Figma needs) as a Document with a download link. Users are told that very complex files can lose some fidelity in Figma and to check the copy before replacing an original. | MVP |
| **Clipboard from Figma** | Copy layers in Figma, paste in Boards: the Kiwi payload (`application/x-figma-design`) is decoded into native nodes, keeping auto layout, components (as local components), variables and styles. Falls back to SVG/PNG when only those are on the clipboard. | MVP |
| **Clipboard to Figma** | Copy in Boards writes the Figma clipboard format, so paste in Figma gives editable layers. | MVP |
| **Figma REST import** | Paste a Figma file URL; Boards fetches it with the organization's Figma connection (a new provider in Admin → Integrations, 01 §156–161: personal access token or OAuth, stored encrypted per organization, never in `.env`). Useful for files the member cannot download as `.fig`. Read-only towards Figma. | Phase 2 |
| **Figma Plugin API scripts** | Run scripts written against the Figma Plugin API (`figma.currentPage`, `figma.createFrame()` …) through OpenPencil's compatibility layer, so existing automation snippets work. Runs in an isolated worker with no network and time/memory limits; gated by `boards.scripts.run` (sensitive). | Phase 2 |
| **Concept parity** | Pages, frames, sections, groups, auto layout, constraints, components, variants, instances, overrides, variables with modes, styles, effects, blend modes, image fills, vector networks, prototype links and export settings use Figma's names and semantics, so imported files look and behave the same. | All |

Fidelity is tested with a corpus of real `.fig` files (§24): import → render → compare with Figma's own PNG export; export → reopen in Figma (manual check per release).

Figma's FigJam (`.jam`) files are out of scope for the MVP; whiteboards export to `.fig` as plain shapes and text.

## 9. Real-time Collaboration

<!-- schema-section:start -->
> **Schema:** `BoardAsset` ([board_assets](../../api/prisma/schema.prisma#L23581)) · `BoardDocumentUpdate` ([board_document_updates](../../api/prisma/schema.prisma#L23420)) · `BoardSearchEntry` ([board_search_entries](../../api/prisma/schema.prisma#L23626)) · `BoardSnapshot` ([board_snapshots](../../api/prisma/schema.prisma#L23438))
<!-- schema-section:end -->

### What people see

* **Multiplayer cursors** with name and color for everyone on the same page; idle cursors fade after 30 s.
* **Avatars** in the header with the page each person is on; agents (API/MCP) show with an "AI agent" or "Service account" badge.
* **Live selection outlines** per person; "being edited by Maria" hint, never a lock.
* **Follow mode**, **spotlight** (everyone follows the presenter), **cursor chat** (`/`, ephemeral), **emoji reactions** (ephemeral).
* **Character-level text merging:** two people typing in the same sticky both keep their text.
* **Connection status:** "Live", "Reconnecting…", "Offline — changes will sync"; a banner when the person's access changed while they were on the board.

### How it works

* Board content is a **Yjs document** in the shape `@open-pencil/collab` defines (meta map with pages and root, a nodes map of per-node `Y.Map`s written per field, a shared tree with parent and order keys, variables and document data, an image map keyed by hash). Concurrent edits to different fields of the same node merge; last-writer-wins applies per field.
* Images are **not** stored in the Yjs doc: the image map holds the hash and Document id (17) only.
* **Transport:** our implementation of `CollabRoomTransport` over the platform realtime service (`core/realtime`: one SSE stream per browser, Redis fan-out across API instances). A tab joins with `POST /boards/:id/room/join {connection_id, peer_id}` and sends batched messages with `POST /boards/:id/room/messages` (sync step 1 is answered in the response; updates are stored, then broadcast as the SSE event `boards.room.message`). Presence is `boards.room.peer`; metadata, access, deletion and restores are `boards.board.changed`. Tabs of one browser share the SSE connection, so each tab has its own `peer_id`, and the room entry of a connection lists its tabs. One room per board; the server is the only document peer for clients.
* **The server is authoritative:** every client update passes through the API, which checks the connection's board role, validates the update (size, structure), appends it to storage and only then broadcasts it. VIEWER and COMMENTER connections cannot change content (comments go over REST).
* **Authorization:** the room endpoints authenticate with the same session or API key as REST; joining a room calls the central authorization service (01 §136) and resolves the board role (§12). When a share is revoked, a role lowered, a membership suspended or the board deleted, the server tells the affected tabs (`boards.board.changed`) and they re-check their role or close the board.
* **Persistence:** updates are appended to `board_document_updates` (batched every ~500 ms per board) and compacted into `board_snapshots` every N updates and when the last person leaves. Loading = latest snapshot + later updates. Compaction and thumbnails run as BullMQ jobs.
* **Offline and reconnection:** the client keeps the doc in IndexedDB (`y-indexeddb`) and merges offline edits on reconnect.
* **Undo/redo is per person** (Yjs UndoManager scoped to the local origin): undoing never reverts a colleague's edit.
* **Server-side edits** (REST, MCP, automation, AI) run in the headless engine (§3), produce ordinary Yjs updates with the actor recorded, and appear live to everyone on the board.
* **Search and previews** read a derived index (`board_search_entries`: text content, layer, frame and component names) and thumbnail Documents per page, refreshed asynchronously, so lists and search never parse CRDT data.

## 10. Board Side Document

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Every board can show a Markdown **document panel** next to the canvas (Eraser's doc + canvas layout) for requirements, decisions, a design spec or meeting notes that reference frames and diagram blocks (`@frame:Checkout`). It is collaborative text in the same Yjs doc, shares the board's permissions and versions, and is included in exports and AI context. "Move to Business Docs" creates a wiki page (15) with the text and an embed of the board.

## 11. Comments, Review & Approval

<!-- schema-section:start -->
> **Schema:** `BoardComment` ([board_comments](../../api/prisma/schema.prisma#L23515)) · `BoardCommentReaction` ([board_comment_reactions](../../api/prisma/schema.prisma#L23549)) · `BoardReview` ([board_reviews](../../api/prisma/schema.prisma#L23672)) · `BoardReviewDecision` ([board_review_decisions](../../api/prisma/schema.prisma#L23699)) · enum `BoardReviewDecisionKind` ([L23196](../../api/prisma/schema.prisma#L23196)) · enum `BoardReviewStatus` ([L23188](../../api/prisma/schema.prisma#L23188))
<!-- schema-section:end -->

* **Comments pinned to the canvas:** on a point, a node or a frame; the pin follows the node. Threaded replies, `@mentions` of Members and Teams who can access the board (mentioning someone without access offers to share), reactions, attachments (17).
* **Resolve / reopen**; filter by open, resolved, mine, mentions, page.
* **Comment mode** (`C`) for COMMENTER and above.
* **Notifications** through 14: mention, reply, comment on my board, share received, access requested, review requested, frame marked ready, library update available.
* **Design review:** request a review of selected frames from members; reviewers approve or request changes per frame. Each decision records the reviewer, time and the version id, so an approval is tied to exactly what was seen. Customer-facing approval is out of scope: to show a design to a customer, export it (PDF/PNG) and share the Document through 17 / 07.
* **Convert to Task:** a comment, sticky note or frame becomes a Task (06) with a link back to the node; the node shows the task status chip.

## 12. Visibility, Sharing & Access

<!-- schema-section:start -->
> **Schema:** `Board` ([boards](../../api/prisma/schema.prisma#L23320)): `owner_membership_id` · `BoardAccessRequest` ([board_access_requests](../../api/prisma/schema.prisma#L23494)) · `BoardSettings` ([board_settings](../../api/prisma/schema.prisma#L23223)) · `BoardShare` ([board_shares](../../api/prisma/schema.prisma#L23475)) · enum `BoardAccessRequestStatus` ([L23138](../../api/prisma/schema.prisma#L23138)) · enum `BoardGeneralAccess` ([L23115](../../api/prisma/schema.prisma#L23115)) · enum `BoardPrincipalType` ([L23129](../../api/prisma/schema.prisma#L23129)) · enum `BoardRole` ([L23121](../../api/prisma/schema.prisma#L23121))
<!-- schema-section:end -->

Only authenticated users with a membership in the organization can ever open a board. Boards has **no** public links, anonymous access, email invites or Customer Portal surface.

### The three visibility states

| UI label | Meaning | Stored as |
| -- | -- | -- |
| **Private** | Only the owner | `general_access = RESTRICTED`, no shares |
| **Shared** | Owner plus explicitly shared members, teams, branches or project members | `general_access = RESTRICTED`, ≥ 1 `BoardShare` |
| **Public (organization)** | Every member of the organization — or of one Branch — can find and open it with the chosen role | `general_access = ORGANIZATION`, `general_access_role`, optional `general_access_branch_id` |

Explicit shares add to general access; the highest role wins. Board lists have tabs **My boards**, **Shared with me**, **Organization**, **Spaces**, **Favorites**, **Recent** and **Trash**.

### Board roles

| Role | Can |
| -- | -- |
| `OWNER` | Everything, including delete, transfer ownership and change general access. Exactly one per board. |
| `EDITOR` | Edit content and pages; share with others up to EDITOR unless the owner turns "Editors can share" off |
| `COMMENTER` | View, comment, react, vote; no content edits |
| `VIEWER` | View, follow, present; export and duplicate only if the owner allows it |

Owner settings per board: editors can share, viewers/commenters can export, viewers/commenters can duplicate.

### Who can be a principal

`BoardShare.principal_type`: `MEMBER`, `TEAM`, `BRANCH`, `PROJECT` (all current project members). A share always resolves to memberships of this organization. Members with an External Collaborator or Guest membership (01 §77–78) can be shared on a board like any member — they are signed-in users of the organization — but are never reached by "Public (organization)" general access, which covers full members only. Customer Portal users (01 §79) can never access boards. Shares can have an **expiry date**.

### Access requests

A member who opens a board link without access sees **Request access** with an optional message; the owner (and editors when "Editors can share" is on) get a notification and approve with a role or decline. Requests expire after 30 days. Someone who is not signed in is sent to login; someone outside the organization gets a plain `404`.

### Organization-level rules

* Admins with `boards.boards.manage_all` (sensitive) can list every board's metadata, transfer ownership, change sharing and delete boards. Opening the **content** of a private board they are not shared on is a separate break-glass action that is audited and notifies the owner.
* **Offboarding** (01 §131): a leaving member's boards transfer to a chosen member (default: their manager); shares they created stay.
* Organization setting `allow_organization_wide_boards` (default on) can disable "Public (organization)" for regulated organizations; `default_general_access` sets the default for new boards (Private).

## 13. Versions & History

<!-- schema-section:start -->
> **Schema:** `BoardSettings` ([board_settings](../../api/prisma/schema.prisma#L23223)) · `BoardVersion` ([board_versions](../../api/prisma/schema.prisma#L23453)) · enum `BoardVersionKind` ([L23146](../../api/prisma/schema.prisma#L23146))
<!-- schema-section:end -->

* **Automatic checkpoints** every 10 minutes of active editing and when the last person leaves, kept **90 days** (decision 2026-12-27; organization setting), then thinned to one per day for older history up to the retention limit.
* **Named versions** kept until the owner deletes them.
* **Version history panel:** preview read-only, see who edited in a span, restore the whole board or copy nodes out of an old version. Restore creates a new version; history is never rewritten.
* **Activity feed** per board from audit events (created, shared, renamed, imported, frame marked ready, reviews, comments).
* **Branches (phase 3):** branch a design board, edit in isolation, review and merge back with a per-frame diff.

## 14. AI

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Uses the shared AI layer with the organization's own key (Product Specification §6, 01 §156–161). AI results are inserted as normal, editable, undoable nodes labeled "AI-generated" until edited; nothing is applied silently and AI never changes sharing.

* **Generate a diagram** from a prompt as a diagram-as-code block (§6).
* **Generate from material:** a pasted spec, a 15 page, a 05 project description, a Prisma/SQL schema, `docker-compose.yml` or Terraform.
* **Generate a wireframe or UI** from a prompt, using the organization's subscribed library components and variables when present (phase 2: from a screenshot).
* **Summarize a whiteboard:** cluster stickies into themes, write a summary into the side document, propose Tasks (06) for a human to confirm.
* **Explain this diagram / ask about this board** (respects the asker's role).
* **Tidy up:** align, distribute, auto-layout a messy selection; lint a design (detached styles, off-token colors, inconsistent spacing).
* Gated by `boards.ai.use` and the organization's AI cost cap (20 §12).

## 15. Import & Export

<!-- schema-section:start -->
> **Schema:** `BoardTransferJob` ([board_transfer_jobs](../../api/prisma/schema.prisma#L23644)) · enum `BoardTransferDirection` ([L23153](../../api/prisma/schema.prisma#L23153)) · enum `BoardTransferFormat` ([L23159](../../api/prisma/schema.prisma#L23159)) · enum `BoardTransferStatus` ([L23180](../../api/prisma/schema.prisma#L23180))
<!-- schema-section:end -->

| Direction | Formats |
| -- | -- |
| Import | **Figma `.fig`** and Figma clipboard (§8), Excalidraw (`.excalidraw`, clipboard), Mermaid, draw.io / diagrams.net, SVG (as vectors), images, PDF pages (as images), CSV (rows → sticky notes), Figma REST (phase 2) |
| Export | **Figma `.fig`**, PNG / JPG / WebP / SVG / PDF (selection, frame, page, board; light, dark or transparent), PPTX (slides), Mermaid and draw.io (diagram blocks), variables as CSS / Tailwind / JSON tokens, code (CSS, Tailwind, JSX) |

Imports and exports are BullMQ jobs in the headless engine; sources and results are Documents (17) with expiring download links; large jobs notify when ready (14). Export respects the role's export setting and `boards.boards.export`.

## 16. Links to the Platform

<!-- schema-section:start -->
> **Schema:** `BoardRecordLink` ([board_record_links](../../api/prisma/schema.prisma#L23563))
<!-- schema-section:end -->

* **Record cards:** paste or `@`-insert a Project (05), Task (06), Deal or Company (02), Ticket (13), Document (17) or wiki page (15); the card shows live data the viewer may read and a locked placeholder otherwise.
* **Board links on records:** a board or a frame can be linked from a Project (Boards tab), Task (links section with frame thumbnail and dev status), Deal (discovery workshop), calendar event (19, "Open board"), wiki page (15, live embed for members with access), channel (12, unfurl with thumbnail and "Join").
* `BoardRecordLink` stores these links (board or node → `RecordEntityType` + id), so each module shows its boards without owning board data.
* Members, teams and permissions are always the OS's own: picking people anywhere in Boards uses the organization directory (01), and every access check is the central one.

## 17. Light & Dark Theme

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

* The whole Boards UI supports light and dark themes with theme tokens.
* **Whiteboard and diagram colors are palette tokens** (`blue.500`, `sticky.yellow`, `text.default`) with a light and a dark value, so a board drawn in light theme reads well in dark theme.
* **Design frames render exactly as designed** in both themes; their light/dark look comes from variable modes (§7), not from the viewer's theme. The canvas background around frames follows the theme.
* Exports pick light, dark or transparent explicitly; thumbnails are generated for both themes.

## 18. Permissions

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Organization permission keys gate what a person (or API key, service account, agent) may do in Boards at all; the board role (§12) gates what they may do on one board. Both are checked by the central authorization service on every channel. `*` = sensitive (human confirmation when an AI agent calls the MCP tool; audited).

| Key | Grants |
| -- | -- |
| `boards.boards.read` | Open the Boards app; see boards they own, are shared on, or that are public to the organization |
| `boards.boards.create` | Create boards, use templates, import files |
| `boards.boards.update` | Edit boards where their role is EDITOR or OWNER |
| `boards.boards.delete`* | Delete own boards (to Trash); purge from Trash |
| `boards.boards.share` | Share with members, teams, branches and projects; set general access to "Public (organization)" |
| `boards.boards.export`* | Export and download boards, frames, assets, `.fig` files and code |
| `boards.boards.manage_all`* | Admin: list all boards' metadata, transfer ownership, change sharing, delete; break-glass content access |
| `boards.comments.create` | Comment, react and vote where their role is COMMENTER or higher |
| `boards.reviews.manage` | Request design reviews and approve or reject frames |
| `boards.spaces.manage` | Create and manage team spaces, members and default roles |
| `boards.templates.manage` | Publish and edit organization templates |
| `boards.libraries.manage` | Publish component libraries, icon sets and fonts |
| `boards.ai.use` | AI generation and summaries on boards they can edit |
| `boards.scripts.run`* | Run Figma Plugin API scripts on boards they can edit (phase 2) |
| `boards.settings.manage` | Organization Boards settings |
| `boards.analytics.read` | Board usage analytics |

**Role templates** (01): Owner/Admin get all keys; Manager all except `manage_all`, `scripts.run` and `settings.manage`; Member gets `read`, `create`, `update`, `delete`, `share`, `export`, `comments.create`, `reviews.manage`, `ai.use`; a Designer template adds `libraries.manage`, `templates.manage`, `scripts.run`; External Collaborator / Guest get `read` and `comments.create` (access only through shares). Customer Portal roles get no `boards.*` keys.

**API keys and service accounts** hold explicit keys from this list and never inherit a human's board shares. A service account reaches a board only when it is shared on it (`principal_type = SERVICE_ACCOUNT`) or holds `boards.boards.manage_all`. An API key owned by a member acts with that member's shares, narrowed by the key's scopes (01 §75).

## 19. Access Channels

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

| Channel | Boards provides |
| -- | -- |
| UI | `/boards` (lists, spaces, templates), `/boards/:id` (editor; `?page=`, `?node=` deep links), `/boards/:id/present`, `/boards/:id/inspect`, Admin → Boards settings. Every button and panel gated by key and board role; request-access state for `403`, plain `404` for other organizations. |
| Realtime | SSE stream + `/boards/:id/room/*` endpoints (§9), same authentication and authorization as REST. |
| REST API | §20, documented in the OpenAPI spec like every module. |
| MCP | §21, thin adapters over the same services. |
| API keys / service accounts | Every REST endpoint and MCP tool; audit actor `SERVICE_ACCOUNT` / API key. |
| Webhooks & automation | §23 events, triggers and actions registered with 20. |

## 20. REST API

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

| Method & path | Permission / role | Purpose |
| -- | -- | -- |
| `GET /boards` | `boards.boards.read` | List: tab, space, folder, project, kind, owner, tag, query, favorites |
| `POST /boards` | `create` | Create (blank, template, or from an imported file job) |
| `GET /boards/:id` | VIEWER | Metadata, my role, pages, sharing summary |
| `PATCH /boards/:id` | EDITOR (owner-only fields: OWNER) | Title, kind, folder, settings |
| `DELETE /boards/:id` · `POST …/restore` · `DELETE …/purge` | OWNER + `delete` | Trash lifecycle |
| `POST /boards/:id/duplicate` | VIEWER (if allowed) + `create` | Copy into a new board |
| `POST /boards/:id/transfer` | OWNER or `manage_all` | Transfer ownership |
| `GET /boards/:id/document` | VIEWER | Scene as JSON (nodes, pages, components, variables) with `?page=`, `?node=`, `?depth=` |
| `GET /boards/:id/outline` | VIEWER | Compact text outline of pages, frames, text and diagram sources (for agents and search) |
| `POST /boards/:id/nodes` · `PATCH …/nodes/:nodeId` · `DELETE …/nodes/:nodeId` · `POST …/nodes/batch` | EDITOR + `update` | Server-side edits, applied as CRDT updates; batch is atomic |
| `POST /boards/:id/diagram-blocks` · `PATCH …/:nodeId` | EDITOR | Create or update a diagram-as-code block (DSL or Mermaid) |
| `POST /boards/:id/stickies/bulk` | EDITOR | Add many sticky notes at once |
| `POST /boards/:id/render` | VIEWER | Render a node/frame/page to PNG/SVG synchronously (small) |
| `GET/POST/PATCH/DELETE /boards/:id/shares` | OWNER, or EDITOR when editors can share; + `share` | Shares |
| `PATCH /boards/:id/general-access` | OWNER + `share` | Private / Public (organization) and its role |
| `POST /boards/:id/access-requests` · `…/:requestId/approve` · `…/decline` | member / OWNER | Access requests |
| `GET/POST /boards/:id/comments` · `PATCH/DELETE …/:commentId` · `POST …/resolve` | COMMENTER + `comments.create` | Comments |
| `POST /boards/:id/reviews` · `POST …/reviews/:reviewId/decisions` | `reviews.manage` / reviewer | Design review |
| `PATCH /boards/:id/frames/:nodeId/status` | EDITOR | Frame dev status |
| `GET/POST /boards/:id/versions` · `POST …/:versionId/restore` | VIEWER / EDITOR | History, named versions |
| `POST /boards/imports` · `GET /boards/imports/:jobId` | `create` | Import `.fig`, `.excalidraw`, Mermaid, draw.io, SVG, CSV (Document id or upload) |
| `POST /boards/:id/exports` · `GET …/exports/:jobId` | VIEWER + `export` | Export `.fig`, PNG, SVG, PDF, PPTX, tokens, code |
| `GET /boards/:id/code?node=` | VIEWER + `export` | CSS / Tailwind / JSX for a node |
| `GET /boards/:id/variables` · `POST /boards/:id/variables/export` | VIEWER (+ `export`) | Variables and design tokens |
| `POST /boards/:id/assets` | EDITOR | Upload image/font → Document (17) |
| `GET/POST /boards/:id/links` · `DELETE …/:linkId` | EDITOR + read access to the record | Platform record links |
| `POST /boards/:id/ai/generate` · `/ai/summarize` · `/ai/lint` | EDITOR + `ai.use` | AI |
| `POST /boards/:id/scripts/run` | EDITOR + `scripts.run` | Figma Plugin API script (phase 2) |
| `GET/POST/PATCH /boards/spaces` · `/boards/folders` | `spaces.manage` / `create` | Spaces, folders |
| `GET/POST /boards/templates` · `/boards/libraries` · `POST /boards/:id/libraries/publish` | `templates.manage` / `libraries.manage` | Templates, libraries |
| `GET/PATCH /boards/settings` | `settings.manage` | Organization policy |

## 21. MCP Tools

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Named `boards_<resource>_<action>`, listed only to callers holding the key, each a thin adapter over the same service as REST. Agents edit through the headless engine, so members on the board see the agent's changes live with an "AI agent" badge.

| Tool | Key / role |
| -- | -- |
| `boards_board_list`, `boards_board_get` | `read` |
| `boards_board_create`, `boards_board_duplicate` | `create` |
| `boards_board_update` | `update` |
| `boards_board_delete`* | `delete` |
| `boards_document_get` (scene JSON, page/node/depth filters), `boards_outline_get` (text outline), `boards_node_find` (by name, type, text, XPath-like query) | VIEWER |
| `boards_node_create`, `boards_node_update`, `boards_node_delete`, `boards_nodes_batch` (atomic, many changes) | EDITOR |
| `boards_sticky_bulk_add`, `boards_connector_create` | EDITOR |
| `boards_diagram_create` (DSL or Mermaid), `boards_diagram_generate` (AI from prompt) | EDITOR (+ `ai.use`) |
| `boards_frame_render` (PNG/SVG of a node, returned as image) | VIEWER |
| `boards_code_get` (CSS / Tailwind / JSX), `boards_variables_get` | VIEWER + `export` |
| `boards_comment_list`, `boards_comment_create`, `boards_comment_resolve` | COMMENTER |
| `boards_share_list`, `boards_share_create`*, `boards_share_delete`* | OWNER / `share` |
| `boards_import_create` (`.fig`, Excalidraw, Mermaid, draw.io from a Document id) | `create` |
| `boards_export_create`* (`.fig`, PNG, SVG, PDF, PPTX, tokens) | `export` |
| `boards_version_create`, `boards_version_restore`* | EDITOR |
| `boards_review_request`, `boards_frame_status_set` | `reviews.manage` / EDITOR |
| `boards_link_record` | EDITOR |
| `boards_script_run`* (Figma Plugin API, phase 2) | `scripts.run` |

`boards_frame_render` + `boards_document_get` let an agent "see" and read a design; `boards_code_get` gives coding agents (Claude Code etc.) implementation-ready output from a READY_FOR_DEV frame. Every call is logged as an `ApiCall` with channel `MCP` (01 §75, 20 §12).

## 22. Proposed Data Model

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

> Proposed tables for `api/prisma/schema.prisma` in a new banner section `// 21 Boards — docs/features/21-boards-whiteboard-design.md`. After adding them, run `node docs/scripts/sync-feature-schema-refs.mjs`; the generated "Data model (Prisma)" section then replaces this list as the reference. All tables carry `organization_id` and are filtered by it.

| Model (table) | Purpose |
| -- | -- |
| `BoardSettings` (`board_settings`) | Per organization: `allow_organization_wide_boards`, `default_general_access`, checkpoint retention days (default 90), max board size, editors per board, AI and script limits |
| `BoardSpace` (`board_spaces`) | Team space: name, icon, optional `team_id` / `branch_id`, default role, archived_at |
| `BoardSpaceMember` (`board_space_members`) | Principal + role in a space |
| `BoardFolder` (`board_folders`) | Nested folder in a space or a member's personal area (`parent_id`, `sort_order`) |
| `Board` (`boards`) | Title, `kind` (BoardKind), owner `membership_id`, `space_id`, `folder_id`, `project_id`, `general_access` (BoardGeneralAccess: RESTRICTED, ORGANIZATION), `general_access_role`, `general_access_branch_id`, `editors_can_share`, `viewers_can_export`, `viewers_can_duplicate`, `is_template`, template category, `engine_version`, thumbnail Document ids (light/dark), `last_edited_at`, `deleted_at`, `deleted_by_membership_id` |
| `BoardPage` (`board_pages`) | Page metadata mirrored from the doc for lists and deep links: `page_key`, name, `sort_order`, thumbnails |
| `BoardDocumentUpdate` (`board_document_updates`) | Append-only Yjs updates (`bytea`), `seq`, actor (membership / service account / API key), created_at |
| `BoardSnapshot` (`board_snapshots`) | Compacted Yjs state (`bytea`) up to `seq` |
| `BoardVersion` (`board_versions`) | AUTO, NAMED or RESTORE version: name, description, snapshot reference, created_by, `expires_at` for AUTO |
| `BoardShare` (`board_shares`) | `principal_type` (BoardPrincipalType: MEMBER, TEAM, BRANCH, PROJECT, SERVICE_ACCOUNT), principal id, `role` (BoardRole), expires_at, created_by |
| `BoardAccessRequest` (`board_access_requests`) | Requester membership, message, status (PENDING, APPROVED, DECLINED, EXPIRED), granted role, decided_by |
| `BoardComment` (`board_comments`) | Root or reply: `page_key`, anchor (point / node id + offset), body, mentions, author membership, resolved_at, deleted_at |
| `BoardCommentReaction` (`board_comment_reactions`) | Emoji per member per comment |
| `BoardReview` (`board_reviews`) | Review request: frames, reviewers, due date, status |
| `BoardReviewDecision` (`board_review_decisions`) | Per reviewer per frame: APPROVED / CHANGES_REQUESTED, note, `version_id` seen |
| `BoardFrameStatus` (`board_frame_statuses`) | Frame dev status mirrored out of the doc for tasks, lists and automation |
| `BoardRecordLink` (`board_record_links`) | Board or node → `RecordEntityType` (02) + record id |
| `BoardAsset` (`board_assets`) | Image hash / font → `document_id` (17) |
| `BoardLibrary` (`board_libraries`) · `BoardLibraryVersion` (`board_library_versions`) · `BoardLibrarySubscription` (`board_library_subscriptions`) | Published libraries, immutable published payloads, subscriptions with pending-update flag |
| `BoardFavorite` (`board_favorites`) · `BoardView` (`board_views`) | Stars; opens for Recent (90 days) |
| `BoardSearchEntry` (`board_search_entries`) | Derived searchable text per page/node (tsvector) |
| `BoardTransferJob` (`board_transfer_jobs`) | Import / export job: direction, format (FIG, EXCALIDRAW, MERMAID, DRAWIO, SVG, PNG, PDF, PPTX, TOKENS, CODE, CSV), status, source/result Document ids, fidelity report, error |

Reused, not rebuilt: `AuditEvent` (01), `Tagging` (02), `Document` (17), `Membership`, `Team`, `Branch`, `ServiceAccount`, `ApiKey`, `IntegrationConnection` (01, Figma connection in phase 2), `Project` (05), `RecordEntityType` (02, add `BOARD` and `BOARD_FRAME`), `PlatformEvent` (20), `ApiCall` (01).

## 23. Events, Automation & Webhooks

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Events published to 20 (also outbound webhooks and automation triggers):

`board.created`, `board.updated` (metadata, debounced), `board.deleted`, `board.restored`, `board.shared`, `board.share_revoked`, `board.general_access_changed`, `board.access_requested`, `board.comment_created`, `board.comment_resolved`, `board.review_requested`, `board.frame_approved`, `board.frame_changes_requested`, `board.frame_status_changed`, `board.version_created`, `board.import_completed`, `board.export_completed`, `board.library_published`.

Automation actions registered with 20: create board from template, share board, add sticky notes / comment, create named version, request review, set frame status. Examples: a deal reaches Discovery → create a workshop board from the Discovery template and share it with the deal team; frame marked READY_FOR_DEV → create or update the linked Task and notify the developer.

## 24. Audit, Security, Quality

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

**Audit** (01 `audit_events`): board created, deleted, restored, purged, ownership transferred, general access changed, share added/changed/revoked, access request decided, import, export downloaded, version restored, break-glass access, library published, review decisions, script runs, settings changed. Content edits are covered by version history and the per-update actor.

**Security:**

* Tenant isolation on every query and every socket room; boards of another organization return `404`.
* Socket connections are re-checked on every permission change; updates from VIEWER / COMMENTER connections are rejected server-side.
* Uploaded images, fonts and `.fig` files go through 17's scanning and type limits; SVG is sanitized; `.fig` parsing runs in a worker with memory and time limits.
* Yjs updates are size-limited per message and per board; malformed updates are rejected and logged.
* Plugin API scripts run in an isolated worker with no network, no platform credentials and strict limits.
* Plan entitlements (01 §56): boards per organization, editors per board, AI generations per month, storage via 17 quotas.

**Quality:**

* Visual regression suite: a corpus of `.fig`, `.excalidraw` and Mermaid files rendered headlessly and compared with reference PNGs on every engine upgrade.
* Load test of the realtime gateway at 50 editors × 20,000 nodes.
* Permission tests per endpoint, MCP tool and socket event: allow, deny, wrong role, wrong organization, revoked mid-session.

## 25. Guide Articles

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

Add `api/src/assets/help/boards/*.md` in the same change as each screen: getting started, whiteboard tools, diagram-as-code reference, design tools, components and libraries, variables and tokens, prototyping, Figma import/export and clipboard, real-time collaboration, sharing and visibility (private, shared, public in the organization), comments and reviews, versions, import/export, AI on boards, API and MCP for boards, keyboard shortcuts, admin settings. Then run `npm run help:app-map` and `npm run help:check` in `api/`.

## 26. Recommended MVP

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

* Engine integration: OpenPencil packages behind `BoardEngine` / `HeadlessBoardEngine`, React UI shell, lazy-loaded WASM
* Boards app: My boards, Shared with me, Organization, Favorites, Recent, Trash; spaces and folders; project Boards tab
* Whiteboard tools (§5) with hand-drawn style, sticky notes, connectors with binding, images, frames, pages
* Design core: frames, auto layout (flex + grid), layers panel, inspector, fills/strokes/effects, text, pen tool, boolean ops, components and instances
* **Figma compatibility:** `.fig` import and export, clipboard both ways
* Real-time multiplayer over our SSE + REST transport: cursors, avatars, follow, per-person undo, offline merge, snapshots
* Sharing: Private, Shared, Public (organization); board roles enforced server-side; access requests
* Comments with mentions and notifications; convert to Task
* Diagram-as-code (flowchart, sequence, ERD) and Mermaid; cloud icon library
* Versions (90-day checkpoints, named versions, restore); built-in templates
* Exports: PNG, SVG, PDF, `.fig`
* Light/dark theme for the UI and theme-aware whiteboard palette
* Full REST API, MCP tools (§21), permission keys, role templates, events and audit from the first commit

## 27. Phase 2

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

* Variables with modes, styles, published libraries
* Prototyping, presentation mode, slides, PPTX export
* Inspect mode with CSS / Tailwind / JSX output, frame dev status and Task sync, design review
* Figma REST import via the organization's Figma connection; Figma Plugin API scripts
* AI generation (diagrams, wireframes, whiteboard summaries, design lint)
* Facilitation tools (timer, voting, private mode, spotlight)
* Imports: Excalidraw, draw.io, CSV

## 28. Phase 3

<!-- schema-section:start -->
> **Schema:** `BoardPlugin` ([board_plugins](../../api/prisma/schema.prisma#L23840)) · enum `BoardPluginPlacement` ([L23217](../../api/prisma/schema.prisma#L23217))
<!-- schema-section:end -->

* Organization plugins / widgets for custom canvas tools
* WebGPU renderer for very large design files
* Script sandbox hardening: run Plugin API scripts and organization plugins in `isolated-vm` (a separate V8 isolate per run) instead of `node:vm`. `node:vm` is not a security boundary, so a script that escapes it would run inside the API process with its database access. Needs the `isolated-vm` npm package (native module: prebuilt binaries, or Python/make/C++ on the build machine) and `node --no-node-snapshot` in `start:prod` on Node 20+. Do this before real customers use scripts; until then, give `boards.scripts.run` to admins only.

## 29. Decisions (2026-12-27)

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

1. **Engine:** OpenPencil's framework-agnostic packages (MIT; CanvasKit BSD-3) with our own React UI and realtime server; tldraw rejected (commercial license key), Excalidraw used as UX reference and import format only. A custom engine is the fallback behind the adapter.
2. **Inside the OS:** Boards is an app in the OS rail, built on the organization's members, permissions, documents, notifications, automation and records. Not a separate product.
3. **Access:** only signed-in users of the organization. No public links, anonymous access, email invites or Customer Portal access. "Public" means public to the organization.
4. **Retention:** automatic checkpoints kept 90 days.
5. **Figma:** `.fig` import/export and clipboard both ways in the MVP; Figma REST import and Plugin API scripts in phase 2.
6. **API and MCP:** every capability available through REST and MCP from the first release, using a headless engine on the server.
7. **Dependency policy:** the `@open-pencil/*` packages are installed from npm at exact pinned versions (no `^`/`~` ranges, lockfile committed), not vendored. Upgrades are deliberate changes that pass the visual regression suite (§24); forking a package is the fallback only when a needed fix is not accepted upstream.
8. **Guests:** External Collaborator and Guest memberships (01 §77–78) can be given access to a board by an explicit share (member-level principal), with any board role. They are never reached by "Public (organization)" general access, cannot create boards in team spaces they are not shared on, and only see people and records the board role and their own permissions allow.

## 30. Implementation notes (2026-12-29)

<!-- schema-section:start -->
> **Schema:** no dedicated tables — this section is behaviour, UI or policy over the tables listed under "Data model (Prisma)" above.
<!-- schema-section:end -->

* **API:** `api/src/modules/boards` (controllers `boards` and `board-spaces`, services per area, `boards.mcp.ts`, `boards.lifecycle.ts`). The headless engine (`engine/headless-board-engine.ts`) loads the OpenPencil ESM packages once and runs every server-side edit, export and template through them.
* **Document epoch:** `boards.document_epoch` changes when the document is replaced (version restore). Open tabs see the new epoch on join, or get `boards.board.changed {kind: "reload"}`, and load the board again.
* **App:** `app/src/pages/boards`. The canvas is a small Vue island (`engine/board-live.ts`) mounting OpenPencil's precompiled canvas components inside the React page. It loads in a lazy chunk, so CanvasKit only downloads on the editor page. The editor covers the whole window (portal above the app shell); the side panels become a bottom sheet on phones and the tool bar scrolls sideways.
* **Dev server:** packages that load `.wasm` relative to themselves (`@open-pencil/taffy`, `@open-pencil/canvaskit`, `harfbuzzjs`) are excluded from Vite's dependency pre-bundling.
* **Theme:** the page color of a board is document data (shared by everyone, as in FigJam); the UI around the canvas follows the light/dark theme.
* **Phase 2 (2026-12-29):**
  * **Design tools (app):** Layers/Assets panel, Design panel (frame, sizing, constraints, auto layout incl. grid, appearance, text, fills, strokes, effects, export), shared styles, components with variants, Local variables with modes, Prototype panel (interactions in node plugin data `logiqdev.boards`), image-based player for prototypes and slides with speaker notes, Inspect (CSS/Tailwind/JSX/HTML) — `app/src/pages/boards/components/design/`.
  * **Collaboration (API `board-collab.*`):** design reviews with per-frame decisions, frame dev status with Task link and `CHANGED_AFTER_READY` by subtree fingerprint, published libraries (OpenPencil library revisions stored gzipped in `board_library_versions`), voting, facilitation (`boards.facilitation`: timer, spotlight, private mode, lock, hide cursors). The lock is enforced in `capabilities()` (owner and the facilitator keep edit). Live cursors and spotlight follow use the awareness field `logiq_view`. Changes reach open tabs as `boards.board.changed` with kinds `reviews|frames|votes|facilitation|libraries`.
  * **Exports/imports:** PDF, PPTX, PNG/JPG/WEBP, SVG, FIG, draw.io, HTML, code, design tokens; imports of draw.io, Sketch, .pen and Excalidraw; 31 templates with categories (Sales, Marketing, Strategy, Meetings, …).
  * **Figma REST import, Plugin API scripts and organization plugins** (`board-extensions.*`): scripts run in a single-use worker thread with a `node:vm` context (10 s, 256 MB, no network). `node:vm` is not a hard boundary; moving to `isolated-vm` is planned in §28.
  * **AI** (`board-ai.*`): generate (diagram/wireframe/stickies), summarize, lint + fix, ask, on the organization's AI connection. Wireframe JSX from the model is parsed to literal values before `render`.
  * **Headless sessions** record one history step when a session changed variables, so tool-created variables reach the stored document.
* **WebGPU renderer (phase 3): not done.** The shipped `@open-pencil/canvaskit` 0.19 is CanvasKit's WebGL build (no `MakeGPUDeviceContext`); a WebGPU renderer needs a Skia Graphite/Dawn build of CanvasKit or upstream support in OpenPencil.
