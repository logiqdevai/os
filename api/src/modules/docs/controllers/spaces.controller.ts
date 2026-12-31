import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { WikiPermissionLevel, WikiPrincipalType } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { DocsSpacesService } from '../services/spaces.service';
import { DocsPagesService } from '../services/pages.service';
import { CreateSpaceDto, SpaceQuery, SpaceQuerySchema, UpdateSpaceDto } from '../dto/space.dto';

const SPACE_ID = { name: 'id', description: 'ID of the space (UUID).' };

class SpaceMemberLevelDto {
    @ApiProperty({ enum: WikiPrincipalType, description: 'Who gets access: a member (`MEMBERSHIP`), a `TEAM`, a `DEPARTMENT`, a `BRANCH` or a `ROLE`.' })
    @IsEnum(WikiPrincipalType)
    principal_type: WikiPrincipalType;

    @ApiProperty({ description: 'ID of the member, team, department, branch or role (UUID).' })
    @IsUUID()
    principal_id: string;

    @ApiProperty({ enum: WikiPermissionLevel, description: '`VIEW` reads pages, `COMMENT` also comments, `EDIT` also creates and edits pages, `MANAGE` also manages the space and its access.' })
    @IsEnum(WikiPermissionLevel)
    level: WikiPermissionLevel;
}

@ApiTags('Docs · Spaces')
@ApiBearerAuth()
@Controller('docs/spaces')
@UseGuards(JwtGuard, PermissionsGuard)
export class DocsSpacesController {
    constructor(
        private readonly spaces: DocsSpacesService,
        private readonly pages: DocsPagesService,
    ) { }

    @Get()
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List spaces',
        description: [
            'Returns a paginated list of the spaces you can read. Public spaces are readable to everyone with docs access (narrowed by the branch, team or project scope of your `docs.pages.read`); private spaces only to their owner and the members, teams, branches and roles given access. Organization-wide holders of `docs.spaces.manage` see every space.',
            '',
            'Archived spaces are excluded unless `archived=true`. Filter by `kind`; `search` matches names. Results are ordered by the space `sort_order`, then by `order_by` (`name` by default, or `created_at`, `updated_at`).',
            '',
            'Each space includes its owner, team, branch and project, the number of access entries, `page_count` (readable, non-archived pages) and `last_page_update`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SpaceQuerySchema)) query: SpaceQuery) {
        return this.spaces.findAll(ctx, query);
    }

    @Get('directory')
    @RequireAnyPermission('docs.spaces.manage', 'docs.pages.update', 'docs.checklists.manage', 'docs.forms.assign')
    @ApiOperation({
        summary: 'Search the people directory',
        description: 'Looks up active members, teams (with their `kind`) and branches of the organization, for choosing space members, page grants, form assignees or checklist subjects. Returns up to 50 of each in `members`, `teams` and `branches`. `search` matches member names and email addresses, and team and branch names.',
    })
    @ApiQuery({ name: 'search', required: false, description: 'Text matched against member names and emails, and team and branch names.', schema: { type: 'string' } })
    directory(@CurrentOrg() ctx: OrgContext, @Query('search') search?: string) {
        return this.spaces.directory(ctx, search);
    }

