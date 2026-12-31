import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { BOARD_PERMS as P } from './services/boards-access.service';
import { BoardFigmaService } from './services/board-figma.service';
import { BoardScriptsService } from './services/board-scripts.service';
import { BoardPluginsService, PLUGINS_MANAGE_PERM } from './services/board-plugins.service';
import {
    CreatePluginDto, CreatePluginSchema, FigmaImportDto, FigmaImportSchema, InstallStarterDto, InstallStarterSchema, PluginListQuery, PluginListQuerySchema,
    PluginRunDto, PluginRunSchema, ScriptRunDto, ScriptRunSchema, UpdatePluginDto, UpdatePluginSchema,
} from './dto/board-extensions.dto';

const v = <T extends z.ZodTypeAny>(s: T) => new ZodValidationPipe(s);

const PLUGIN_ID = 'ID of the plugin (UUID).';

/**
 * 21 §8, §20, §28 — Figma REST import, Plugin API scripts and organization plugins. Registered before BoardsController
 * so `/boards/plugins` and `/boards/imports/figma` are not taken for a board id.
 */
@ApiTags('Boards')
@ApiBearerAuth()
@Controller('boards')
@UseGuards(JwtGuard, PermissionsGuard)
export class BoardExtensionsController {
    constructor(
        private readonly figma: BoardFigmaService,
        private readonly scripts: BoardScriptsService,
        private readonly plugins: BoardPluginsService,
    ) { }

    // --- Figma REST import -----------------------------------------------------------------------------------------

