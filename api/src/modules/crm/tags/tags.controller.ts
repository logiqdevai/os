import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireOrgMember, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { TagsService } from './tags.service';
import { CreateTagDto, MergeTagDto, SetTaggingsDto, TagQuery, TagQuerySchema, UpdateTagDto } from './dto/tag.dto';

@ApiTags('Platform · Tags')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class TagsController {
    constructor(private readonly tags: TagsService) { }

    @Get('tags')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'List tags',
        description: "Returns up to 500 of the organization's tags, sorted by name, each with `usage` (the number of records carrying it). Filter with `entity_type` to get only tags that can be applied to that record type, and with `search` to match the name.",
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TagQuerySchema)) query: TagQuery) {
        return this.tags.findAll(ctx, query);
    }

    @Post('tags')
    @RequirePermission('platform.tags.manage')
    @ApiOperation({
        summary: 'Create a tag',
        description: 'Adds a tag to the organization vocabulary. A URL-safe `slug` is derived from the name; color defaults to `neutral`. Records a `tag.created` audit event and publishes `platform.tag.created`. Answers `409` `tag_exists` (with the existing `tag`) when a tag with the same slug exists.',
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTagDto) {
        return this.tags.create(ctx, dto);
    }

    @Patch('tags/:id')
    @RequirePermission('platform.tags.manage')
    @ApiOperation({
        summary: 'Update a tag',
        description: 'Renames a tag, changes its color or the record types it applies to. Renaming updates the slug; records keep the tag. Records a `tag.updated` audit event. Answers `409` `tag_exists` when the new name collides with another tag (merge them instead) and `404` `tag_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the tag (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTagDto) {
        return this.tags.update(ctx, id, dto);
    }

    @Post('tags/:id/merge')
    @RequirePermission('platform.tags.manage')
    @ApiOperation({
        summary: 'Merge a tag into another',
        description: 'Moves every record tagged with this tag to the tag in `into_id`, then deletes this tag. Records already carrying both keep a single tagging. Returns `{ success: true }` and records a `tag.merged` audit event. Answers `400` `tag_merge_self` when both IDs are the same and `404` `tag_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the tag (UUID).' })
    merge(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MergeTagDto) {
        return this.tags.merge(ctx, id, dto.into_id);
    }

    @Delete('tags/:id')
    @RequirePermission('platform.tags.manage')
    @ApiOperation({
        summary: 'Delete a tag',
        description: 'Permanently deletes the tag and removes it from every record. This cannot be undone. Returns `{ success: true }` and records a `tag.deleted` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the tag (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.tags.remove(ctx, id);
    }

    @Put('taggings')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Set the tags of a record',
        description: [
            "Replaces the full tag set of one company, contact, lead, deal or project with `tag_ids` and returns the resulting tags. You need the record type's update permission (for example `crm.deals.update` or `projects.projects.update`) and the record must be in your scope.",
            '',
            'When tags were added or removed, a `record.tags_changed` audit event is recorded and `platform.record.tagged` is published with the `added` and `removed` tag IDs.',
            '',
            '**Errors.** `400` `not_taggable` for an unsupported record type; `403` `permission_denied`; `404` `record_not_found`; `404` `tag_not_found` when a tag ID is unknown; `400` `tag_entity_mismatch` when a tag is restricted to other record types.',
        ].join('\n'),
    })
    set(@CurrentOrg() ctx: OrgContext, @Body() dto: SetTaggingsDto) {
        return this.tags.setTaggings(ctx, dto);
    }
}
