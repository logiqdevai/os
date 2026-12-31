import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ConversationsService } from './conversations.service';
import {
    AddParticipantDto,
    AssignConversationDto,
    ConversationQuery,
    ConversationQuerySchema,
    CreateConversationDto,
    LogCallConversationDto,
    LogCallDto,
    MergeConversationDto,
    PostMessageDto,
    SnoozeConversationDto,
    UpdateConversationDto,
} from './dto/conversation.dto';

const CONVERSATION_ID = { name: 'id', description: 'ID of the support conversation (UUID).' };

@ApiTags('Support · Conversations')
@ApiBearerAuth()
@Controller('support/conversations')
@UseGuards(JwtGuard, PermissionsGuard)
export class ConversationsController {
    constructor(private readonly conversations: ConversationsService) { }

    @Get()
    @RequirePermission('support.conversations.read')
    @ApiOperation({
        summary: 'List conversations',
        description: [
            'Returns the unified inbox: a paginated list of customer conversations from every channel, most recent activity first. Merged conversations are never listed.',
            '',
            '**Views.** `view` narrows the list to `mine` (assigned to you), `unassigned`, `mentions` (an internal note mentions you) or `participating` (you are a participant). Default: `all`.',
            '',
            '**Filters and search.** Filter by `status` (comma-separated), inbox, channel type, priority, assignee, customer, contact and team. `search` matches the subject, customer name and email, company name and message text.',
            '',
            '**Sorting.** `order_by` accepts `last_message_at` (default), `created_at`, `priority` and `updated_at`.',
            '',
            'Each row includes the inbox, assignee, customer, up to three primary tickets, `last_message` (the first 200 characters of the latest message) and `unread`, which is `true` when the customer wrote after you last read the conversation.',
            '',
            '**Visibility.** With organization-wide scope on `support.conversations.read` you see every conversation; otherwise those in your branches, teams or customers, explicitly granted ones, and those you are assigned to or participate in.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ConversationQuerySchema)) query: ConversationQuery) {
        return this.conversations.findAll(ctx, query);
    }

    @Get('counts')
    @RequirePermission('support.conversations.read')
    @ApiOperation({
        summary: 'Get conversation view counts',
        description: 'Returns badge counts for the inbox views within your visibility scope: `all`, `mine`, `unassigned` and `mentions` count open and pending conversations (merged ones excluded); `snoozed` counts snoozed conversations; `unread` counts the open and pending ones where the customer wrote after you last read them.',
    })
    counts(@CurrentOrg() ctx: OrgContext) {
        return this.conversations.counts(ctx);
    }

    @Get(':id')
    @RequirePermission('support.conversations.read')
    @ApiParam(CONVERSATION_ID)
    @ApiOperation({
        summary: 'Get a conversation',
        description: [
            'Returns a conversation with its full thread, oldest message first: customer messages, agent and AI replies, internal notes, logged calls and system messages, each with author and attachments.',
            '',
            'The response also includes the inbox (with its signature), channel, assignee, team, customer company and contact, participants, primary and linked tickets with SLA state, the latest 3 CSAT ratings, `customer_history` (up to 10 other conversations of the same contact, company or email) and `other_open_conversations` (up to 10 open, pending or snoozed conversations of the same person that you can merge).',
            '',
            'Answers `404` `conversation_not_found` when the conversation does not exist or is outside your visibility scope.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.conversations.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('support.conversations.create')
    @ApiOperation({
        summary: 'Create a conversation',
        description: [
            'Starts a conversation with a first message and returns it in full. Use `first_message_kind: AGENT` (default) for an outbound message from you, or `CUSTOMER` to record an inbound request that reached you another way.',
            '',
            '**Channel.** Give `channel_id` to attach a connected channel (its type and inbox are used), or `channel_type` alone. The inbox falls back to the channel inbox, then the default inbox. A `contact_id` fills in the company, customer name, email and phone when they are not sent.',
            '',
            'For an outbound message you become the assignee, and the message is delivered like a reply: on an EMAIL conversation with a customer email it is sent as an email (its `delivery_status` starts at `PENDING`). Records an audit event and publishes `support.conversation.created` (plus `support.conversation.replied` for an outbound message).',
            '',
            '**Errors.** `400` `channel_type_mismatch` when `channel_type` differs from the channel type; `404` `channel_not_found`; `400` `channel_inactive` for a channel that is turned off; `404` `reference_not_found` for an unknown inbox, company or contact.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateConversationDto) {
        return this.conversations.create(ctx, dto);
    }

    @Post('calls')
    @RequirePermission('support.conversations.create')
    @ApiOperation({
        summary: 'Log a call as a new conversation',
        description: [
            'Records a phone call that starts a new conversation on a `PHONE` channel and returns the conversation. The call notes become the first message: a customer message for an `INBOUND` call, an agent message for an `OUTBOUND` call. Nothing is sent to the customer. You become the assignee either way.',
            '',
            'A `contact_id` fills in the company, name, email and phone. Records audit events and publishes `support.conversation.created` and `support.call.logged`.',
            '',
            'Answers `400` `channel_not_phone` when the channel is not a phone channel, `404` `channel_not_found` and `400` `channel_inactive`.',
        ].join('\n'),
    })
    logCallConversation(@CurrentOrg() ctx: OrgContext, @Body() dto: LogCallConversationDto) {
        return this.conversations.logCallConversation(ctx, dto);
    }

    @Post(':id/calls')
    @RequirePermission('support.conversations.reply')
    @ApiParam(CONVERSATION_ID)
    @ApiOperation({
        summary: 'Log a call on a conversation',
        description: [
            'Records another phone call, such as a call back or follow-up, on an existing conversation and returns the new message. The notes are stored as a customer message (`INBOUND`) or agent message (`OUTBOUND`) on the `PHONE` channel and are never sent to the customer.',
            '',
            'Logged calls count like other messages for linked tickets: an outbound call counts as an agent response for the SLA, an inbound call as a customer reply. Records an audit event and publishes `support.call.logged`. Answers `409` `conversation_merged` on a merged conversation.',
        ].join('\n'),
    })
    logCall(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LogCallDto) {
        return this.conversations.logCall(ctx, id, dto);
    }

    @Post(':id/messages')
    @RequirePermission('support.conversations.reply')
    @ApiParam(CONVERSATION_ID)
    @ApiOperation({
        summary: 'Post a message on a conversation',
        description: [
            'Adds a message and returns it. `kind: AGENT` is a public reply to the customer; `kind: INTERNAL_NOTE` is a private note that customers never see, and the active members in `mentions` are notified and added as participants.',
            '',
            '**Delivery.** On email conversations, and on form, API and phone conversations with a customer email, the reply is emailed to the customer (its `delivery_status` starts as `PENDING`). On portal, widget and live chat it is delivered in-app.',
            '',
            '**Side effects.** Replying to an unassigned conversation assigns it to you. Linked tickets record the first response, update their SLA timers and move from a `NEW` to an `OPEN` status. Using `canned_response_id` increases the usage count of that response (`404` `canned_response_not_found` when unknown). `then_status` sets the conversation status in the same call; `RESOLVED` needs `support.conversations.close` and requests a CSAT rating.',
            '',
            'Records an audit event and publishes `support.conversation.replied` or `support.conversation.note_added`. Answers `409` `conversation_merged` on a merged conversation.',
        ].join('\n'),
    })
    postMessage(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PostMessageDto) {
        return this.conversations.postMessage(ctx, id, dto);
    }

    @Post(':id/read')
    @RequirePermission('support.conversations.read')
    @ApiParam(CONVERSATION_ID)
    @ApiOperation({
        summary: 'Mark a conversation as read',
        description: 'Records that you have read the conversation up to now, which clears its `unread` flag in your inbox. If you were not a participant yet, you are added as a collaborator.',
    })
    markRead(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.conversations.markRead(ctx, id);
    }

    @Post(':id/assign')
    @RequirePermission('support.conversations.assign')
    @ApiParam(CONVERSATION_ID)
    @ApiOperation({
        summary: 'Assign a conversation',
        description: [
            'Sets the assignee and, optionally, the team of a conversation and returns it. Send `assignee_membership_id: null` to unassign; send `team_id: null` to clear the team, or leave it out to keep it.',
            '',
            'The previous assignee stays on the conversation as a collaborator. A system message is added to the thread. Records an audit event and publishes `support.conversation.assigned`.',
            '',
            'Answers `404` `membership_not_found` when the member is not active and `404` `reference_not_found` for an unknown team.',
        ].join('\n'),
    })
    assign(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignConversationDto) {
        return this.conversations.assign(ctx, id, dto);
    }

    @Patch(':id')
    @RequirePermission('support.conversations.update')
    @ApiParam(CONVERSATION_ID)
    @ApiOperation({
        summary: 'Update a conversation',
        description: [
            'Updates the subject, priority, team, customer company or contact, or the Cc list, and returns the conversation. Setting another `inbox_id` transfers the conversation: a system message is added and `support.conversation.transferred` is published instead of `support.conversation.updated`.',
            '',
            "`cc_emails` replaces the whole list; addresses are lowercased and de-duplicated, and the customer's own address is dropped. Records an audit event. Answers `404` `reference_not_found` for an unknown or archived inbox, team, company or contact.",
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateConversationDto) {
        return this.conversations.update(ctx, id, dto);
    }

    @Post(':id/snooze')
    @RequirePermission('support.conversations.update')
    @ApiParam(CONVERSATION_ID)
    @ApiOperation({
        summary: 'Snooze a conversation',
        description: 'Sets the conversation to `SNOOZED` until the given time and returns it. When that time passes, a background job reopens it; a customer reply reopens it earlier. Records an audit event and publishes `support.conversation.snoozed`. Answers `400` `snooze_in_past` when `until` is not in the future.',
    })
    snooze(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SnoozeConversationDto) {
        return this.conversations.snooze(ctx, id, dto.until);
    }

    @Post(':id/pending')
    @RequirePermission('support.conversations.update')
    @ApiParam(CONVERSATION_ID)
    @ApiOperation({
        summary: 'Mark a conversation as pending',
        description: 'Sets the conversation to `PENDING`, meaning you are waiting on the customer, and clears any snooze. The next customer message sets it back to `OPEN`. Records an audit event and publishes `support.conversation.status_changed`.',
    })
    pending(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.conversations.setPending(ctx, id);
    }

    @Post(':id/close')
    @RequirePermission('support.conversations.close')
    @ApiParam(CONVERSATION_ID)
    @ApiOperation({
        summary: 'Resolve a conversation',
        description: [
            'Sets the conversation to `RESOLVED`, records who resolved it and when, and returns it. Resolving an already resolved conversation changes nothing.',
            '',
            'Requests a CSAT rating from the customer when CSAT is enabled in the support settings and not turned off on the channel. Records an audit event and publishes `support.conversation.resolved`. Linked tickets keep their own status.',
        ].join('\n'),
    })
    close(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.conversations.close(ctx, id);
    }

    @Post(':id/reopen')
    @RequirePermission('support.conversations.close')
    @ApiParam(CONVERSATION_ID)
    @ApiOperation({
        summary: 'Reopen a conversation',
        description: 'Sets a resolved, pending or snoozed conversation back to `OPEN` and clears any snooze. Reopening a resolved conversation records `reopened_at`. Records an audit event and publishes `support.conversation.reopened`.',
    })
    reopen(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.conversations.reopen(ctx, id);
    }

    @Post(':id/participants')
    @RequirePermission('support.conversations.update')
    @ApiParam(CONVERSATION_ID)
    @ApiOperation({
        summary: 'Add a conversation participant',
        description: 'Adds a team member to the conversation, or changes their role when they already participate, and returns the participant. Default role: `COLLABORATOR`. Participants find the conversation in their `participating` view. Records an audit event. Answers `404` `membership_not_found` when the member is not active.',
    })
    addParticipant(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddParticipantDto) {
        return this.conversations.addParticipant(ctx, id, dto);
    }

    @Delete(':id/participants/:membershipId')
    @RequirePermission('support.conversations.update')
    @ApiParam(CONVERSATION_ID)
    @ApiParam({ name: 'membershipId', description: 'Membership ID of the participant to remove (UUID).' })
    @ApiOperation({
        summary: 'Remove a conversation participant',
        description: 'Removes a collaborator or mentioned member from the conversation. The assignee cannot be removed here; unassign the conversation instead. Records an audit event. Answers `404` `participant_not_found` when the member is not a removable participant.',
    })
    removeParticipant(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('membershipId', ParseUUIDPipe) membershipId: string) {
        return this.conversations.removeParticipant(ctx, id, membershipId);
    }

    @Post(':id/merge')
    @RequirePermission('support.conversations.update')
    @ApiParam({ name: 'id', description: 'ID of the conversation to merge away (UUID). Its messages move to the target.' })
    @ApiOperation({
        summary: 'Merge a conversation into another',
        description: [
            'Moves every message of this conversation into `into_conversation_id` and returns the target. The source is resolved and marked as merged, and tickets whose primary conversation was the source now point to the target. A system message on the target records the merge.',
            '',
            'Records an audit event and publishes `support.conversation.merged`. Answers `400` `merge_same` when both IDs are equal and `409` `merge_target_merged` when the target was itself merged.',
        ].join('\n'),
    })
    merge(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MergeConversationDto) {
        return this.conversations.merge(ctx, id, dto);
    }
}