    @Get(':id')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Get a space',
        description: 'Returns one space you can read, with its owner, team, branch, department and project, the labelled access entries in `members`, and your effective level in `my_level` (`VIEW`, `COMMENT`, `EDIT` or `MANAGE`). Answers `404` `wiki_space_not_found` when the space does not exist, is in the trash or is private to you.',
    })
    @ApiParam({ name: 'id', description: 'ID (UUID) or slug of the space.' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.spaces.findOne(ctx, id);
    }

    @Get(':id/tree')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Get the page tree of a space',
        description: 'Returns every readable, non-archived page of the space as a flat list ordered by depth, then position and title. Each entry has `id`, `parent_page_id` (`null` at the top level), `title`, `slug`, `icon`, `page_type`, `depth`, `sort_order` and `updated_at`; build the tree from `parent_page_id`. Answers `404` `wiki_space_not_found` when the space is not readable.',
    })
    @ApiParam({ name: 'id', description: 'ID (UUID) or slug of the space.' })
    tree(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.pages.tree(ctx, id);
    }

    @Post()
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Create a space',
        description: [
            'Creates a space, the top-level container for pages. A unique `slug` is generated from the name. The owner defaults to you, and you are added as a `MANAGE` member unless you are already listed in `members`; other `members` default to the `MEMBERSHIP` type and `VIEW` level.',
            '',
            'A private space (`is_private: true`) is visible only to its owner and members. `default_visibility` applies to new pages.',
            '',
            'Answers `400` `reference_not_found` when a team, department, branch, project, owner or member does not exist. Records `wiki_space.created` and emits `docs.space.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateSpaceDto) {
        return this.spaces.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Update a space',
        description: 'Updates the settings of a space: name, description, icon, color, kind, linked team, branch, department or project, owner, default page visibility, privacy, customer visibility and sort order. The slug does not change. Members are not part of an update; use the space member endpoints. You need manage access to the space (`403` `wiki_access_denied`). Answers `400` `reference_not_found` for unknown references. Records `wiki_space.updated` and emits `docs.space.updated`.',
    })
    @ApiParam(SPACE_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSpaceDto) {
        return this.spaces.update(ctx, id, dto);
    }

    @Post(':id/archive')
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Archive a space',
        description: 'Archives a space so it leaves the default space list. Archived spaces are never purged and can be unarchived at any time; their pages are not archived and stay readable. You need manage access to the space. Records `wiki_space.archived`, emits `docs.space.archived` and returns the space.',
    })
    @ApiParam(SPACE_ID)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.spaces.setArchived(ctx, id, true);
    }

    @Post(':id/unarchive')
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Unarchive a space',
        description: 'Brings an archived space back into the default space list. You need manage access to the space. Records `wiki_space.unarchived`, emits `docs.space.unarchived` and returns the space.',
    })
    @ApiParam(SPACE_ID)
    unarchive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.spaces.setArchived(ctx, id, false);
    }

    @Delete(':id')
    @RequirePermission('docs.spaces.manage', 'docs.pages.delete')
    @ApiOperation({
        summary: 'Move a space to trash',
        description: [
            'Moves a space and every page in it to the Docs trash. The space and its pages can be restored together until the Docs trash period ends; then a daily clean-up deletes them permanently.',
            '',
            'You need manage access to the space. Returns `success` and `purge_at` (or `null` when the trash is never emptied automatically). Records `wiki_space.trashed` and emits `docs.space.trashed`.',
        ].join('\n'),
    })
    @ApiParam(SPACE_ID)
    trash(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.spaces.trash(ctx, id);
    }

    @Post(':id/restore')
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Restore a space from trash',
        description: 'Restores a trashed space together with the pages that were trashed with it. Pages that were already in the trash before the space was trashed stay there. You need manage access to the space, and a private space is found only by its owner, its members and docs managers. Answers `404` `wiki_space_not_found` when the space is not in the trash or you cannot see it. Records `wiki_space.restored_from_trash`, emits `docs.space.restored_from_trash` and returns `{ success: true }`.',
    })
    @ApiParam(SPACE_ID)
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.spaces.restore(ctx, id);
    }

    @Get(':id/members')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List space members',
        description: 'Returns the access entries of a space you can read, oldest first. Each entry has `principal_type`, `principal_id`, `level` and a readable `principal_label`; member entries include `membership`, and team or department entries include `member_count`.',
    })
    @ApiParam(SPACE_ID)
    members(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.spaces.listMembers(ctx, id);
    }

    @Put(':id/members')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Add or update a space member',
        description: 'Gives a member, team, department, branch or role access to the space at the given level, or changes the level when they already have an entry. You need manage access to the space (`403` `wiki_access_denied`). Answers `404` `principal_not_found` when the principal does not exist in the organization. Records `wiki_space.member_set`, emits `docs.space.member_added` and returns the access entry.',
    })
    @ApiParam(SPACE_ID)
    setMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SpaceMemberLevelDto) {
        return this.spaces.upsertMember(ctx, id, dto);
    }

    @Delete(':id/members/:memberId')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Remove a space member',
        description: 'Removes one access entry from the space. People who only had access through that entry lose access to a private space. You need manage access to the space. Answers `404` `wiki_space_member_not_found` when the entry is not part of this space. Records `wiki_space.member_removed` and returns `{ success: true }`.',
    })
    @ApiParam(SPACE_ID)
    @ApiParam({ name: 'memberId', description: 'ID of the access entry to remove (UUID), as returned by the list space members endpoint. This is the entry ID, not the membership ID.' })
    removeMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
        return this.spaces.removeMember(ctx, id, memberId);
    }
}
