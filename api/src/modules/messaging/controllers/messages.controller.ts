import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ChannelsService } from '../services/channels.service';
import { MessagesService } from '../services/messages.service';
import { MessageRemindersService } from '../services/message-reminders.service';
import { CreateMessageReminderDto, ListMessageRemindersQuery, UpdateMessageReminderDto } from '../dto/message-reminder.dto';
import { PresenceService } from '../services/presence.service';
import { MessageWorkService } from '../services/message-work.service';
import { OpenDmDto } from '../dto/channel.dto';
import { EditMessageDto, ForwardMessageDto, ReactionDto, RescheduleMessageDto, SaveMessageDto, SetMessageExpiryDto, UpdatePresenceDto } from '../dto/message.dto';
import {
    DirectoryQuery, DirectoryQuerySchema, InboxQuery, InboxQuerySchema, PresenceQuery, PresenceQuerySchema, SearchMessagesQuery, SearchMessagesQuerySchema,
} from '../dto/messaging-query.schema';
import { CreateMessageWorkItemBody, CreateMessageWorkItemBodySchema, DraftMessageWorkItemBody, DraftMessageWorkItemBodySchema } from '../dto/message-work.dto';

/** Message-level actions, DMs, personal inboxes (threads, mentions, saved, drafts), search, directory and presence (12). */
@ApiTags('Messaging · Messages')
@ApiBearerAuth()
@Controller('messaging')
@UseGuards(JwtGuard, PermissionsGuard)
export class MessagesController {
    constructor(
        private readonly channels: ChannelsService,
        private readonly messages: MessagesService,
        private readonly presence: PresenceService,
        private readonly messageReminders: MessageRemindersService,
        private readonly work: MessageWorkService,
    ) { }

    // 12 §64 — tasks and tickets from a chat message (the create permission is checked per kind in the service).

