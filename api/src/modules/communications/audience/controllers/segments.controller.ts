import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { SegmentsService } from '../segments.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { CreateSegmentDto, PreviewSegmentDto, SegmentQuery, SegmentQuerySchema, UpdateSegmentDto } from '../dto/audience.dto';
import { BaseListQuery, BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export const SEGMENT_ID = { name: 'id', description: 'ID of the segment (UUID).' };

@ApiTags('Communications · Segments')
@ApiBearerAuth()
@Controller('communications/segments')
@UseGuards(JwtGuard, PermissionsGuard)
export class SegmentsController {
    constructor(private readonly segments: SegmentsService) { }

    @Get()
    @RequirePermission('communications.segments.read')
    @ApiOperation({
        summary: 'List segments',
        description: [
            'Returns a page of saved segments, most recently updated first. Each segment includes its `definition`, `last_count` and `last_evaluated_at`, the number of campaign audiences that use it and the member who created it.',
            '',
            'Filter by `entity_type`; `channel` returns segments for that channel plus segments without a channel. `search` matches the name. Archived segments are hidden unless you pass `archived=true`, which returns only archived ones. Sort with `order_by` set to `name`, `created_at`, `updated_at` or `last_count`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SegmentQuerySchema)) query: SegmentQuery) {
        return this.segments.findAll(ctx, query);
    }

    @Get('fields')
    @RequirePermission('communications.segments.read')
    @ApiOperation({
        summary: 'List segment builder fields',
        description: [
            'Returns the fields and operators you can use in a segment `definition`, grouped by entity type: `CRM_CONTACT`, `CRM_COMPANY` and `MEMBERSHIP`. Build your filter UI from this catalog instead of hard-coding it.',
            '',
            'Each field has a `key` (the value for `field` in a rule), a `label`, a `type` (`string`, `enum`, `id`, `date`, `array`, `tag` or `consent`), a `group`, the allowed `ops` and, for enums, the `options`. Contact fields include company fields as `company.*` and consent per channel as `consent.EMAIL` and `consent.SMS`.',
        ].join('\n'),
    })
    fields() {
        return this.segments.fields();
    }

    @Post('preview')
    @RequirePermission('communications.segments.read')
    @ApiOperation({
        summary: 'Preview a segment definition',
        description: [
            'Evaluates a segment definition without saving it, so you can show the audience size while someone builds the filter.',
            '',
            'The response has `count` (all matching records), a `sample` of up to 10 matching recipients, and `excluded` with counts of matching contacts that have no address for the channel (`no_address`), have not opted in (`no_consent`, skipped when `require_consent` is `false`) or are suppressed (`suppressed`, email only). `entity_type` defaults to `CRM_CONTACT` and `channel` to email; exclusions are not computed for `MEMBERSHIP` segments.',
            '',
            'An invalid definition answers `400` `segment_definition_invalid` with the first validation `issues`.',
        ].join('\n'),
    })
    preview(@CurrentOrg() ctx: OrgContext, @Body() dto: PreviewSegmentDto) {
        return this.segments.preview(ctx, dto);
    }

    @ApiOperation({
        summary: 'Get a segment',
        description: 'Returns one segment with its definition, last count and the campaign audiences that use it, each with the campaign `id`, `name`, `status` and `channel`. Answers `404` `segment_not_found` when the segment does not exist in your organization.',
    })
    @ApiParam(SEGMENT_ID)
    @Get(':id')
    @RequirePermission('communications.segments.read')
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.segments.findOne(ctx, id);
    }

    @Get(':id/members')
    @ApiParam(SEGMENT_ID)
    @RequirePermission('communications.segments.read')
    @ApiOperation({
        summary: 'List members of a segment',
        description: 'Evaluates the segment now and returns a page of matching recipients, with their kind, address for the segment channel, name, language and time zone. Contacts are sorted by first name; members by join date. `search` matches first name, last name or email. Segments are dynamic, so the result reflects current CRM data, and consent and suppression are not applied here: they are checked when a campaign resolves its audience.',
    })
    members(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(BaseListQuerySchema)) query: BaseListQuery) {
        return this.segments.members(ctx, id, query);
    }

    @Post(':id/refresh')
    @ApiParam(SEGMENT_ID)
    @RequirePermission('communications.segments.read')
    @ApiOperation({
        summary: 'Recount a segment',
        description: 'Evaluates the segment now and stores the result in `last_count` and `last_evaluated_at`. Returns the updated segment. Counts are not refreshed automatically when CRM data changes, so call this before showing an up-to-date size.',
    })
    refresh(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.segments.refresh(ctx, id);
    }

    @ApiOperation({
        summary: 'Create a segment',
        description: [
            'Saves a dynamic audience defined by a filter tree. Segments are evaluated again each time a campaign is sent, so they always target the people who match at that moment.',
            '',
            'The `definition` is a rule `{ field, op, value }` or a group `{ and: [...] }` / `{ or: [...] }` of up to 50 nodes, nested as needed. Get the allowed fields and operators from the segment builder fields endpoint. `entity_type` defaults to `CRM_CONTACT` and `require_consent` to `true`. The segment is counted on creation (`last_count`).',
            '',
            'Errors: `400` `segment_definition_invalid` for an invalid tree; `409` `segment_conflict` for a taken name, or `segment_conflict_trashed` when a trashed segment holds it. Records an audit event and emits `communications.segment.created`.',
        ].join('\n'),
    })
    @Post()
    @RequirePermission('communications.segments.create')
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateSegmentDto) {
        return this.segments.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a segment',
        description: 'Changes a segment. Send only the fields to change. When `definition` or `entity_type` changes the segment is recounted. Campaigns that use the segment pick up the change the next time they resolve their audience. Errors match the create endpoint. Records an audit event with the previous name and definition and emits `communications.segment.updated`.',
    })
    @ApiParam(SEGMENT_ID)
    @Patch(':id')
    @RequirePermission('communications.segments.update')
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSegmentDto) {
        return this.segments.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Archive a segment',
        description: 'Archives the segment: it is hidden from the default list but kept and restorable at any time. Records an audit event and emits `communications.segment.archived`.',
    })
    @ApiParam(SEGMENT_ID)
    @Post(':id/archive')
    @RequirePermission('communications.segments.archive')
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.segments.archive(ctx, id, true);
    }

    @ApiOperation({
        summary: 'Restore an archived segment',
        description: 'Brings an archived segment back to the active segments. Records an audit event and emits `communications.segment.restored`.',
    })
    @ApiParam(SEGMENT_ID)
    @Post(':id/restore')
    @RequirePermission('communications.segments.archive')
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.segments.archive(ctx, id, false);
    }

    @ApiOperation({
        summary: 'Delete a segment',
        description: 'Moves the segment to the Campaigns trash, where it can be restored until the trash retention period ends. It keeps holding its name while in the trash. Answers `409` `segment_in_use` when a scheduled, sending or paused campaign uses it.',
    })
    @ApiParam(SEGMENT_ID)
    @Delete(':id')
    @RequirePermission('communications.segments.delete')
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.segments.remove(ctx, id);
    }
}
