import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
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
    @ApiOperation({ summary: 'Whether the organization has connected Figma (Admin → Integrations)' })
    figmaStatus(@CurrentOrg() ctx: OrgContext) {
        return this.figma.status(ctx);
    }

    @Post('imports/figma')
    @RequirePermission(P.create)
    @ApiOperation({ summary: 'Import a Figma file by link (new board, or new pages in board_id with the Editor role)' })
    figmaImport(@CurrentOrg() ctx: OrgContext, @Body(v(FigmaImportSchema)) dto: FigmaImportDto) {
        return this.figma.import(ctx, dto);
    }

    // --- Organization plugins --------------------------------------------------------------------------------------

    @Get('plugins')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'Organization plugins (members: enabled ones without code; managers: all, with code)' })
    listPlugins(@CurrentOrg() ctx: OrgContext, @Query(v(PluginListQuerySchema)) q: PluginListQuery) {
        return this.plugins.list(ctx, q);
    }

    @Get('plugins/starters')
    @RequirePermission(PLUGINS_MANAGE_PERM)
    @ApiOperation({ summary: 'Built-in starter plugins an admin can install' })
    starters() {
        return this.plugins.starters();
    }

    @Post('plugins/starters/install')
    @RequirePermission(PLUGINS_MANAGE_PERM, P.scripts)
    @ApiOperation({ summary: 'Install a starter plugin for the organization' })
    installStarter(@CurrentOrg() ctx: OrgContext, @Body(v(InstallStarterSchema)) dto: InstallStarterDto) {
        return this.plugins.installStarter(ctx, dto);
    }

    @Post('plugins')
    @RequirePermission(PLUGINS_MANAGE_PERM, P.scripts)
    @ApiOperation({ summary: 'Create an organization plugin (needs boards.libraries.manage and boards.scripts.run)' })
    createPlugin(@CurrentOrg() ctx: OrgContext, @Body(v(CreatePluginSchema)) dto: CreatePluginDto) {
        return this.plugins.create(ctx, dto);
    }

    @Get('plugins/:pluginId')
    @RequirePermission(P.read)
    @ApiOperation({ summary: 'One plugin' })
    getPlugin(@CurrentOrg() ctx: OrgContext, @Param('pluginId', ParseUUIDPipe) pluginId: string) {
        return this.plugins.get(ctx, pluginId);
    }

    @Patch('plugins/:pluginId')
    @RequirePermission(PLUGINS_MANAGE_PERM, P.scripts)
    @ApiOperation({ summary: 'Change a plugin (code or inputs bump its version)' })
    updatePlugin(@CurrentOrg() ctx: OrgContext, @Param('pluginId', ParseUUIDPipe) pluginId: string, @Body(v(UpdatePluginSchema)) dto: UpdatePluginDto) {
        return this.plugins.update(ctx, pluginId, dto);
    }

    @Delete('plugins/:pluginId')
    @RequirePermission(PLUGINS_MANAGE_PERM, P.scripts)
    @ApiOperation({ summary: 'Delete a plugin' })
    deletePlugin(@CurrentOrg() ctx: OrgContext, @Param('pluginId', ParseUUIDPipe) pluginId: string) {
        return this.plugins.remove(ctx, pluginId);
    }

    // --- On a board ------------------------------------------------------------------------------------------------

    @Post(':id/scripts/run')
    @RequirePermission(P.scripts)
    @ApiOperation({ summary: 'Run a Figma Plugin API script on the board (isolated worker, 10 s; needs the Editor role)' })
    runScript(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(v(ScriptRunSchema)) dto: ScriptRunDto) {
        return this.scripts.run(ctx, id, dto);
    }

    @Post(':id/plugins/:pluginId/run')
    @RequirePermission(P.update)
    @ApiOperation({ summary: 'Run an organization plugin on the board with its inputs and the selection (needs the Editor role)' })
    runPlugin(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('pluginId', ParseUUIDPipe) pluginId: string, @Body(v(PluginRunSchema)) dto: PluginRunDto) {
        return this.plugins.run(ctx, id, pluginId, dto);
    }
}
