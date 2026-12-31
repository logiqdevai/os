import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { FoldersService } from '../services/folders.service';
import { CreateFolderDto, FolderTreeQuery, FolderTreeQuerySchema, MoveFolderDto, UpdateFolderDto } from '../dto/folders.dto';
import { LegalHoldDto } from '../dto/documents.dto';
import { BigIntInterceptor } from '../utils/serialize.utils';

const FOLDER_ID = { name: 'id', description: 'ID of the folder (UUID).' };

/** Folder hierarchy. */
@ApiTags('Files · Folders')
@ApiBearerAuth()
@Controller('files/folders')
@UseGuards(JwtGuard, PermissionsGuard)
@UseInterceptors(BigIntInterceptor)
export class FoldersController {
    constructor(private readonly folders: FoldersService) { }

    @Get('tree')
    @RequirePermission('documents.documents.read')
    @ApiOperation({
        summary: 'List the folder tree',
        description: [
            'Returns every folder you can see as a flat list, ordered by depth, sort order and name. Build the tree on the client from `parent_folder_id`; `path` holds the ancestor IDs and `depth` the level (0 = top level).',
            '',
            'Each folder includes its scope, color, customer visibility, legal hold flag, project and customer, plus `_count` of active documents and subfolders. Archived and deleted folders are left out.',
            '',
            'Without organization-wide scope on `documents.documents.read` you see organization-wide folders and folders of your branches, teams, projects and customers. Employee (HR) folders also need `employees.documents.read`. Narrow the list with `scope`, `project_id` or `company_id`.',
        ].join('\n'),
    })
    tree(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(FolderTreeQuerySchema)) query: FolderTreeQuery) {
        return this.folders.tree(ctx, query);
    }

    @Get(':id')
    @RequirePermission('documents.documents.read')
    @ApiParam(FOLDER_ID)
    @ApiOperation({
        summary: 'Get a folder',
        description: 'Returns one folder with `breadcrumbs` (the path from the top level), its direct visible `children` with document and subfolder counts, `is_favorite`, and `inherited_legal_hold` (the nearest folder above it under legal hold, or null). Returns `404` `folder_not_found` when the folder does not exist or you cannot see it.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.folders.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('documents.folders.manage')
    @ApiOperation({
        summary: 'Create a folder',
        description: [
            'Creates a folder at the top level or inside `parent_folder_id`. A subfolder inherits scope, branch, team, project, customer and customer visibility from its parent unless you set them.',
            '',
            'Names are unique per parent, case-insensitive, and cannot contain `\\ / : * ? " < > |`.',
            '',
            '- `409` `folder_conflict` when a folder with the same name exists in that place',
            '- `400` `folder_depth_exceeded` when the organization maximum nesting depth would be passed',
            '- `404` `folder_not_found` or `reference_not_found` for unknown parent, branch, team, project, customer or category',
            '',
            'Records a `folder.created` audit event and publishes `documents.folder.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateFolderDto) {
        return this.folders.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('documents.folders.manage')
    @ApiParam(FOLDER_ID)
    @ApiOperation({
        summary: 'Update a folder',
        description: 'Renames a folder or changes its description, default category, customer visibility, portal uploads, color or sort order. Only the fields you send change; the parent and scope change only by moving the folder. Documents inside keep their IDs. Returns `409` `folder_conflict` for a duplicate name and `409` `folder_system` when renaming a system folder. Records a `folder.updated` audit event and publishes `documents.folder.updated`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFolderDto) {
        return this.folders.update(ctx, id, dto);
    }

    @Post(':id/move')
    @RequirePermission('documents.folders.manage')
    @ApiParam(FOLDER_ID)
    @ApiOperation({
        summary: 'Move a folder',
        description: [
            'Moves a folder with all its subfolders and documents under a new parent, or to the top level when `parent_folder_id` is null. Paths and depths of every descendant are recomputed; document IDs never change. Moving to the current parent changes nothing.',
            '',
            '- `409` `folder_cycle` when the target is the folder itself or one of its subfolders',
            '- `409` `folder_conflict` when the target already has a folder with the same name',
            '- `409` `folder_system` for system folders',
            '- `400` `folder_depth_exceeded` when the subtree would nest too deep',
            '',
            'Returns the folder as Get a folder does. Records a `folder.moved` audit event and publishes `documents.folder.moved`.',
        ].join('\n'),
    })
    move(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MoveFolderDto) {
        return this.folders.move(ctx, id, dto.parent_folder_id ?? null);
    }

    @Delete(':id')
    @RequirePermission('documents.folders.manage')
    @ApiParam(FOLDER_ID)
    @ApiOperation({
        summary: 'Delete a folder',
        description: 'Deletes an empty folder. Move or delete its documents and subfolders first: `409` `folder_not_empty` otherwise. Documents in the trash do not count: they move to the parent folder (or the top level), so restoring one later puts it back in a folder that still exists. System folders (`409` `folder_system`) and folders under legal hold (`409` `folder_legal_hold`) cannot be deleted. The name becomes free for reuse at once. Records a `folder.deleted` audit event, publishes `documents.folder.deleted` and returns `{ "success": true }`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.folders.remove(ctx, id);
    }

    @Post(':id/favorite')
    @RequirePermission('documents.documents.read')
    @ApiParam(FOLDER_ID)
    @ApiOperation({
        summary: 'Add a folder to favorites',
        description: 'Adds the folder to your personal favorites. Idempotent. Returns `{ "is_favorite": true }`. Needs a membership (`400` `membership_required`).',
    })
    favorite(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.folders.favorite(ctx, id, true);
    }

    @Delete(':id/favorite')
    @RequirePermission('documents.documents.read')
    @ApiParam(FOLDER_ID)
    @ApiOperation({
        summary: 'Remove a folder from favorites',
        description: 'Removes the folder from your personal favorites. Idempotent: removing a folder that is not a favorite succeeds. Returns `{ "is_favorite": false }`.',
    })
    unfavorite(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.folders.favorite(ctx, id, false);
    }

    @Post(':id/legal-hold')
    @RequirePermission('documents.legal_hold.manage')
    @ApiParam(FOLDER_ID)
    @ApiOperation({
        summary: 'Place a legal hold on a folder',
        description: 'Puts the folder under legal hold with a required `reason`. The hold applies to every document in the folder and in all its subfolders: none of them can be moved to the trash or deleted permanently, and the folder itself cannot be deleted. Sending it again replaces the reason. Records a `folder.legal_hold_set` audit event and publishes `documents.legal_hold.set`.',
    })
    setHold(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LegalHoldDto) {
        return this.folders.setLegalHold(ctx, id, dto.reason);
    }

    @Delete(':id/legal-hold')
    @RequirePermission('documents.legal_hold.manage')
    @ApiParam(FOLDER_ID)
    @ApiOperation({
        summary: 'Release a folder legal hold',
        description: 'Removes the legal hold placed on this folder. Holds on documents inside it, or on folders above it, stay in force. Returns `409` `folder_not_held` when the folder has no hold of its own. Records a `folder.legal_hold_released` audit event and publishes `documents.legal_hold.released`.',
    })
    releaseHold(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.folders.releaseLegalHold(ctx, id);
    }
}
