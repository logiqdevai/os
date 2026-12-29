import { z } from 'zod';
import { BoardKind, BoardPluginPlacement } from 'generated/prisma';

/** 21 §8, §28 — Figma REST import, Plugin API scripts and organization plugins. */

const uuid = z.string().uuid();
/** OpenPencil scene ids (`<session>:<n>`). */
const nodeId = z.string().min(1).max(64);

// --- Figma REST import (21 §8) -----------------------------------------------------------------------------------

export const FigmaImportSchema = z.object({
    /** A figma.com file link: /file/…, /design/…, /board/… or /proto/… (optionally with ?node-id=). */
    url: z.string().trim().url().max(2000),
    title: z.string().trim().min(1).max(200).optional(),
    kind: z.nativeEnum(BoardKind).optional(),
    space_id: uuid.nullish(),
    folder_id: uuid.nullish(),
    /** Import into this board (adds the Figma pages as new pages) instead of creating a board. */
    board_id: uuid.optional(),
});
export type FigmaImportDto = z.infer<typeof FigmaImportSchema>;

// --- Plugin API scripts (21 §8, §24) -----------------------------------------------------------------------------

export const SCRIPT_MAX_CODE = 200 * 1024;

export const ScriptRunSchema = z.object({
    /** JavaScript with the Figma Plugin API as `figma`. The last expression (or a top-level `return`) is the result. */
    code: z.string().min(1).max(SCRIPT_MAX_CODE),
    /** Page id the script starts on (`figma.currentPage`); default the first page. */
    page: nodeId.optional(),
    /** Values exposed to the script as the `inputs` global. */
    inputs: z.record(z.string().max(64), z.unknown()).optional(),
    /** Node ids exposed as the `selection` global and as `figma.currentPage.selection`. */
    selection: z.array(nodeId).max(500).optional(),
});
export type ScriptRunDto = z.infer<typeof ScriptRunSchema>;

// --- Organization plugins (21 §28) -------------------------------------------------------------------------------

export const PLUGIN_INPUT_TYPES = ['text', 'number', 'boolean', 'color', 'select'] as const;

export const PluginInputSpecSchema = z.object({
    key: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]{0,39}$/, 'Use letters, digits and _ (starting with a letter)'),
    label: z.string().trim().min(1).max(80),
    type: z.enum(PLUGIN_INPUT_TYPES),
    options: z.array(z.string().trim().min(1).max(80)).min(1).max(50).optional(),
    default: z.union([z.string().max(2000), z.number(), z.boolean()]).optional(),
}).superRefine((spec, ctx) => {
    if (spec.type === 'select' && !spec.options?.length) ctx.addIssue({ code: 'custom', message: 'A select input needs options', path: ['options'] });
    if (spec.type !== 'select' && spec.options) ctx.addIssue({ code: 'custom', message: 'Only select inputs have options', path: ['options'] });
});
export type PluginInputSpec = z.infer<typeof PluginInputSpecSchema>;

const pluginInputs = z.array(PluginInputSpecSchema).max(20).superRefine((list, ctx) => {
    const seen = new Set<string>();
    list.forEach((spec, i) => {
        if (seen.has(spec.key)) ctx.addIssue({ code: 'custom', message: `Duplicate input key ${spec.key}`, path: [i, 'key'] });
        seen.add(spec.key);
    });
});

const lucideIcon = z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'A Lucide icon name such as "grid-3x3"').max(60);

export const CreatePluginSchema = z.object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(500).nullish(),
    icon: lucideIcon.nullish(),
    placement: z.nativeEnum(BoardPluginPlacement).default(BoardPluginPlacement.MENU),
    code: z.string().min(1).max(SCRIPT_MAX_CODE),
    inputs: pluginInputs.default([]),
    enabled: z.boolean().default(true),
});
export type CreatePluginDto = z.infer<typeof CreatePluginSchema>;

export const UpdatePluginSchema = z.object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(500).nullish(),
    icon: lucideIcon.nullish(),
    placement: z.nativeEnum(BoardPluginPlacement).optional(),
    code: z.string().min(1).max(SCRIPT_MAX_CODE).optional(),
    inputs: pluginInputs.optional(),
    enabled: z.boolean().optional(),
}).refine((v) => Object.keys(v).length > 0, 'Nothing to change');
export type UpdatePluginDto = z.infer<typeof UpdatePluginSchema>;

export const PluginListQuerySchema = z.object({
    /** Only enabled plugins (what the editor shows). Managers see disabled ones too by default. */
    enabled: z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]).optional(),
    placement: z.nativeEnum(BoardPluginPlacement).optional(),
});
export type PluginListQuery = z.infer<typeof PluginListQuerySchema>;

export const PluginRunSchema = z.object({
    inputs: z.record(z.string().max(64), z.unknown()).default({}),
    page: nodeId.optional(),
    selection: z.array(nodeId).max(500).optional(),
});
export type PluginRunDto = z.infer<typeof PluginRunSchema>;

/** MCP: create (no plugin_id) or update (plugin_id) in one tool. */
export const PluginUpsertSchema = z.object({
    plugin_id: uuid.optional(),
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(500).nullish(),
    icon: lucideIcon.nullish(),
    placement: z.nativeEnum(BoardPluginPlacement).optional(),
    code: z.string().min(1).max(SCRIPT_MAX_CODE).optional(),
    inputs: pluginInputs.optional(),
    enabled: z.boolean().optional(),
    /** Install a starter by key instead of sending code (GET /boards/plugins/starters). */
    starter: z.string().max(60).optional(),
});
export type PluginUpsertDto = z.infer<typeof PluginUpsertSchema>;

export const InstallStarterSchema = z.object({
    key: z.string().min(1).max(60),
    /** Name for the installed plugin (defaults to the starter's name). */
    name: z.string().trim().min(1).max(80).optional(),
});
export type InstallStarterDto = z.infer<typeof InstallStarterSchema>;