    @Post('messages/:id/work-items/draft')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message to turn into a task or ticket (UUID).' })
    @ApiOperation({
        summary: 'Draft a task or ticket from a message',
        description: [
            'Uses the organization\'s text AI to propose a `title`, a Markdown `description`, a `priority` and a `ticket_type` from the message and the conversation around it (up to 12 messages before and 6 after, in the same thread or at the channel top level). Nothing is created: show the draft to the person, then call the create endpoint.',
            '',
            'Needs `tasks.tasks.create` for `kind: TASK` or `support.tickets.create` for `kind: TICKET` (`403` `permission_denied`). The response also carries the defaults the item would get: the conversation\'s `project` and `team`.',
            '',
            '**Without AI.** When no AI is configured or the call fails, `ai.available` is `false` with a `reason`, the title is the first line of the message and the description its full text. End-to-end encrypted messages are never sent to the AI: the fields come back empty with reason `encrypted`.',
            '',
            '`400` `message_not_usable` for deleted, system or unsent messages. Records the `message.work_item_drafted` audit event.',
        ].join('\n'),
    })
    draftWorkItem(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(DraftMessageWorkItemBodySchema)) body: DraftMessageWorkItemBody) {
        return this.work.draft(ctx, { ...body, id });
    }

    @Post('messages/:id/work-items')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message the task or ticket comes from (UUID).' })
    @ApiOperation({
        summary: 'Create a task or ticket from a message',
        description: [
            'Creates a task or a support ticket from a chat message, through the Tasks or Support module (numbering, workflow, SLA, audit and events apply as usual). Needs `tasks.tasks.create` or `support.tickets.create` for the chosen `kind` (`403` `permission_denied`).',
            '',
            '- **Task** (`task`): the fields of `POST /tasks` (title, description, team, status, type, priority, assignees, labels, project, due date, estimate…). Linked to the message.',
            '- **Ticket** (`ticket`): the fields of `POST /support/tickets` (subject, description, type, priority, category, inbox, assignee, customer, requester, project, team). Source `CHANNEL_MESSAGE`; the message is stored as its source.',
            '- A link back to the message is appended to the description. `project_id` and `team_id` default to the conversation\'s project and team when omitted; send `null` for none. `400` `work_fields_missing` without the object for `kind`.',
            '',
            'For end-to-end encrypted messages the server stores only what you send. Returns `kind`, `id`, `reference` and `title`, and records the `message.task_created` or `message.ticket_created` audit event. `400` `message_not_usable` for deleted, system or unsent messages.',
        ].join('\n'),
    })
    createWorkItem(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(CreateMessageWorkItemBodySchema)) body: CreateMessageWorkItemBody) {
        return this.work.create(ctx, { ...body, id });
    }

    @Get('messages/:id/work-items')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message (UUID).' })
    @ApiOperation({
        summary: 'List tasks and tickets created from a message',
        description: 'Returns the tasks and tickets already created from this message, so you can avoid duplicates. Each item has `kind`, `id`, `reference` and `title`. Tasks are listed only with `tasks.tasks.read` and within your task scope; tickets only with `support.tickets.read` and within your ticket scope.',
    })
    workItems(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.work.createdFrom(ctx, id);
    }

    @Post('dms')
    @RequirePermission('messaging.messages.post')
    @ApiOperation({
        summary: 'Open a direct message',
        description: [
            'Opens the conversation with the given members, creating it the first time. One other person gives a direct message (`DIRECT`); two to eight give a group conversation (`GROUP_DIRECT`). Your own membership ID is ignored if you include it.',
            '',
            'The call is idempotent: the same set of people always returns the same conversation, and if you had left that group conversation you are added back.',
            '',
            '`encrypted: true` creates the conversation end-to-end encrypted, or turns encryption on for the existing one. It needs `messaging.encryption.use` and the organization encryption policy (`403` `encryption_disabled` or `encryption_kind_not_allowed`).',
            '',
            '`404` `membership_not_found` when an ID is not an active member of the organization. A new conversation records the `channel.dm_opened` audit event and emits `messaging.channel.created`. Returns the conversation like the get-channel endpoint.',
        ].join('\n'),
    })
    openDm(@CurrentOrg() ctx: OrgContext, @Body() dto: OpenDmDto) {
        return this.channels.openDm(ctx, dto);
    }

    @Delete('dms/:id/members/:memberId')
    @RequireAnyPermission('messaging.messages.post', 'messaging.channels.manage')
    @ApiParam({ name: 'id', description: 'ID of the group conversation (UUID).' })
    @ApiParam({ name: 'memberId', description: 'Channel member ID (UUID): the `id` from the channel member list, not the membership ID.' })
    @ApiOperation({
        summary: 'Remove someone from a group conversation',
        description: [
            'Removes a person from a group conversation. Only the person who started it can do this, or a holder of `messaging.channels.manage` (`403` `group_dm_creator_required`).',
            '',
            'You cannot remove yourself (`400` `group_dm_remove_self`; leave the conversation instead), and one-to-one direct messages have fixed members (`400` `dm_fixed_members`). Posts a system message, records the `channel.member_removed` audit event and emits `messaging.member.removed`.',
        ].join('\n'),
    })
    removeGroupDmMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
        return this.channels.removeMember(ctx, id, memberId);
    }

    @Delete('dms/:id')
    @RequireAnyPermission('messaging.messages.post', 'messaging.channels.manage')
    @ApiParam({ name: 'id', description: 'ID of the group conversation (UUID).' })
    @ApiOperation({
        summary: 'Delete a group conversation',
        description: [
            'Deletes a group conversation for everyone: it disappears for all participants and cannot be restored through the API. The content is kept on the server for retention policies and legal holds. The same people can start a fresh conversation afterwards.',
            '',
            'Only the person who started the conversation, or a holder of `messaging.channels.manage`, can delete it (`403` `group_dm_creator_required`); other conversation kinds answer `400` `not_group_dm`. Records the `channel.deleted` audit event and emits `messaging.channel.deleted`.',
        ].join('\n'),
    })
    deleteGroupDm(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.channels.deleteConversation(ctx, id);
    }

    @Get('search')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({
        summary: 'Search messages',
        description: [
            'Finds messages in the open channels and the conversations you are a member of, like the search in the Messages app. Combine text and filters; every filter narrows the result.',
            '',
            '- **Text** (`q`): every word must appear in the message text or in one of its file names, case-insensitive and also inside longer words. `"exact phrase"` in double quotes; `-word` or `-"phrase"` excludes.',
            '- **In** (`channel_ids`), **From** (`from`, the authors\' membership IDs), **Mentions** (`mentions`, membership IDs; your own for "includes me"), `conversation_type` (`channels` or `dms`).',
            '- **Has** (`has`): `link`, `file`, `reaction`, `pin`, `record`. `threads_only=true` for thread replies and thread starters; `saved=true` for messages you saved.',
            '- **Date**: `after` (inclusive) and `before` (exclusive), ISO 8601.',
            '',
            'Send `q` with at least two characters or at least one filter (`400` `search_empty`). Sorted `newest` (default) or `oldest` first, paginated with `page` and `limit`. Each result includes its `channel`; `terms` lists the words and phrases to highlight.',
            '',
            'Deleted, system and scheduled messages are not searched. End-to-end encrypted messages are never indexed or searched on the server; search them in the client after decrypting.',
        ].join('\n'),
    })
    search(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SearchMessagesQuerySchema)) query: SearchMessagesQuery) {
        return this.messages.search(ctx, query);
    }

    @Get('threads')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({
        summary: 'List threads I follow',
        description: [
            'Returns the threads you follow that have at least one reply, most recent reply first. You follow a thread automatically when you reply in it, when someone replies to your message, or when you are mentioned in a reply; you can also follow one explicitly.',
            '',
            'Each item has the `root` message (with its channel), the `last_replies` (up to two), `unread` and `last_read_at`. Use `unread=true` to get only threads with replies you have not read.',
        ].join('\n'),
    })
    threads(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(InboxQuerySchema)) query: InboxQuery) {
        return this.messages.threadsInbox(ctx, query);
    }

    @Get('mentions')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({
        summary: 'List my mentions',
        description: 'Returns messages that mention you by name, newest first, each with the mention `id`, `read_at`, `created_at` and the message with its channel. Broadcast mentions (`@channel`, `@here`) are not listed here. Use `unread=true` to get only mentions you have not read. Deleted messages and channels you can no longer read are left out.',
    })
    mentions(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(InboxQuerySchema)) query: InboxQuery) {
        return this.messages.mentionsInbox(ctx, query);
    }

    @Post('mentions/read')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({
        summary: 'Mark all my mentions as read',
        description: 'Marks every unread mention of you as read, in all conversations. Returns the number of mentions changed in `updated`. Per-channel unread and mention counters are reset with the mark-channel-read endpoint.',
    })
    mentionsRead(@CurrentOrg() ctx: OrgContext) {
        return this.messages.markMentionsRead(ctx);
    }

    @Get('saved')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({
        summary: 'List my saved messages',
        description: 'Returns the messages you saved for later, most recently saved first, each with your `note`, `saved_at` and the message with its channel. Saved items are private to you. Deleted messages and channels you can no longer read are left out.',
    })
    saved(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(InboxQuerySchema)) query: InboxQuery) {
        return this.messages.savedList(ctx, query);
    }

    @Get('drafts')
    @RequirePermission('messaging.messages.post')
    @ApiOperation({
        summary: 'List my drafts',
        description: 'Returns your unsent drafts across all conversations you can still read, most recently edited first (up to 100), each with its channel and thread root. Ciphertext of encrypted drafts is not included here; fetch the single draft for its content.',
    })
    drafts(@CurrentOrg() ctx: OrgContext) {
        return this.messages.drafts(ctx);
    }

    @Get('directory')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({
        summary: 'List organization members for messaging',
        description: 'Returns active members of the organization for mention autocomplete and picking people to message, sorted by first name. `search` matches display name, first and last name, email and job title. Each entry has `membership_id`, `user_id`, `name`, `email`, `job_title`, `profile_photo_url`, `is_me` and the member\'s current `presence`.',
    })
    directory(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DirectoryQuerySchema)) query: DirectoryQuery) {
        return this.presence.directory(ctx, query);
    }

    @Get('presence')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({
        summary: 'List member presence',
        description: [
            'Returns the presence of the members in `membership_ids`, or of everyone currently online when you omit it. Members who have never connected have no presence record and are left out.',
            '',
            '`state` is `OFFLINE` while a member has no live connection; otherwise their manual state (`AWAY`, `DO_NOT_DISTURB`) or `ACTIVE`. Custom status text and emoji are cleared once they expire. Live changes arrive as `presence` events on the realtime stream.',
        ].join('\n'),
    })
    presenceList(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PresenceQuerySchema)) query: PresenceQuery) {
        return this.presence.list(ctx, query);
    }

    @Get('presence/me')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({
        summary: 'Get my presence',
        description: 'Returns your effective presence (`state`, custom status, `last_seen_at`) plus the raw `manual_state` and `status_expires_at` you set, so a client can show and edit them.',
    })
    presenceMe(@CurrentOrg() ctx: OrgContext) {
        return this.presence.me(ctx);
    }

    @Put('presence/me')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({
        summary: 'Set my presence and status',
        description: [
            'Sets your manual state (`ACTIVE`, `AWAY` or `DO_NOT_DISTURB`; `null` returns to automatic) and a custom status with text, emoji and an optional expiry. Fields you omit stay unchanged; `null` or an empty string clears one.',
            '',
            'While you have no live realtime connection others still see you as `OFFLINE`. The change is broadcast to the organization as a live `presence` event and recorded as the `messaging.presence_updated` audit event. Returns your effective presence.',
        ].join('\n'),
    })
    updatePresence(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdatePresenceDto) {
        return this.presence.update(ctx, dto);
    }

    @Get('messages/:id')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message (UUID).' })
    @ApiOperation({
        summary: 'Get a message',
        description: 'Returns one message by ID, for permalinks and deep links, in the same shape as the message list (including your `is_saved` flag). Messages in channels you cannot read answer `404` `message_not_found`, and scheduled messages are visible only to their author.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.findOne(ctx, id);
    }

    @Patch('messages/:id')
    @RequirePermission('messaging.messages.post')
    @ApiParam({ name: 'id', description: 'ID of your message (UUID).' })
    @ApiOperation({
        summary: 'Edit a message',
        description: [
            'Changes the text of one of your own messages and, optionally, replaces its files with new versions (`replace_attachments`, for example an edited snippet). Mentions are read again from the new text. The message gets `is_edited: true`, and the previous version is kept when the organization preserves edit history.',
            '',
            '- **Time limit:** when the organization sets an edit window, later edits answer `403` `edit_window_passed`. Scheduled messages can be edited freely until they are sent, without history or an edited mark.',
            '- **Files:** each replacement must be a new file you uploaded to this channel and not attached to any message yet (`404` `document_not_found`, `404` `attachment_not_found`, `400` `document_reused`).',
            '- **Encryption:** an encrypted message is edited with a new `encrypted` payload and an empty `body`; a plain message cannot become encrypted (`400` `encrypted_edit_mismatch`).',
            '',
            'Sending the same text with no file changes returns the message unchanged. Other errors: `403` `message_not_author`, `400` `message_deleted`, `403` `channel_archived`. Records the `message.edited` audit event and, for sent messages, emits `messaging.message.updated`.',
        ].join('\n'),
    })
    edit(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EditMessageDto) {
        return this.messages.edit(ctx, id, dto);
    }

    @Delete('messages/:id')
    @RequireAnyPermission('messaging.messages.post', 'messaging.messages.delete_any')
    @ApiParam({ name: 'id', description: 'ID of the message (UUID).' })
    @ApiOperation({
        summary: 'Delete a message',
        description: [
            'Deletes a message for everyone. You can delete your own messages when the organization allows it and, if a time limit is set, within that limit. With `messaging.messages.delete_any` you can delete anyone\'s message, unless the organization turned admin deletion off. Otherwise `403` `message_delete_denied`.',
            '',
            'The message is soft-deleted: the API no longer returns its text, reactions or files, it is unpinned, and the ciphertext of an encrypted message is erased. There is no restore. A scheduled message you cancel this way is removed entirely.',
            '',
            '`placeholder: true` in the response means clients should keep a "This message was deleted" row (the organization shows placeholders, or the message has thread replies). Deleting an already deleted message succeeds. Records the `message.deleted` audit event and emits `messaging.message.deleted`.',
        ].join('\n'),
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.remove(ctx, id);
    }

    @Patch('messages/:id/expiry')
    @RequirePermission('messaging.messages.self_destruct')
    @ApiParam({ name: 'id', description: 'ID of your message (UUID).' })
    @ApiOperation({
        summary: 'Change when my message disappears',
        description: [
            'Sets, changes or removes the self-destruct time of one of your messages, sent or scheduled. Give exactly one of `expire_after_seconds` (counted from now, or from sending for a scheduled message), `expires_at`, or `off: true` (`400` `expiry_conflict`). The time must be one minute to one year ahead (`400` `expiry_too_soon`, `expiry_too_far`).',
            '',
            'When the time comes, the text, edit history, reactions and files are wiped for everyone. Under an active legal hold the message only disappears from view and its content is kept for the hold.',
            '',
            'Errors: `403` `message_not_author`, `400` `message_deleted`, `403` `channel_archived`. Records the `message.expiry_changed` audit event.',
        ].join('\n'),
    })
    setExpiry(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetMessageExpiryDto) {
        return this.messages.setExpiry(ctx, id, dto);
    }

    @Get('scheduled')
    @RequirePermission('messaging.messages.read')
    @ApiQuery({ name: 'channel_id', required: false, description: 'Only scheduled messages in this channel or conversation (UUID).', schema: { type: 'string', format: 'uuid' } })
    @ApiOperation({
        summary: 'List my scheduled messages',
        description: [
            'Returns the messages you scheduled that have not gone out yet, soonest first (up to 200), each with its channel. Status is `SCHEDULED`, `SENDING`, or `FAILED` when delivery was refused; then `failure_reason` explains why.',
            '',
            'Failure reasons: `author_inactive`, `not_member`, `channel_archived`, `thread_deleted`, `key_rotated`, `encrypted_conversation`, `encryption_turned_off`. Reschedule a failed message to try again, or delete it.',
        ].join('\n'),
    })
    scheduled(@CurrentOrg() ctx: OrgContext, @Query('channel_id', new ParseUUIDPipe({ optional: true })) channelId?: string) {
        return this.messages.scheduledList(ctx, channelId);
    }

    @Patch('messages/:id/schedule')
    @RequirePermission('messaging.messages.schedule')
    @ApiParam({ name: 'id', description: 'ID of your scheduled or failed message (UUID).' })
    @ApiOperation({
        summary: 'Reschedule a message',
        description: [
            'Moves one of your scheduled (or failed) messages to a new time, up to a year ahead. A time now or in the past sends it immediately and returns the sent message; if delivery is refused you get `409` with code `schedule_<reason>`, for example `schedule_not_member` or `schedule_key_rotated`.',
            '',
            'Errors: `403` `message_not_author`, `400` `message_not_scheduled`, `400` `schedule_too_far`, `400` `expiry_too_soon` when a fixed self-destruct time would fall less than a minute after sending. Records the `message.rescheduled` audit event.',
        ].join('\n'),
    })
    reschedule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RescheduleMessageDto) {
        return this.messages.reschedule(ctx, id, dto);
    }

    @Post('messages/:id/forward')
    @RequirePermission('messaging.messages.forward')
    @ApiParam({ name: 'id', description: 'ID of the message to forward (UUID).' })
    @ApiOperation({
        summary: 'Forward a message',
        description: [
            'Copies a sent message, with its files and shared records, into 1 to 10 conversations. Each copy is posted by you and marked as forwarded (original author and send time; the source channel name only when it is a public channel). An optional `comment` is posted right after each copy. Mentions in the forwarded text are not notified again.',
            '',
            '**Not allowed:** end-to-end encrypted messages (`400` `encrypted_forward`), self-destructing messages (`400` `expiring_forward`), deleted messages, and system or unsent messages (`400` `forward_not_allowed`). Every target must be a conversation you can post in and must not be encrypted (`400` `encrypted_conversation`). All targets are checked before anything is sent.',
            '',
            'Returns the created messages (copies and comments) in `data`. Records the `message.forwarded` audit event and emits `messaging.message.forwarded`; each copy also emits `messaging.message.posted`.',
        ].join('\n'),
    })
    forward(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ForwardMessageDto) {
        return this.messages.forward(ctx, id, dto);
    }

    @Get('messages/:id/thread')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the thread root message (UUID).' })
    @ApiOperation({
        summary: 'Get a thread',
        description: 'Returns a thread: the `root` message, its `replies` oldest first (up to 500), and whether you are `following` it. Scheduled replies are left out and deleted replies follow the same placeholder rules as the message list. `400` `not_thread_root` when the ID is itself a reply.',
    })
    thread(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.thread(ctx, id);
    }

    @Post('messages/:id/thread/read')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the thread root message (UUID).' })
    @ApiOperation({
        summary: 'Mark a thread as read',
        description: 'Marks a thread as read up to now for you: the thread is no longer `unread` in your threads list (when you follow it) and your mentions in its replies are marked read.',
    })
    threadRead(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.markThreadRead(ctx, id);
    }

    @Put('messages/:id/follow')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the thread root message (UUID).' })
    @ApiOperation({
        summary: 'Follow a thread',
        description: 'Follows a thread so it appears in your threads list with unread state. Following a thread you muted unmutes it. Idempotent; returns `following: true`.',
    })
    follow(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.follow(ctx, id, true);
    }

    @Delete('messages/:id/follow')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the thread root message (UUID).' })
    @ApiOperation({
        summary: 'Unfollow a thread',
        description: 'Stops following a thread; it leaves your threads list. You follow it again automatically when you reply or are mentioned in it. Idempotent; returns `following: false`.',
    })
    unfollow(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.follow(ctx, id, false);
    }

    @Post('messages/:id/reactions')
    @RequirePermission('messaging.messages.post')
    @ApiParam({ name: 'id', description: 'ID of the message (UUID).' })
    @ApiOperation({
        summary: 'Toggle a reaction',
        description: [
            'Adds your reaction with `emoji` to a message, or removes it if you already reacted with that emoji. Returns `added` and the message\'s `reactions` grouped by emoji.',
            '',
            'When the organization restricts reactions, other emoji answer `400` `reaction_not_allowed`. You must be a member of a non-archived channel and the message must not be deleted. Emits `messaging.reaction.added` or `messaging.reaction.removed` and pushes `reaction.updated` to members.',
        ].join('\n'),
    })
    react(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReactionDto) {
        return this.messages.toggleReaction(ctx, id, dto.emoji);
    }

    @Put('messages/:id/pin')
    @RequirePermission('messaging.messages.pin')
    @ApiParam({ name: 'id', description: 'ID of the message (UUID).' })
    @ApiOperation({
        summary: 'Pin a message',
        description: 'Pins a message to its channel so it appears in the pinned list. Idempotent. You must be a member of a non-archived channel and the message must not be deleted. Records the `message.pinned` audit event, emits `messaging.message.pinned` and returns the message.',
    })
    pin(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.pin(ctx, id, true);
    }

    @Delete('messages/:id/pin')
    @RequirePermission('messaging.messages.pin')
    @ApiParam({ name: 'id', description: 'ID of the message (UUID).' })
    @ApiOperation({
        summary: 'Unpin a message',
        description: 'Removes a message from its channel\'s pinned list. Idempotent; same membership rules as pinning. Records the `message.unpinned` audit event, emits `messaging.message.unpinned` and returns the message.',
    })
    unpin(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.pin(ctx, id, false);
    }

    @Put('messages/:id/save')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message (UUID).' })
    @ApiOperation({
        summary: 'Save a message',
        description: 'Saves a message to your private saved list, with an optional `note`. Saving an already saved message updates the note when you send one. Returns `message_id` and `is_saved: true`.',
    })
    save(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveMessageDto) {
        return this.messages.save(ctx, id, dto, true);
    }

    @Get('message-reminders')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({
        summary: 'List my message reminders',
        description: [
            'Returns your reminders on messages, soonest first (up to 200). Reminders are private to you.',
            '',
            '`status=open` (default) lists pending, snoozed and triggered reminders; `completed` only completed ones; `all` everything except cancelled. Filter by `message_id` to see the reminder of one message.',
            '',
            'Each reminder includes a `message_excerpt` (first 160 characters of the text; empty for encrypted messages), `channel_id`, `channel_name` and an app `link` to the message.',
        ].join('\n'),
    })
    reminders(@CurrentOrg() ctx: OrgContext, @Query() query: ListMessageRemindersQuery) {
        return this.messageReminders.list(ctx, query);
    }

    @Post('messages/:id/reminders')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message to be reminded about (UUID).' })
    @ApiOperation({
        summary: 'Set a reminder on a message',
        description: [
            'Reminds you about a message at `remind_at`, or at a `preset` time in your time zone: `later_today` (in 3 hours), `tomorrow` (09:00) or `next_week` (Monday 09:00). There is one open reminder per message: setting it again moves the existing one.',
            '',
            'When the time comes you get a notification and the reminder becomes `TRIGGERED`; it stays open until you complete or cancel it.',
            '',
            'Errors: `400` `remind_at_past` (must be in the future), `400` `remind_at_required` (neither preset nor time), `404` `message_not_found`. Records the `messaging.reminder.created` or `messaging.reminder.updated` audit event and emits the event of the same name.',
        ].join('\n'),
    })
    remind(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateMessageReminderDto) {
        return this.messageReminders.create(ctx, id, dto);
    }

    @Patch('message-reminders/:id')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message reminder (UUID).' })
    @ApiOperation({
        summary: 'Update a message reminder',
        description: 'Moves a reminder to a new `remind_at` or `preset` time and/or changes its `note` (`null` clears it). Moving a triggered reminder snoozes it (`SNOOZED`); otherwise it becomes `PENDING` again. Only your own reminders (`404` `message_reminder_not_found`). Records the `messaging.reminder.updated` audit event.',
    })
    updateReminder(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMessageReminderDto) {
        return this.messageReminders.update(ctx, id, dto);
    }

    @Post('message-reminders/:id/complete')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message reminder (UUID).' })
    @ApiOperation({
        summary: 'Complete a message reminder',
        description: 'Marks one of your reminders as done (`COMPLETED`, with `completed_at`). It leaves the open list and appears under `status=completed`. Records the `messaging.reminder.completed` audit event.',
    })
    completeReminder(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messageReminders.complete(ctx, id);
    }

    @Delete('message-reminders/:id')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message reminder (UUID).' })
    @ApiOperation({
        summary: 'Cancel a message reminder',
        description: 'Cancels one of your reminders: no notification is sent and it no longer appears in any list. Records the `messaging.reminder.cancelled` audit event.',
    })
    deleteReminder(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messageReminders.remove(ctx, id);
    }

    @Delete('messages/:id/save')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the message (UUID).' })
    @ApiOperation({
        summary: 'Unsave a message',
        description: 'Removes a message from your saved list, together with its note. Idempotent; returns `message_id` and `is_saved: false`.',
    })
    unsave(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.save(ctx, id, {}, false);
    }
}
