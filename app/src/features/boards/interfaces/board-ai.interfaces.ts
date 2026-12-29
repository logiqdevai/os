/** 21 §14 — AI on boards (API: POST /boards/:id/ai/*). */

export type BoardAiGenerateKind = "diagram" | "wireframe" | "stickies";
export type BoardLintPreset = "recommended" | "strict" | "accessibility";
export type BoardLintRule =
    | "no-hardcoded-colors" | "no-default-names" | "prefer-auto-layout" | "consistent-spacing" | "consistent-radius" | "color-contrast" | "touch-target-size"
    | "text-style-required" | "min-text-size" | "no-hidden-layers" | "no-deeply-nested" | "no-empty-frames" | "pixel-perfect" | "no-groups" | "effect-style-required"
    | "no-mixed-styles" | "no-detached-instances";

export interface BoardAiUsage {
    input_tokens: number | null;
    output_tokens: number | null;
    cost_usd: number | null;
    attempts?: number;
}

export interface BoardAiGenerateDto {
    kind: BoardAiGenerateKind;
    prompt: string;
    /** Generate from material: spec, Prisma/SQL schema (ER), docker-compose / Terraform (architecture). */
    source_text?: string;
    page?: string;
    x?: number;
    y?: number;
    /** stickies: number of ideas (1–40, default 12). */
    count?: number;
}

export interface BoardAiGenerateResult {
    kind: BoardAiGenerateKind;
    /** Root layer of the result (a section for diagrams and stickies, the screen frame for wireframes): select / zoom to it. */
    node_id: string;
    title: string;
    /** Layer name on the board ("AI · …"). */
    name: string;
    node_ids?: string[];
    /** diagram: the Mermaid source that was imported. */
    mermaid?: string;
    warnings?: string[];
    model: string | null;
    usage: BoardAiUsage;
}

export interface BoardAiSummarizeDto {
    page?: string;
    write_to_board?: boolean;
}

export interface BoardAiTheme {
    title: string;
    summary: string;
    sticky_ids: string[];
}

export interface BoardAiProposedTask {
    title: string;
    description: string;
}

export interface BoardAiSummary {
    page: string;
    summary: string;
    themes: BoardAiTheme[];
    /** Suggestions only: the UI asks a person to confirm before creating Tasks. */
    proposed_tasks: BoardAiProposedTask[];
    /** Summary block written on the board (write_to_board), else null. */
    node_id: string | null;
    notes_read: number;
    model: string | null;
    usage: BoardAiUsage;
}

export interface BoardAiLintDto {
    page?: string;
    node?: string;
    preset?: BoardLintPreset;
    rules?: BoardLintRule[];
    limit?: number;
}

export interface BoardLintIssue {
    rule: BoardLintRule | string;
    severity: "error" | "warning" | "info" | string;
    message: string;
    node_id: string | null;
    node_name: string | null;
    path: string | null;
    suggestion: string | null;
    /** Applied by lint/fix without `suggestions`. */
    fixable: boolean;
    fix: unknown;
    suggestions: unknown[];
}

export interface BoardAiLintResult {
    page: string;
    counts: { errors: number; warnings: number; info: number; fixable: number; ignored: number };
    issues: BoardLintIssue[];
    spacing: {
        totalNodes: number;
        gridSize: number;
        gaps: { value: number; count: number; onGrid: boolean }[];
        paddings: { value: number; count: number; onGrid: boolean }[];
        offGridGaps: number[];
        offGridPaddings: number[];
    } | null;
    colors: {
        totalNodes: number;
        uniqueColors: number;
        variableColors: number;
        colors: { hex: string; count: number; variableName: string | null }[];
        similar?: unknown[];
    } | null;
}

export interface BoardAiLintFixDto {
    page?: string;
    /** Node ids of the issues to fix (default: the whole page). */
    ids?: string[];
    preset?: BoardLintPreset;
    rules?: BoardLintRule[];
    /** Also apply each issue's first suggestion. */
    suggestions?: boolean;
}

export interface BoardAiLintFixResult {
    page: string;
    [key: string]: unknown;
}

export interface BoardAiAskDto {
    question: string;
    page?: string;
}

export interface BoardAiAnswer {
    answer: string;
    model: string;
    usage: BoardAiUsage;
}

/** Error codes the AI endpoints return (besides board access errors). */
export type BoardAiErrorCode =
    | "ai_not_connected" | "ai_key_unreadable" | "ai_spend_limit_reached" | "ai_provider_error" | "board_ai_forbidden" | "board_read_only"
    | "board_ai_diagram_failed" | "board_ai_wireframe_failed" | "board_ai_nothing_to_summarize";