    @Get('imports/figma/status')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Get the Figma connection status',
        description: 'Tells whether the organization has an active Figma connection, which the Figma import needs. Returns `{ connected, message }`; when `connected` is `false`, `message` says how to connect Figma.',
    })
    figmaStatus(@CurrentOrg() ctx: OrgContext) {
        return this.figma.status(ctx);
    }

    @Post('imports/figma')
    @RequirePermission(P.create)
    @ApiOperation({
        summary: 'Import a Figma file',
        description: [
            "Imports a Figma file by its link (`/file/`, `/design/`, `/board/` or `/proto/`, optionally with `?node-id=` to import one node) using the organization's own Figma connection. Nothing is changed in Figma.",
            '',
            'Without `board_id` a new board is created (kind `DESIGN` by default). With `board_id`, the Figma pages are added as new pages of that board, which needs the Editor role (`403` `board_read_only`). Returns `{ job_id, board_id, format, report }`; the report holds page and node counts and warnings.',
            '',
            'Errors (`400`): `figma_not_connected`, `figma_forbidden` (the connected account cannot open the file), `figma_file_not_found`, `figma_rate_limited`, `figma_too_large`, `figma_error`, `board_import_failed`. Each import is tracked as a transfer job and recorded as a `board.imported` audit event.',
        ].join('\n'),
    })
    figmaImport(@CurrentOrg() ctx: OrgContext, @Body(v(FigmaImportSchema)) dto: FigmaImportDto) {
        return this.figma.import(ctx, dto);
    }

    // --- Organization plugins --------------------------------------------------------------------------------------

    @Get('plugins')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'List organization plugins',
        description: 'Returns the plugins of the organization as `{ items, can_manage }`, sorted by placement and name. Members see enabled plugins without their code. Plugin managers (holders of both `boards.libraries.manage` and `boards.scripts.run`) also see disabled plugins, with code, and can filter by `enabled`. Filter by `placement` (`MENU` or `TOOLBAR`).',
    })
    listPlugins(@CurrentOrg() ctx: OrgContext, @Query(v(PluginListQuerySchema)) q: PluginListQuery) {
        return this.plugins.list(ctx, q);
    }

    @Get('plugins/starters')
    @RequirePermission(PLUGINS_MANAGE_PERM)
    @ApiOperation({
        summary: 'List starter plugins',
        description: 'Returns the built-in starter plugins (`key`, name, description, icon, placement, inputs and code) that can be installed as organization plugins with the install endpoint.',
    })
    starters() {
        return this.plugins.starters();
    }

    @Post('plugins/starters/install')
    @RequirePermission(PLUGINS_MANAGE_PERM, P.scripts)
    @ApiOperation({
        summary: 'Install a starter plugin',
        description: 'Installs a built-in starter as an organization plugin, optionally under another `name`, and returns the plugin with its code. Errors: `404` `board_plugin_starter_not_found`, `409` `board_plugin_name_taken`. Records a `board_plugin.created` audit event.',
    })
    installStarter(@CurrentOrg() ctx: OrgContext, @Body(v(InstallStarterSchema)) dto: InstallStarterDto) {
        return this.plugins.installStarter(ctx, dto);
    }

    @Post('plugins')
    @RequirePermission(PLUGINS_MANAGE_PERM, P.scripts)
    @ApiOperation({
        summary: 'Create a plugin',
        description: [
            "Creates an organization plugin: a Figma Plugin API script (`code`, up to 200 KB) that members run from the editor's Plugins menu (`placement: MENU`) or as a canvas tool (`TOOLBAR`). `inputs` declares up to 20 typed inputs (`text`, `number`, `boolean`, `color` or `select`) that the person running it fills in. `icon` is a Lucide icon name.",
            '',
            'Plugin names are unique in the organization, ignoring case (`409` `board_plugin_name_taken`). Returns the plugin with its code. Records a `board_plugin.created` audit event with a hash of the code.',
        ].join('\n'),
    })
    createPlugin(@CurrentOrg() ctx: OrgContext, @Body(v(CreatePluginSchema)) dto: CreatePluginDto) {
        return this.plugins.create(ctx, dto);
    }

    @Get('plugins/:pluginId')
    @RequirePermission(P.read)
    @ApiOperation({
        summary: 'Get a plugin',
        description: 'Returns one plugin. Members get enabled plugins without their code (disabled ones answer `404` `board_plugin_not_found`); plugin managers get any plugin, with its code.',
    })
    @ApiParam({ name: 'pluginId', description: PLUGIN_ID })
    getPlugin(@CurrentOrg() ctx: OrgContext, @Param('pluginId', ParseUUIDPipe) pluginId: string) {
        return this.plugins.get(ctx, pluginId);
    }

    @Patch('plugins/:pluginId')
    @RequirePermission(PLUGINS_MANAGE_PERM, P.scripts)
    @ApiOperation({
        summary: 'Update a plugin',
        description: 'Changes a plugin; send only the fields to change (an empty body is rejected). Changing `code` or `inputs` increments `version`. `enabled: false` hides the plugin from members and stops it from running. Errors: `404` `board_plugin_not_found`, `409` `board_plugin_name_taken`. Returns the plugin with its code and records a `board_plugin.updated` audit event.',
    })
    @ApiParam({ name: 'pluginId', description: PLUGIN_ID })
    updatePlugin(@CurrentOrg() ctx: OrgContext, @Param('pluginId', ParseUUIDPipe) pluginId: string, @Body(v(UpdatePluginSchema)) dto: UpdatePluginDto) {
        return this.plugins.update(ctx, pluginId, dto);
    }

    @Delete('plugins/:pluginId')
    @RequirePermission(PLUGINS_MANAGE_PERM, P.scripts)
    @ApiOperation({
        summary: 'Delete a plugin',
        description: 'Deletes a plugin permanently and returns `{ id }`. Boards keep whatever the plugin already changed. `404` `board_plugin_not_found` for an unknown plugin. Records a `board_plugin.deleted` audit event.',
    })
    @ApiParam({ name: 'pluginId', description: PLUGIN_ID })
    deletePlugin(@CurrentOrg() ctx: OrgContext, @Param('pluginId', ParseUUIDPipe) pluginId: string) {
        return this.plugins.remove(ctx, pluginId);
    }

    // --- On a board ------------------------------------------------------------------------------------------------

    @Post(':id/scripts/run')
    @RequirePermission(P.scripts)
    @ApiOperation({
        summary: 'Run a script on a board',
        description: [
            'Runs JavaScript against the board with the Figma Plugin API available as `figma`. The last expression, or a top-level `return`, becomes `result`. `page` sets `figma.currentPage` (default the first page), `inputs` is exposed as the `inputs` global, and `selection` as the `selection` global and `figma.currentPage.selection`.',
            '',
            'Scripts run in an isolated worker without network or database access and are stopped after 10 seconds. A script that throws or times out changes nothing; check `ok` and `error`. Changes from a successful run are stored and show up live for everyone. Returns `ok`, `logs`, `result`, `changed` (`created`, `updated`, `deleted`, `ids`), `changed_nodes`, `duration_ms` and `error`.',
            '',
            'Needs the Editor role (`403` `board_read_only`). Records a `board.script_run` audit event with a hash of the code, and the code itself when it is 2 KB or less.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the board (UUID).' })
    runScript(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(ScriptRunSchema)) dto: ScriptRunDto) {
        return this.scripts.run(ctx, id, dto);
    }

    @Post(':id/plugins/:pluginId/run')
    @RequirePermission(P.update)
    @ApiOperation({
        summary: 'Run a plugin on a board',
        description: [
            'Runs an enabled organization plugin on the board with values for its declared `inputs` (defaults fill the gaps; unknown keys are rejected), an optional `page` and a `selection`. Unlike free-form scripts, this needs no script permission, only the Editor role on the board (`403` `board_read_only`). Returns the same result as running a script, plus the `plugin` ID, name and version.',
            '',
            'Errors: `400` `board_plugin_disabled`, `400` `board_plugin_inputs_invalid` with per-input `errors`, `404` `board_plugin_not_found`. Records a `board.plugin_run` audit event.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the board (UUID).' })
    @ApiParam({ name: 'pluginId', description: PLUGIN_ID })
    runPlugin(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('pluginId', ParseUUIDPipe) pluginId: string, @Body(v(PluginRunSchema)) dto: PluginRunDto) {
        return this.plugins.run(ctx, id, pluginId, dto);
    }
}
