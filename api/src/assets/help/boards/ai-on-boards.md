---
title: Use AI on a board
summary: Generate diagrams, wireframes and sticky notes, summarize a workshop, ask about a board and lint a design with your organization's AI.
order: 70
keywords: [ai, generate diagram, mermaid, er diagram, architecture, wireframe, mockup, brainstorm, summarize, cluster, themes, lint, design check, explain diagram, ask]
permissions: [boards.ai.use, boards.boards.read, boards.boards.update]
mcp_tools: [boards_ai_generate, boards_diagram_generate, boards_ai_summarize, boards_ai_lint, boards_ai_lint_fix, boards_ai_ask]
related: [create-a-board, edit-a-board-together, connect-an-ai-provider]
---

AI on boards adds diagrams, wireframes and sticky notes for you, summarizes the notes of a workshop, answers questions about a board and checks a design for problems. It runs on your organization's own AI provider (OpenAI or Anthropic).

## Before you start
- An admin must connect an AI provider in [Integrations](/admin/integrations). See [Connect an AI provider](/guide/ai-and-integrations/connect-an-ai-provider). Without one, AI actions say "No AI provider is connected". If they say the saved key cannot be read, the key was saved on another environment: enter it again in Integrations. Design lint works without a provider.
- You need permission to use AI on boards. To generate, to write a summary on the board or to apply lint fixes you also need the **Can edit** role on the board. To ask questions, get a summary or run a lint, **Can view** is enough.

## Generate a diagram, wireframe or ideas
1. Open the board from [Boards](/boards) and click **AI** (the sparkle button) in the header, then **Generate**.
2. Choose what to make:
   - **Diagram**: describe it ("checkout flow with payment failure"). To generate from material, paste a spec, a Prisma or SQL schema (you get an ER diagram), a `docker-compose.yml` or Terraform file (you get an architecture diagram).
   - **Wireframe**: describe the screen ("settings screen for a mobile app").
   - **Sticky notes**: give a topic and get a set of ideas to brainstorm with.
3. The result appears to the right of what is on the page, as one block named **AI · …**. Everyone on the board sees it at once.

Everything AI adds is made of normal shapes, frames, text and sticky notes: move, edit, undo or delete them like anything else. Rename the block when you have reviewed it.

## Summarize a workshop
1. Open the board on the page with the sticky notes, click **AI** and open **Summarize**.
2. AI groups the notes into themes, writes a summary and proposes follow-up tasks.
3. Choose to add the summary to the board if you want a summary block next to the notes.

Proposed tasks are only suggestions. Nothing is created until a person confirms them.

## Ask about a board
Ask questions such as "Explain this diagram" or "What did we decide about pricing?". The answer only uses what is on the board.

## Check a design
Run the design lint on a page or a frame. It finds low text contrast, small touch targets and text, spacing and corner radius off the scale, colours that match a variable but are not bound to it, and messy structure. Each issue shows the layer it is on. Apply the safe fixes in one go, or also apply the suggested changes.

## Good to know
- Diagrams are drawn as flowcharts. ER, sequence, class and state diagrams are drawn as flowcharts too; groups (Mermaid `subgraph`) are not supported yet.
- AI usage counts toward the monthly AI spend limit of your organization's provider connection. When the limit is reached, AI actions stop until an admin raises it.
- AI never changes who can open a board. Each AI action is recorded in the audit log, without the full prompt.
- Check AI results before you rely on them.
