import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { BoardSpacesService } from './services/board-spaces.service';
import { BoardSettingsService } from './services/board-settings.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { BOARD_PERMS } from './services/boards-access.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZParsed } from '@/shared/pipes/zod-validation.pipe';
import { BoardFolderListQuery, BoardFolderListQuerySchema, BoardSpaceListQuery, BoardSpaceListQuerySchema, CreateFolderDto, CreateFolderSchema, CreateSpaceDto, CreateSpaceSchema, SpaceMemberDto, SpaceMemberSchema, UpdateBoardSettingsDto, UpdateBoardSettingsSchema, UpdateFolderDto, UpdateFolderSchema, UpdateSpaceDto, UpdateSpaceSchema } from './dto/boards.dto';

/** 21 §4, §12 — spaces, folders and the organization's Boards settings. */
@ApiTags('Boards · Spaces & settings')
@ApiBearerAuth()
@Controller('board-spaces')
@UseGuards(JwtGuard, PermissionsGuard)
export class BoardSpacesController {
    constructor(private readonly spaces: BoardSpacesService, private readonly settings: BoardSettingsService) { }

    @ApiOperation({
        summary: 'List board spaces',
        description: 'Returns the spaces you created or are a member of (directly or through a team, branch or project), sorted by name, each with `board_count` and `member_count`. Holders of `boards.spaces.manage` or `boards.boards.manage_all` see every space. Pass `archived=true` to list archived spaces instead of active ones.',
    })
    @Get()
    @RequirePermission(BOARD_PERMS.read)
    list(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(BoardSpaceListQuerySchema)) q: BoardSpaceListQuery) {
        return this.spaces.list(ctx, { archived: q.archived === 'true' });
    }

    @ApiOperation({
        summary: 'Create a board space',
        description: "Creates a space for a team's boards and returns it with its members and folders. Each entry of `members` gets its own `role`, or `default_role` (default `EDITOR`); you are added as an editor. Optionally tie the space to a `team_id`, `branch_id` or `project_id`. Unknown members answer `404` `principal_not_found`. Records a `board_space.created` audit event.",
    })
    @Post()
    @RequirePermission(BOARD_PERMS.spaces)
    create(@CurrentOrg() ctx: OrgContext, @Body(ZParsed(CreateSpaceSchema)) dto: CreateSpaceDto) {
        return this.spaces.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Get Boards settings',
        description: "Returns the organization's Boards policy: whether boards can be public to the organization (`allow_organization_wide_boards`), the general access and role new boards start with, how long automatic checkpoints are kept (`checkpoint_retention_days`, default 90), `max_board_bytes` and `max_editors_per_board`. Defaults apply until settings are saved.",
    })
    @Get('settings')
    @RequirePermission(BOARD_PERMS.read)
    getSettings(@CurrentOrg() ctx: OrgContext) {
        return this.settings.get(ctx);
    }

    @ApiOperation({
        summary: 'Update Boards settings',
        description: "Changes the organization's Boards policy and returns the full settings. Send only the fields to change. Turning off `allow_organization_wide_boards` stops boards from being made public to the organization; boards that already are keep their general access. Records a `board.settings_changed` audit event.",
    })
    @Patch('settings')
    @RequirePermission(BOARD_PERMS.settings)
    updateSettings(@CurrentOrg() ctx: OrgContext, @Body(ZParsed(UpdateBoardSettingsSchema)) dto: UpdateBoardSettingsDto) {
        return this.settings.update(ctx, dto);
    }

    @Get('folders')
    @RequirePermission(BOARD_PERMS.read)
    @ApiOperation({
        summary: 'List board folders',
        description: 'Returns the folders of a space (`space_id`), or your personal folders when `space_id` is omitted, sorted by `sort_order` and then name, each with the number of boards it holds. A space you cannot see answers `404` `board_space_not_found`.',
    })
    folders(@CurrentOrg() ctx: OrgContext, @Query(ZParsed(BoardFolderListQuerySchema)) q: BoardFolderListQuery) {
        return this.spaces.folders(ctx, q.space_id);
    }

    @ApiOperation({
        summary: 'Create a board folder',
        description: 'Creates a folder in a space (`space_id`; the space must be visible to you) or among your personal folders, optionally inside `parent_id`, and returns it. The parent must be in the same space or personal area (`400` `board_folder_parent_invalid`).',
    })
    @Post('folders')
    @RequirePermission(BOARD_PERMS.create)
    createFolder(@CurrentOrg() ctx: OrgContext, @Body(ZParsed(CreateFolderSchema)) dto: CreateFolderDto) {
        return this.spaces.createFolder(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a board folder',
        description: 'Renames a folder, moves it under another `parent_id` (`null` for the top level) or changes its `sort_order`, and returns it. You can change the folders of spaces visible to you and your own personal folders; other folders answer `404` `board_folder_not_found`. The new parent must be a folder of the same space or personal area, and not the folder itself or one of its sub-folders (`400` `board_folder_parent_invalid`).',
    })
    @ApiParam({ name: 'folderId', description: 'ID of the folder (UUID).' })
    @Patch('folders/:folderId')
    @RequirePermission(BOARD_PERMS.create)
    updateFolder(@CurrentOrg() ctx: OrgContext, @Param('folderId', ParseUUIDPipe) folderId: string, @Body(ZParsed(UpdateFolderSchema)) dto: UpdateFolderDto) {
        return this.spaces.updateFolder(ctx, folderId, dto);
    }

    @ApiOperation({
        summary: 'Move a board folder to the trash',
        description: 'Moves a folder to the Boards trash and returns `purge_at`. Its boards and subfolders first move up to its parent folder (or the top level), so nothing inside is trashed; restoring brings the folder back empty, where it was. `404` `board_folder_not_found` for folders you cannot change.',
    })
    @ApiParam({ name: 'folderId', description: 'ID of the folder (UUID).' })
    @Delete('folders/:folderId')
    @RequirePermission(BOARD_PERMS.create)
    deleteFolder(@CurrentOrg() ctx: OrgContext, @Param('folderId', ParseUUIDPipe) folderId: string) {
        return this.spaces.deleteFolder(ctx, folderId);
    }

    @ApiOperation({
        summary: 'Get a board space',
        description: 'Returns a space with its members (with role and display name), its folders and `can_manage`. Spaces you are not a member of answer `404` `board_space_not_found`, unless you created the space or hold `boards.spaces.manage` or `boards.boards.manage_all`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the space (UUID).' })
    @Get(':id')
    @RequirePermission(BOARD_PERMS.read)
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.spaces.get(ctx, id);
    }

    @ApiOperation({
        summary: 'Update a board space',
        description: 'Changes the name, description, icon, colour, default role or linked team, branch or project of a space; `archived: true` archives it and `archived: false` brings it back. Space membership gives no access to boards while the space is archived. Only the space creator or a holder of `boards.spaces.manage` can change a space (`403` `permission_denied`). Returns the updated space and records a `board_space.updated` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the space (UUID).' })
    @Patch(':id')
    @RequirePermission(BOARD_PERMS.read)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZParsed(UpdateSpaceSchema)) dto: UpdateSpaceDto) {
        return this.spaces.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Add a member to a board space',
        description: 'Adds a member, team, branch, project or service account to the space with a `role` (default `EDITOR`), or changes their role when they are already a member. Space members get that role on every board in the space. Only the space creator or a holder of `boards.spaces.manage` can do this (`403` `permission_denied`). Returns the updated space and records a `board_space.member_added` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the space (UUID).' })
    @Post(':id/members')
    @RequirePermission(BOARD_PERMS.read)
    addMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZParsed(SpaceMemberSchema)) dto: SpaceMemberDto) {
        return this.spaces.addMember(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Remove a member from a board space',
        description: 'Removes an entry from the members of a space. Only the space creator or a holder of `boards.spaces.manage` can do this (`403` `permission_denied`). Returns the updated space and records a `board_space.member_removed` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the space (UUID).' })
    @ApiParam({ name: 'memberId', description: 'ID of the space membership entry (the `id` of an item in the `members` of the space, UUID).' })
    @Delete(':id/members/:memberId')
    @RequirePermission(BOARD_PERMS.read)
    removeMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
        return this.spaces.removeMember(ctx, id, memberId);
    }
}
