import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import { TopicsService } from './topics.service';
import { CreateTopicInput, CreateTopicSchema, SetSubscriptionsInput, SetSubscriptionsSchema, TopicQuery, TopicQuerySchema, UpdateTopicInput, UpdateTopicSchema } from './dto/topic.dto';

const TOPIC_ID = { name: 'id', description: 'ID of the topic (UUID).' };
const CONTACT_ID = { name: 'contactId', description: 'ID of the CRM contact (UUID).' };

/** Preference-center topics and per-contact topic subscriptions (11). Topic definitions are organization settings. */
@ApiTags('Communications · Topics')
@ApiBearerAuth()
@Controller('communications/topics')
@UseGuards(JwtGuard, PermissionsGuard)
export class TopicsController {
    constructor(private readonly topics: TopicsService) { }

    @Get()
    @RequirePermission('communications.consents.read')
    @ApiOperation({
        summary: 'List topics',
        description: [
            'Returns a page of preference-center topics ordered by `sort_order`, then by name (or the `order_by` column: `name` or `created_at`). Each topic includes `subscribed_count` (contacts who opted in), `unsubscribed_count` (contacts who opted out) and `campaign_count`.',
            '',
            '`channel` returns topics for that channel plus topics for both channels; `search` matches the name. Archived topics are hidden unless you pass `archived=true`, which returns only archived ones.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TopicQuerySchema)) query: TopicQuery) {
        return this.topics.findAll(ctx, query);
    }

    @Post()
    @RequirePermission('communications.settings.manage')
    @ApiOperation({
        summary: 'Create a topic',
        description: [
            'Creates a topic recipients can subscribe to in the preference center, such as "Product updates" or "Events". Assign it to campaigns with `topic_id`: such campaigns only reach contacts subscribed to the topic, or contacts without a choice when `default_opt_in` is `true`.',
            '',
            'The `slug` is generated from the name when omitted. Answers `409` `topic_slug_taken` when the slug is in use. Records an audit event and emits `communications.topic.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(ZBody(CreateTopicSchema)) dto: CreateTopicInput) {
        return this.topics.create(ctx, dto);
    }

    @Get('contacts/:contactId')
    @ApiParam(CONTACT_ID)
    @RequirePermission('communications.consents.read')
    @ApiOperation({
        summary: 'Get the topic subscriptions of a contact',
        description: 'Returns the `contact` and every active topic with the contact state: `status` (the explicit choice, `UNKNOWN` when none), `source` and `updated_at` of the choice, and `effective`, which tells whether campaigns of the topic reach the contact (the explicit choice, or the topic `default_opt_in` when there is none). Answers `404` `contact_not_found` for an unknown contact.',
    })
    contact(@CurrentOrg() ctx: OrgContext, @Param('contactId', ParseUUIDPipe) contactId: string) {
        return this.topics.contactSubscriptions(ctx, contactId);
    }

    @Put('contacts/:contactId')
    @ApiParam(CONTACT_ID)
    @RequirePermission('communications.consents.manage')
    @ApiOperation({
        summary: 'Set the topic subscriptions of a contact',
        description: 'Saves the contact choices for the topics you list (1 to 100), with source `MANUAL`; topics you leave out keep their state. Topic subscriptions refine channel consent: a contact also needs consent on the channel when the campaign requires it. Answers `404` `contact_not_found` or `topic_not_found`. Records a sensitive audit event and emits `communications.topic_subscription.updated`. Returns the subscriptions as the get endpoint does.',
    })
    setContact(@CurrentOrg() ctx: OrgContext, @Param('contactId', ParseUUIDPipe) contactId: string, @Body(ZBody(SetSubscriptionsSchema)) dto: SetSubscriptionsInput) {
        return this.topics.setSubscriptions(ctx, contactId, dto);
    }

    @ApiOperation({
        summary: 'Get a topic',
        description: 'Returns one topic with its name, slug, description, channel, `default_opt_in`, `sort_order` and archive state. Answers `404` `topic_not_found` when it does not exist in your organization.',
    })
    @ApiParam(TOPIC_ID)
    @Get(':id')
    @RequirePermission('communications.consents.read')
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.topics.findOne(ctx, id);
    }

    @ApiOperation({
        summary: 'Update a topic',
        description: 'Changes a topic. Send only the fields to change; the slug is not regenerated when the name changes. Changing `default_opt_in` changes who receives campaigns of the topic among contacts without an explicit choice. Answers `409` `topic_slug_taken` for a slug in use. Records an audit event and emits `communications.topic.updated`.',
    })
    @ApiParam(TOPIC_ID)
    @Patch(':id')
    @RequirePermission('communications.settings.manage')
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(UpdateTopicSchema)) dto: UpdateTopicInput) {
        return this.topics.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Archive a topic',
        description: 'Archives the topic: it disappears from the preference center and from contact subscription lists, but subscriptions are kept and it can be restored at any time. Records an audit event and emits `communications.topic.archived`.',
    })
    @ApiParam(TOPIC_ID)
    @Post(':id/archive')
    @RequirePermission('communications.settings.manage')
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.topics.archive(ctx, id, true);
    }

    @ApiOperation({
        summary: 'Restore an archived topic',
        description: 'Brings an archived topic back to the preference center with its subscriptions. Records an audit event and emits `communications.topic.restored`.',
    })
    @ApiParam(TOPIC_ID)
    @Post(':id/restore')
    @RequirePermission('communications.settings.manage')
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.topics.archive(ctx, id, false);
    }

    @ApiOperation({
        summary: 'Delete a topic',
        description: 'Deletes the topic permanently; it does not go to the trash and cannot be restored. Returns `{ success: true }`. Answers `409` `topic_in_use` when a scheduled, sending or paused campaign uses it; archive it instead. Records a sensitive audit event and emits `communications.topic.deleted`.',
    })
    @ApiParam(TOPIC_ID)
    @Delete(':id')
    @RequirePermission('communications.settings.manage')
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.topics.remove(ctx, id);
    }
}
