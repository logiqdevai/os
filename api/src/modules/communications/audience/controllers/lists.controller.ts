import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { ListsService } from '../lists.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { AddListMembersDto, CreateRecipientListDto, ListQuery, ListQuerySchema, UpdateRecipientListDto } from '../dto/audience.dto';
import { BaseListQuery, BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export const LIST_ID = { name: 'id', description: 'ID of the recipient list (UUID).' };

@ApiTags('Communications · Recipient lists')
@ApiBearerAuth()
@Controller('communications/lists')
@UseGuards(JwtGuard, PermissionsGuard)
export class ListsController {
    constructor(private readonly lists: ListsService) { }

    @Get()
    @RequirePermission('communications.recipient_lists.read')
    @ApiOperation({
        summary: 'List recipient lists',
        description: [
            'Returns a page of recipient lists, most recently updated first. Each list includes `member_count`, the number of campaign audiences that use it (`_count.audiences`) and the member who created it.',
            '',
            '`search` matches the list name. `channel` returns lists for that channel plus lists that work for both channels. Archived lists are hidden unless you pass `archived=true`, which returns only archived lists. Sort with `order_by` set to `name`, `created_at`, `member_count` or `updated_at`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ListQuerySchema)) query: ListQuery) {
        return this.lists.findAll(ctx, query);
    }

    @ApiOperation({
        summary: 'Get a recipient list',
        description: 'Returns one recipient list with its `member_count` and the number of campaign audiences that use it. Members are paged separately with the list members endpoint. Answers `404` `recipient_list_not_found` when the list does not exist in your organization.',
    })
    @ApiParam(LIST_ID)
    @Get(':id')
    @RequirePermission('communications.recipient_lists.read')
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.lists.findOne(ctx, id);
    }

    @Get(':id/members')
    @ApiParam(LIST_ID)
    @RequirePermission('communications.recipient_lists.read')
    @ApiOperation({
        summary: 'List members of a recipient list',
        description: "Returns a page of list members, newest first. Each member has its `kind` (`CRM_CONTACT`, `MEMBERSHIP` or `EXTERNAL`), the override or external `address` and `name`, and, when linked, the CRM contact (with email, mobile and company) or the organization member. `search` matches the address, the name and the linked contact's first name, last name or email.",
    })
    members(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(BaseListQuerySchema)) query: BaseListQuery) {
        return this.lists.members(ctx, id, query);
    }

    @ApiOperation({
        summary: 'Create a recipient list',
        description: [
            'Creates an empty static recipient list. Add people to it with the add members endpoint, then use it as a campaign audience.',
            '',
            'Set `channel` to restrict the list to email or SMS addresses; leave it out for a list that works for both. List names are unique in the organization: a taken name answers `409` `recipient_list_conflict`, or `409` `recipient_list_conflict_trashed` when the list holding the name is in the trash (restore it or delete it permanently first).',
            '',
            'Records an audit event and emits the `communications.recipient_list.created` event to webhooks and automations.',
        ].join('\n'),
    })
    @Post()
    @RequirePermission('communications.recipient_lists.create')
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateRecipientListDto) {
        return this.lists.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a recipient list',
        description: 'Changes the name, description or channel of a recipient list. Send only the fields to change. Existing members are not re-validated when the channel changes. Name conflicts answer `409` `recipient_list_conflict` or `recipient_list_conflict_trashed`. Records an audit event and emits `communications.recipient_list.updated`.',
    })
    @ApiParam(LIST_ID)
    @Patch(':id')
    @RequirePermission('communications.recipient_lists.update')
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRecipientListDto) {
        return this.lists.update(ctx, id, dto);
    }

    @Post(':id/members')
    @ApiParam(LIST_ID)
    @RequirePermission('communications.recipient_lists.update')
    @ApiOperation({
        summary: 'Add members to a recipient list',
        description: [
            'Adds up to 5,000 members in one call. Use it for single additions and for CSV imports (parse the file client-side into rows).',
            '',
            'Each row has a `kind`:',
            '',
            "- `CRM_CONTACT`: pass `contact_id`; an optional `address` overrides the contact's own address.",
            '- `MEMBERSHIP`: pass `membership_id` of an organization member.',
            '- `EXTERNAL`: pass `address`, an email address or an E.164 phone number. Emails are lower-cased; phone numbers are normalized.',
            '',
            'Rows that are already members are skipped. Invalid rows (unknown contact or member, invalid address) do not fail the batch: they come back in `invalid` with their zero-based `row` index and a `reason`. The response is `{ added, skipped, invalid, member_count }`. When no row is valid the call answers `400` `list_members_invalid` with the `invalid` rows.',
            '',
            'Records an audit event and emits `communications.recipient_list.members_added`.',
        ].join('\n'),
    })
    addMembers(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddListMembersDto) {
        return this.lists.addMembers(ctx, id, dto.members);
    }

    @ApiOperation({
        summary: 'Remove a member from a recipient list',
        description: 'Removes one member from the list and returns `{ success, member_count }`. The CRM contact or organization member itself is not affected. Answers `404` `list_member_not_found` when the member is not in this list. Records an audit event.',
    })
    @ApiParam(LIST_ID)
    @ApiParam({ name: 'memberId', description: 'ID of the list member entry (UUID), not the contact or membership ID.' })
    @Delete(':id/members/:memberId')
    @RequirePermission('communications.recipient_lists.update')
    removeMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
        return this.lists.removeMember(ctx, id, memberId);
    }

    @ApiOperation({
        summary: 'Archive a recipient list',
        description: 'Archives the list: it disappears from the default list view but keeps its members and stays restorable at any time. Records an audit event and emits `communications.recipient_list.archived`.',
    })
    @ApiParam(LIST_ID)
    @Post(':id/archive')
    @RequirePermission('communications.recipient_lists.archive')
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.lists.archive(ctx, id, true);
    }

    @ApiOperation({
        summary: 'Restore an archived recipient list',
        description: 'Brings an archived list back to the active lists. Records an audit event and emits `communications.recipient_list.restored`.',
    })
    @ApiParam(LIST_ID)
    @Post(':id/restore')
    @RequirePermission('communications.recipient_lists.archive')
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.lists.archive(ctx, id, false);
    }

    @ApiOperation({
        summary: 'Delete a recipient list',
        description: 'Moves the list to the Campaigns trash, where it can be restored until the trash retention period ends. The list keeps holding its name while it is in the trash. Answers `409` `recipient_list_in_use` when a scheduled, sending or paused campaign uses the list.',
    })
    @ApiParam(LIST_ID)
    @Delete(':id')
    @RequirePermission('communications.recipient_lists.delete')
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.lists.remove(ctx, id);
    }
}
