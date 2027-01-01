import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { BOARD_PERMS as P } from './services/boards-access.service';
import { BoardFigmaService } from './services/board-figma.service';
import { BoardScriptsService } from './services/board-scripts.service';
import { BoardPluginsService, PLUGINS_MANAGE_PERM } from './services/board-plugins.service';
import { FigmaImportSchema, PluginListQuerySchema, PluginRunSchema, PluginUpsertSchema, ScriptRunSchema } from './dto/board-extensions.dto';

const uuid = z.string().uuid();

/**
 * 21 §21 — MCP tools for the Figma REST import, Plugin API scripts and organization plugins: the same services,
 * permission keys and board roles as REST. Script runs and plugin changes are sensitive (they execute code on boards).
 */
@Injectable()
export class BoardExtensionsMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly figma: BoardFigmaService,
        private readonly scripts: BoardScriptsService,
        private readonly plugins: BoardPluginsService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.BOARDS;
        this.registry.registerMany([
            {
                name: 'boards_figma_status', description: 'Whether the organization has connected Figma (Admin → Integrations), which boards_figma_import needs.',
                permission: P.read, module: M, resource_type: 'board', read_only: true, input: z.object({}),
                handler: (ctx) => this.figma.status(ctx),
            },
            {
                name: 'boards_figma_import', description: 'Import a Figma file by its figma.com link (…/design/<key>/…, optionally ?node-id=) with the organization\'s Figma connection: a new DESIGN board, or new pages in board_id (Editor role). Returns the board id and a fidelity report (pages, layers, unsupported types, substituted fonts). Fails with figma_not_connected until an admin connects Figma in Admin → Integrations.',
                permission: P.create, module: M, resource_type: 'board', input: FigmaImportSchema,
                handler: (ctx, args) => this.figma.import(ctx, args),
            },
            {
                name: 'boards_script_run', description: 'Run JavaScript with the Figma Plugin API as `figma` on a board you can edit (isolated sandbox: no network, 10 s, 256 MB). `inputs` and `selection` (node ids) are globals; console.log output comes back in logs; the last expression is the result. Members see the changes live. A script that throws changes nothing; the error has the line number.',
                permission: P.scripts, module: M, resource_type: 'board', sensitive: true, read_only: false, input: ScriptRunSchema.extend({ board_id: uuid }),
                handler: (ctx, { board_id, ...dto }) => this.scripts.run(ctx, board_id, dto),
            },
            {
                name: 'boards_plugins_list', description: 'List the organization\'s board plugins (name, description, placement MENU | TOOLBAR, typed inputs). Managers also get disabled plugins and the code.',
                permission: P.read, module: M, resource_type: 'board_plugin', read_only: true, input: PluginListQuerySchema,
                handler: (ctx, args) => this.plugins.list(ctx, args),
            },
            {
                name: 'boards_plugins_get', description: 'Get one board plugin: name, description, placement, typed inputs and, for managers, the code and enabled flag.',
                permission: P.read, module: M, resource_type: 'board_plugin', input: z.object({ plugin_id: uuid }),
                handler: (ctx, { plugin_id }) => this.plugins.get(ctx, plugin_id),
            },
            {
                name: 'boards_plugin_starters_list', description: 'List the built-in starter plugins (key, name, description, placement, inputs) that boards_plugin_upsert can install with starter: <key>.',
                permission: PLUGINS_MANAGE_PERM, module: M, resource_type: 'board_plugin', input: z.object({}),
                handler: async () => this.plugins.starters(),
            },
            {
                name: 'boards_plugin_run', description: 'Run an organization plugin on a board you can edit, with its inputs (validated against the plugin\'s input list; defaults fill the rest) and optional selection (node ids).',
                permission: P.update, module: M, resource_type: 'board', read_only: false, input: PluginRunSchema.extend({ board_id: uuid, plugin_id: uuid }),
                handler: (ctx, { board_id, plugin_id, ...dto }) => this.plugins.run(ctx, board_id, plugin_id, dto),
            },
            {
                name: 'boards_plugin_upsert', description: 'Create a board plugin (name, code, inputs, placement), install a built-in starter (starter: sticky-grid | rename-layers | color-palette), or change one (plugin_id + fields). Needs boards.libraries.manage and boards.scripts.run.',
                permission: PLUGINS_MANAGE_PERM, module: M, resource_type: 'board_plugin', sensitive: true, read_only: false, input: PluginUpsertSchema,
                handler: (ctx, args) => this.plugins.upsert(ctx, args),
            },
            {
                name: 'boards_plugin_delete', description: 'Delete an organization board plugin. Needs boards.libraries.manage and boards.scripts.run.',
                permission: PLUGINS_MANAGE_PERM, module: M, resource_type: 'board_plugin', sensitive: true, read_only: false, input: z.object({ plugin_id: uuid }),
                handler: (ctx, { plugin_id }) => this.plugins.remove(ctx, plugin_id),
            },
        ]);
    }
}
