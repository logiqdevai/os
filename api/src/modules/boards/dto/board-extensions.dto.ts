import { z } from 'zod';
import { BoardKind, BoardPluginPlacement } from 'generated/prisma';

/** 21 §8, §28 — Figma REST import, Plugin API scripts and organization plugins. */

const uuid = z.string().uuid();
/** OpenPencil scene ids (`<session>:<n>`). */
const nodeId = z.string().min(1).max(64);

// --- Figma REST import (21 §8) -----------------------------------------------------------------------------------

export const FigmaImportSchema = z.object({
    /** A figma.com file link: /file/…, /design/…, /board/… or /proto/… (optionally with ?node-id=). */
    url: z.string().trim().url().max(2000).meta({ description: 'Link to a figma.com file (`/file/…`, `/design/…`, `/board/…` or `/proto/…`). Add `?node-id=` to import a single node.', example: 'https://www.figma.com/design/AbC123xyz/Website-redesign?node-id=1-2' }),
    title: z.string().trim().min(1).max(200).optional().describe('Title of the new board. Defaults to the Figma file name.'),
    kind: z.nativeEnum(BoardKind).optional().describe('Kind of the new board. Default `DESIGN`.'),
    space_id: uuid.nullish().describe('Space of the new board.'),
    folder_id: uuid.nullish().describe('Folder of the new board.'),
    /** Import into this board (adds the Figma pages as new pages) instead of creating a board. */
    board_id: uuid.optional().describe('Add the Figma pages as new pages of this board instead of creating a board. Needs the Editor role on it.'),
});
export type FigmaImportDto = z.infer<typeof FigmaImportSchema>;

// --- Plugin API scripts (21 §8, §24) -----------------------------------------------------------------------------

export const SCRIPT_MAX_CODE = 200 * 1024;

export const ScriptRunSchema = z.object({
    /** JavaScript with the Figma Plugin API as `figma`. The last expression (or a top-level `return`) is the result. */
    code: z.string().min(1).max(SCRIPT_MAX_CODE).meta({ description: 'JavaScript to run, up to 200 KB, with the Figma Plugin API available as `figma`. The last expression, or a top-level `return`, is the result.', example: 'const r = figma.createRectangle();\nr.resize(200, 100);\nreturn r.id;' }),
    /** Page id the script starts on (`figma.currentPage`); default the first page. */
    page: nodeId.optional().describe('Page the script starts on (`figma.currentPage`). Defaults to the first page.'),
    /** Values exposed to the script as the `inputs` global. */
    inputs: z.record(z.string().max(64), z.unknown()).optional().describe('Values exposed to the script as the `inputs` global.'),
    /** Node ids exposed as the `selection` global and as `figma.currentPage.selection`. */
    selection: z.array(nodeId).max(500).optional().describe('Node IDs exposed as the `selection` global and as `figma.currentPage.selection` (up to 500).'),
});
export type ScriptRunDto = z.infer<typeof ScriptRunSchema>;

// --- Organization plugins (21 §28) -------------------------------------------------------------------------------

export const PLUGIN_INPUT_TYPES = ['text', 'number', 'boolean', 'color', 'select'] as const;

export const PluginInputSpecSchema = z.object({
    key: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]{0,39}$/, 'Use letters, digits and _ (starting with a letter)').describe('Key of the input in the `inputs` global: letters, digits and `_`, up to 40 characters, not starting with a digit.'),
    label: z.string().trim().min(1).max(80).describe('Label shown to the person running the plugin.'),
    type: z.enum(PLUGIN_INPUT_TYPES).describe('`text`, `number`, `boolean`, `color` (hex) or `select` (one of `options`).'),
    options: z.array(z.string().trim().min(1).max(80)).min(1).max(50).optional().describe('Choices of a `select` input (1–50). Only for `select`.'),
    default: z.union([z.string().max(2000), z.number(), z.boolean()]).optional().describe('Value used when the input is left empty.'),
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
    name: z.string().trim().min(1).max(80).describe('Plugin name, unique in the organization (ignoring case).'),
    description: z.string().trim().max(500).nullish().describe('What the plugin does.'),
    icon: lucideIcon.nullish().meta({ description: 'Lucide icon name.', example: 'grid-3x3' }),
    placement: z.nativeEnum(BoardPluginPlacement).default(BoardPluginPlacement.MENU).describe('`MENU`: listed in the Plugins menu of the editor. `TOOLBAR`: shown as a canvas tool.'),
    code: z.string().min(1).max(SCRIPT_MAX_CODE).describe('Figma Plugin API script, up to 200 KB. Input values are available as the `inputs` global and the selection as `selection`.'),
    inputs: pluginInputs.default([]).describe('Typed inputs the person running the plugin fills in (up to 20, unique keys).'),
    enabled: z.boolean().default(true).describe('Whether members can see and run the plugin.'),
});
export type CreatePluginDto = z.infer<typeof CreatePluginSchema>;

export const UpdatePluginSchema = z.object({
    name: z.string().trim().min(1).max(80).optional().describe('New name, unique in the organization (ignoring case).'),
    description: z.string().trim().max(500).nullish().describe('New description; `null` clears it.'),
    icon: lucideIcon.nullish().describe('New Lucide icon name; `null` clears it.'),
    placement: z.nativeEnum(BoardPluginPlacement).optional().describe('`MENU` or `TOOLBAR`.'),
    code: z.string().min(1).max(SCRIPT_MAX_CODE).optional().describe('New script. A change increments the plugin `version`.'),
    inputs: pluginInputs.optional().describe('New input definitions. A change increments the plugin `version`.'),
    enabled: z.boolean().optional().describe('Turn the plugin on or off for members.'),
}).refine((v) => Object.keys(v).length > 0, 'Nothing to change');
export type UpdatePluginDto = z.infer<typeof UpdatePluginSchema>;

export const PluginListQuerySchema = z.object({
    /** Only enabled plugins (what the editor shows). Managers see disabled ones too by default. */
    enabled: z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]).optional().describe('Plugin managers only: `true` for enabled plugins, `false` for disabled ones. Members always get enabled plugins.'),
    placement: z.nativeEnum(BoardPluginPlacement).optional().describe('Only plugins with this placement.'),
});
export type PluginListQuery = z.infer<typeof PluginListQuerySchema>;

export const PluginRunSchema = z.object({
    inputs: z.record(z.string().max(64), z.unknown()).default({}).describe('Values for the declared inputs of the plugin, by key. Missing values take the input default; unknown keys are rejected.'),
    page: nodeId.optional().describe('Page the plugin starts on. Defaults to the first page.'),
    selection: z.array(nodeId).max(500).optional().describe('Node IDs passed to the plugin as the selection (up to 500).'),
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
    key: z.string().min(1).max(60).describe('Key of the starter, from the starter list.'),
    /** Name for the installed plugin (defaults to the starter's name). */
    name: z.string().trim().min(1).max(80).optional().describe('Name of the installed plugin. Defaults to the name of the starter.'),
});
export type InstallStarterDto = z.infer<typeof InstallStarterSchema>;
