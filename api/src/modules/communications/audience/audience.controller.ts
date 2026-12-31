import { Body, Controller, Delete, Get, Param, ParseEnumPipe, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CommChannel } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { BaseListQuery, BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';
import { ListsService } from './lists.service';
import { SegmentsService } from './segments.service';
import { ComplianceService } from './compliance.service';
import {
    AddListMembersDto, ConsentQuery, ConsentQuerySchema, CreateRecipientListDto, CreateSegmentDto, CreateSuppressionDto, ListQuery, ListQuerySchema,
    PreviewSegmentDto, RemoveSuppressionDto, SegmentQuery, SegmentQuerySchema, SetConsentDto, SuppressionQuery, SuppressionQuerySchema, UpdateRecipientListDto, UpdateSegmentDto,
} from './dto/audience.dto';

const LIST_ID = { name: 'id', description: 'ID of the recipient list (UUID).' };
const SEGMENT_ID = { name: 'id', description: 'ID of the segment (UUID).' };
const CONTACT_ID = { name: 'contactId', description: 'ID of the CRM contact (UUID).' };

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

@ApiTags('Communications · Consent & suppression')
@ApiBearerAuth()
@Controller('communications')
@UseGuards(JwtGuard, PermissionsGuard)
export class ComplianceController {
    constructor(private readonly compliance: ComplianceService) { }

    @Get('consents')
    @RequirePermission('communications.consents.read')
    @ApiOperation({
        summary: 'List consent records',
        description: [
            'Returns a page of consent records, one per contact and channel, most recently updated first. Each record includes the `status`, `source`, `consented_at`, `withdrawn_at`, notes, evidence and the contact (name, email, mobile and company).',
            '',
            "Filter by `channel`, `status` or `source`. `search` matches the contact's first name, last name or email. Sort with `order_by` set to `updated_at`, `consented_at` or `created_at`. Contacts that never gave or refused consent have no record.",
        ].join('\n'),
    })
    consents(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ConsentQuerySchema)) query: ConsentQuery) {
        return this.compliance.consents(ctx, query);
    }

    @Get('consents/:contactId')
    @ApiParam(CONTACT_ID)
    @RequirePermission('communications.consents.read')
    @ApiOperation({
        summary: 'Get the consent of a contact',
        description: 'Returns the `contact`, its `consents` (one record per channel that has one) and `history`: the 50 most recent consent changes from the audit trail, newest first, with who made each change, through which channel (app, API or MCP) and the before and after values. Answers `404` `contact_not_found` when the contact does not exist in your organization.',
    })
    contactConsents(@CurrentOrg() ctx: OrgContext, @Param('contactId', ParseUUIDPipe) contactId: string) {
        return this.compliance.contactConsents(ctx, contactId);
    }

    @Put('consents/:contactId/:channel')
    @ApiParam(CONTACT_ID)
    @ApiParam({ name: 'channel', enum: CommChannel, description: 'Channel the consent applies to: `EMAIL` or `SMS`.' })
    @RequirePermission('communications.consents.manage')
    @ApiOperation({
        summary: 'Set the consent of a contact',
        description: [
            "Records a contact's marketing consent on one channel, creating or replacing the record. Store proof in `evidence` (for example the form, IP address and consent text version) for compliance audits.",
            '',
            "- `OPTED_IN` sets `consented_at` and lifts an active unsubscribe or consent-withdrawn suppression of the contact's address on that channel. With double opt-in on in the communication settings (the default), a contact who is not already opted in becomes `PENDING_DOUBLE_OPT_IN` instead and gets an email or SMS with a confirmation link (valid 7 days); the consent becomes `OPTED_IN` when they confirm. `PENDING_DOUBLE_OPT_IN` always sends the confirmation. Answers `400` `consent_no_address` when the contact has no address on that channel.",
            "- `OPTED_OUT` sets `withdrawn_at` and adds the contact's address to the suppression list with reason `CONSENT_WITHDRAWN`, so marketing stops immediately.",
            '',
            "`source` defaults to `MANUAL`. Omitted `notes` and `evidence` keep their previous values. The SMS address is the contact's mobile, or phone when no mobile is set.",
            '',
            "Records a sensitive audit event (shown in the contact's consent history) and emits `communications.consent.updated`. Answers `404` `contact_not_found` for an unknown contact.",
        ].join('\n'),
    })
    setConsent(
        @CurrentOrg() ctx: OrgContext,
        @Param('contactId', ParseUUIDPipe) contactId: string,
        @Param('channel', new ParseEnumPipe(CommChannel)) channel: CommChannel,
        @Body() dto: SetConsentDto,
    ) {
        return this.compliance.setConsent(ctx, contactId, channel, dto);
    }

    @Get('suppressions')
    @RequirePermission('communications.suppressions.manage')
    @ApiOperation({
        summary: 'List suppressed addresses',
        description: [
            'Returns a page of suppression entries, newest first. A suppressed address receives no campaign or one-off customer messages; entries with `blocks_transactional: true` (hard bounces, or entries added that way) also block transactional and notification messages.',
            '',
            'Each entry has the `channel`, normalized `address`, `reason`, `expires_at` (soft bounces expire after 7 days), notes, and the linked contact and source campaign when known. Filter by `channel` or `reason`; `search` matches part of the address. Removed entries are hidden unless you pass `removed=true`, which returns only removed ones. Sort with `order_by` set to `created_at`, `address` or `expires_at`.',
        ].join('\n'),
    })
    suppressions(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SuppressionQuerySchema)) query: SuppressionQuery) {
        return this.compliance.suppressions(ctx, query);
    }

    @Post('suppressions')
    @RequirePermission('communications.suppressions.manage')
    @ApiOperation({
        summary: 'Suppress an address',
        description: [
            'Adds an email address or phone number to the suppression list so it stops receiving campaign and one-off customer messages. Set `blocks_transactional: true` to block transactional and notification messages too, and `expires_at` for a temporary block.',
            '',
            'The address is normalized (lower-case email, E.164 phone) and linked to the matching CRM contact when one exists. Suppressing an address that is already listed, or was removed earlier, updates and reactivates the existing entry, so the call is safe to repeat. `reason` defaults to `MANUAL`.',
            '',
            'Answers `400` `invalid_address` for an invalid email or a phone number not in E.164 format. Records a sensitive audit event and emits `communications.suppression.added`.',
        ].join('\n'),
    })
    addSuppression(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateSuppressionDto) {
        return this.compliance.addSuppression(ctx, dto);
    }

    @Post('suppressions/:id/remove')
    @ApiParam({ name: 'id', description: 'ID of the suppression entry (UUID).' })
    @RequirePermission('communications.suppressions.manage')
    @ApiOperation({
        summary: 'Remove an address from the suppression list',
        description: 'Lifts a suppression so the address can receive messages again. The entry is kept with `removed_at` set, for the record; an optional `reason` is appended to its notes. Consent is not changed: contacts without opt-in are still skipped by campaigns that require consent. Answers `404` `suppression_not_found` for an unknown entry. Records a sensitive audit event and emits `communications.suppression.removed`.',
    })
    removeSuppression(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RemoveSuppressionDto) {
        return this.compliance.removeSuppression(ctx, id, dto.reason);
    }
}
