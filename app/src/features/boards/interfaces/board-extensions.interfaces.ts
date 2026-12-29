import type { BoardKind } from "./boards.interfaces";

/** 21 §8, §28 — Figma REST import, Plugin API scripts and organization plugins (api/src/modules/boards/dto/board-extensions.dto.ts). */

// --- Figma REST import ---------------------------------------------------------------------------------------------

export interface FigmaConnectionStatus {
    connected: boolean;
    /** "Connect Figma in Admin → Integrations" when not connected. */
    message: string | null;
}

export interface FigmaImportDto {
    /** figma.com link (…/design/<key>/…, optionally ?node-id=). */
    url: string;
    title?: string;
    kind?: BoardKind;
    space_id?: string | null;
    folder_id?: string | null;
    /** Add the Figma pages to this board (Editor role) instead of creating a board. */
    board_id?: string;
}

export interface FigmaImportReport {
    source_format: "figma_rest";
    file_name: string;
    file_key: string;
    node_id: string | null;
    pages: number;
    nodes: number;
    by_type: Record<string, number>;
    unsupported: Record<string, number>;
    images: { referenced: number; stored: number; missing: number };
    vectors: { requested: number; converted: number; placeholders: number };
    fonts_substituted: string[];
    property_errors: number;
    warnings: string[];
    page_ids: string[];
    figma_requests: number;
}

export interface FigmaImportResult {
    job_id: string;
    board_id: string;
    format: "FIGMA_REST";
    report: FigmaImportReport;
}

/** Error codes of the Figma import the UI handles specially. */
export type FigmaImportErrorCode =
    | "figma_not_connected" | "figma_url_invalid" | "figma_forbidden" | "figma_file_not_found" | "figma_node_not_found"
    | "figma_rate_limited" | "figma_too_large" | "figma_file_empty" | "figma_error" | "board_import_failed";

// --- Scripts -------------------------------------------------------------------------------------------------------

export interface ScriptRunDto {
    code: string;
    /** Page id the script starts on (`figma.currentPage`). */
    page?: string;
    inputs?: Record<string, unknown>;
    /** Node ids: the `selection` global and `figma.currentPage.selection`. */
    selection?: string[];
}

export interface ScriptRunError {
    /** SyntaxError, TypeError, TimeoutError, MemoryError, … */
    name: string;
    message: string;
    /** Line / column in the script (1-based), when known. */
    line: number | null;
    column: number | null;
}

export interface ScriptRunResult {
    ok: boolean;
    /** console output (capped at 200 lines). */
    logs: string[];
    /** The script's last expression / return value (JSON). */
    result: unknown;
    changed_nodes: number;
    changed: { created: number; updated: number; deleted: number; ids: string[] };
    duration_ms: number;
    error: ScriptRunError | null;
}

// --- Organization plugins ------------------------------------------------------------------------------------------

export const BoardPluginPlacements = { MENU: "MENU", TOOLBAR: "TOOLBAR" } as const;
export type BoardPluginPlacement = (typeof BoardPluginPlacements)[keyof typeof BoardPluginPlacements];

export const BoardPluginInputTypes = { text: "text", number: "number", boolean: "boolean", color: "color", select: "select" } as const;
export type BoardPluginInputType = (typeof BoardPluginInputTypes)[keyof typeof BoardPluginInputTypes];

export interface BoardPluginInputSpec {
    key: string;
    label: string;
    type: BoardPluginInputType;
    /** select only */
    options?: string[];
    default?: string | number | boolean;
}

export interface BoardPlugin {
    id: string;
    name: string;
    description: string | null;
    /** Lucide icon name. */
    icon: string | null;
    placement: BoardPluginPlacement;
    inputs: BoardPluginInputSpec[];
    enabled: boolean;
    version: number;
    created_at: string;
    updated_at: string;
    /** Managers only (boards.libraries.manage + boards.scripts.run). */
    code?: string;
    created_by_membership_id?: string | null;
    updated_by_membership_id?: string | null;
}

export interface BoardPluginList {
    items: BoardPlugin[];
    /** The caller may create / edit / delete plugins. */
    can_manage: boolean;
}

export interface BoardPluginStarter {
    key: string;
    name: string;
    description: string;
    icon: string;
    placement: BoardPluginPlacement;
    inputs: BoardPluginInputSpec[];
    code: string;
}

export interface CreateBoardPluginDto {
    name: string;
    description?: string | null;
    icon?: string | null;
    placement?: BoardPluginPlacement;
    code: string;
    inputs?: BoardPluginInputSpec[];
    enabled?: boolean;
}
export type UpdateBoardPluginDto = Partial<CreateBoardPluginDto>;

export interface BoardPluginRunDto {
    inputs?: Record<string, unknown>;
    page?: string;
    selection?: string[];
}

export interface BoardPluginRunResult extends ScriptRunResult {
    plugin: { id: string; name: string; version: number };
}
