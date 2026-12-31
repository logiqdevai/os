import { z } from 'zod';

/** OpenPencil page ids and node ids (`<session>:<n>`). */
const pageId = z.string().min(1).max(64);
const nodeId = z.string().min(1).max(64);
const coord = z.number().min(-1_000_000).max(1_000_000);

/** Lint rules of the OpenPencil `lint` tool (21 §14 "lint a design"). */
export const BOARD_LINT_RULES = [
    'no-hardcoded-colors', 'no-default-names', 'prefer-auto-layout', 'consistent-spacing', 'consistent-radius', 'color-contrast', 'touch-target-size',
    'text-style-required', 'min-text-size', 'no-hidden-layers', 'no-deeply-nested', 'no-empty-frames', 'pixel-perfect', 'no-groups', 'effect-style-required',
    'no-mixed-styles', 'no-detached-instances',
] as const;
export const BOARD_LINT_PRESETS = ['recommended', 'strict', 'accessibility'] as const;

export const BOARD_AI_GENERATE_KINDS = ['diagram', 'wireframe', 'stickies'] as const;

// 21 §14 / §20 — POST /boards/:id/ai/generate
export const AiGenerateSchema = z.object({
    /** diagram: a Mermaid flowchart laid out as shapes; wireframe: a UI screen as frames and text; stickies: brainstormed ideas. */
    kind: z.enum(BOARD_AI_GENERATE_KINDS).describe('`diagram`: a flowchart laid out as shapes and connectors. `wireframe`: a UI screen as frames and text. `stickies`: brainstormed ideas as sticky notes.'),
    /** What to make ("checkout flow with payment failure", "settings screen for a mobile app", "ideas to reduce churn"). */
    prompt: z.string().trim().min(3).max(4000).meta({ description: 'What to make (3–4000 characters).', example: 'Checkout flow with a payment failure branch' }),
    /** Generate from material: a pasted spec, a Prisma / SQL schema (→ ER diagram), docker-compose / Terraform (→ architecture). */
    source_text: z.string().max(60_000).optional().describe('Material to generate from, up to 60,000 characters: a pasted spec, a Prisma or SQL schema (for an ER diagram), docker-compose or Terraform (for an architecture diagram).'),
    /** Page id (default: the first page). */
    page: pageId.optional().describe('Page to add the result to. Defaults to the first page.'),
    /** Top-left of the result on the page (default: to the right of what the page holds). */
    x: coord.optional().describe('Left edge of the result. Defaults to the right of the existing content.'),
    y: coord.optional().describe('Top edge of the result.'),
    /** stickies only: how many ideas (default 12). */
    count: z.number().int().min(1).max(40).optional().describe('For `stickies` only: number of ideas (1–40, default 12).'),
});
export type AiGenerateDto = z.infer<typeof AiGenerateSchema>;

// POST /boards/:id/ai/summarize
export const AiSummarizeSchema = z.object({
    page: pageId.optional().describe('Page to summarize. Defaults to the first page.'),
    /** Also add a summary section (title, summary and one block per theme) next to the content. Needs the Editor role. */
    write_to_board: z.boolean().default(false).describe('Also add a summary block (title, summary, one block per theme and the proposed tasks) next to the content. Needs the Editor role.'),
});
export type AiSummarizeDto = z.infer<typeof AiSummarizeSchema>;

// POST /boards/:id/ai/lint
export const AiLintSchema = z.object({
    page: pageId.optional().describe('Page to check. Defaults to the first page.'),
    /** Check only this layer and its descendants (default: the whole page). */
    node: nodeId.optional().describe('Check only this layer and its children. Defaults to the whole page.'),
    preset: z.enum(BOARD_LINT_PRESETS).default('recommended').describe('Rule set: `recommended`, `strict` or `accessibility`.'),
    rules: z.array(z.enum(BOARD_LINT_RULES)).max(BOARD_LINT_RULES.length).optional().describe('Check only these rules, e.g. `color-contrast`, `touch-target-size`, `consistent-spacing`.'),
    limit: z.number().int().min(1).max(200).default(50).describe('Maximum number of issues to return (1–200).'),
});
export type AiLintDto = z.infer<typeof AiLintSchema>;

// POST /boards/:id/ai/lint/fix
export const AiLintFixSchema = z.object({
    page: pageId.optional().describe('Page to fix. Defaults to the first page.'),
    /** Layers to fix, with their descendants (default: the whole page; usually the node ids of the issues). */
    ids: z.array(nodeId).max(500).optional().describe('Layers to fix, with their children (up to 500; usually the `node_id` of lint issues). Unknown IDs are skipped. Defaults to the whole page.'),
    preset: z.enum(BOARD_LINT_PRESETS).default('recommended').describe('Rule set: `recommended`, `strict` or `accessibility`.'),
    /** Fix only these rules. */
    rules: z.array(z.enum(BOARD_LINT_RULES)).max(BOARD_LINT_RULES.length).optional().describe('Fix only issues of these rules.'),
    /** Also apply each issue's first suggestion (snap radius / spacing to the scale, raise small text, groups → frames, delete hidden layers). */
    suggestions: z.boolean().default(false).describe("Also apply each issue's first suggestion (snap radius and spacing to the scale, raise small text, turn groups into frames, delete hidden layers)."),
});
export type AiLintFixDto = z.infer<typeof AiLintFixSchema>;

// POST /boards/:id/ai/ask
export const AiAskSchema = z.object({
    question: z.string().trim().min(2).max(2000).meta({ description: 'Question about the board (2–2000 characters).', example: 'Which ideas got grouped under onboarding?' }),
    page: pageId.optional().describe('Page you are looking at, given to the assistant as context.'),
});
export type AiAskDto = z.infer<typeof AiAskSchema>;
