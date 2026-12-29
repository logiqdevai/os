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
    kind: z.enum(BOARD_AI_GENERATE_KINDS),
    /** What to make ("checkout flow with payment failure", "settings screen for a mobile app", "ideas to reduce churn"). */
    prompt: z.string().trim().min(3).max(4000),
    /** Generate from material: a pasted spec, a Prisma / SQL schema (→ ER diagram), docker-compose / Terraform (→ architecture). */
    source_text: z.string().max(60_000).optional(),
    /** Page id (default: the first page). */
    page: pageId.optional(),
    /** Top-left of the result on the page (default: to the right of what the page holds). */
    x: coord.optional(),
    y: coord.optional(),
    /** stickies only: how many ideas (default 12). */
    count: z.number().int().min(1).max(40).optional(),
});
export type AiGenerateDto = z.infer<typeof AiGenerateSchema>;

// POST /boards/:id/ai/summarize
export const AiSummarizeSchema = z.object({
    page: pageId.optional(),
    /** Also add a summary section (title, summary and one block per theme) next to the content. Needs the Editor role. */
    write_to_board: z.boolean().default(false),
});
export type AiSummarizeDto = z.infer<typeof AiSummarizeSchema>;

// POST /boards/:id/ai/lint
export const AiLintSchema = z.object({
    page: pageId.optional(),
    /** Check only this layer and its descendants (default: the whole page). */
    node: nodeId.optional(),
    preset: z.enum(BOARD_LINT_PRESETS).default('recommended'),
    rules: z.array(z.enum(BOARD_LINT_RULES)).max(BOARD_LINT_RULES.length).optional(),
    limit: z.number().int().min(1).max(200).default(50),
});
export type AiLintDto = z.infer<typeof AiLintSchema>;

// POST /boards/:id/ai/lint/fix
export const AiLintFixSchema = z.object({
    page: pageId.optional(),
    /** Layers to fix, with their descendants (default: the whole page; usually the node ids of the issues). */
    ids: z.array(nodeId).max(500).optional(),
    preset: z.enum(BOARD_LINT_PRESETS).default('recommended'),
    /** Fix only these rules. */
    rules: z.array(z.enum(BOARD_LINT_RULES)).max(BOARD_LINT_RULES.length).optional(),
    /** Also apply each issue's first suggestion (snap radius / spacing to the scale, raise small text, groups → frames, delete hidden layers). */
    suggestions: z.boolean().default(false),
});
export type AiLintFixDto = z.infer<typeof AiLintFixSchema>;

// POST /boards/:id/ai/ask
export const AiAskSchema = z.object({
    question: z.string().trim().min(2).max(2000),
    page: pageId.optional(),
});
export type AiAskDto = z.infer<typeof AiAskSchema>;
