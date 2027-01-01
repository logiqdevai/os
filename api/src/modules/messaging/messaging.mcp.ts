import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { MessageRemindersService } from './services/message-reminders.service';
import { MessageWorkService } from './services/message-work.service';
import { CreateMessageReminderSchema, ListMessageRemindersSchema, UpdateMessageReminderSchema } from './dto/message-reminder.dto';
import { MessagingEncryptionService } from './services/encryption.service';
import { ChannelSourcesQuerySchema, DraftQuerySchema } from './dto/channels.dto';
import { UrlQuerySchema } from './dto/workspace-query.schema';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { ChannelsService } from './services/channels.service';
import { MessagesService } from './services/messages.service';
import { PresenceService } from './services/presence.service';
import { MessagingAttachmentsService } from './services/attachments.service';
import { ChannelCallsService } from './services/calls.service';
import { MessagingModerationService } from './services/moderation.service';
import { MessagingGovernanceService } from './services/governance.service';
import { MessagingAdminService } from './services/messaging-admin.service';
import { ChannelPreferencesSchema, CreateChannelSchema, OpenDmSchema, UpdateChannelSchema } from './dto/channel.dto';
import {
    EditMessageSchema, ForwardMessageSchema, MarkReadSchema, PostMessageSchema, RescheduleMessageSchema, SaveDraftSchema, SaveMessageSchema, SetMessageExpirySchema, UpdatePresenceSchema,
} from './dto/message.dto';
import { BrowseChannelsQuerySchema, DirectoryQuerySchema, InboxQuerySchema, MessageListQuerySchema, PresenceQuerySchema, SearchMessagesQuerySchema } from './dto/messaging-query.schema';
import { CallQuerySchema, StartCallSchema } from './dto/calls.dto';
import { ExportSchema, LegalHoldSchema, RetentionPolicySchema } from './dto/governance.dto';
import { CreateMessageWorkItemSchema, DraftMessageWorkItemSchema } from './dto/message-work.dto';
import { GuestQuerySchema, MessagingSettingsSchema, OverviewQuerySchema, UpdateGuestSchema, UpdateIntegrationSchema } from './dto/messaging-admin.dto';
import { CreateRestrictionSchema, DecideReportSchema, ReportMessageSchema, ReportQuerySchema } from './dto/moderation.dto';
import { idInput } from '@/core/mcp/mcp.schemas';

/** MCP tools for Messaging — same service methods (and visibility checks) as REST. */
@Injectable()
export class MessagingMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly channels: ChannelsService,
        private readonly messages: MessagesService,
        private readonly presence: PresenceService,
        private readonly calls: ChannelCallsService,
        private readonly moderation: MessagingModerationService,
        private readonly governance: MessagingGovernanceService,
        private readonly admin: MessagingAdminService,
        private readonly attachments: MessagingAttachmentsService,
        private readonly reminders: MessageRemindersService,
        private readonly work: MessageWorkService,
        private readonly encryption: MessagingEncryptionService,
    ) { }

    onModuleInit() {
        const m = ModuleKey.MESSAGING;
        this.registry.registerMany([
            {
                name: 'messaging_messages_draft_work_item', description: 'Draft a task or ticket (title, description, priority, ticket type, default project and team) from a chat message and the messages around it, with the organization\'s text AI. Needs tasks.tasks.create (TASK) or support.tickets.create (TICKET). Encrypted messages are never drafted.', permission: 'messaging.messages.read', module: m, resource_type: 'message',
                input: DraftMessageWorkItemSchema, handler: (ctx, a) => this.work.draft(ctx, a),
            },
            {
                name: 'messaging_messages_create_work_item', description: 'Create a task or ticket from a chat message (the task is linked to the message; the ticket records it as its source). Put the fields in `task` (as for tasks_tasks_create) or `ticket` (as for support_tickets_create); omit project_id / team_id there to use the conversation\'s. Needs tasks.tasks.create (TASK) or support.tickets.create (TICKET).', permission: 'messaging.messages.read', module: m, resource_type: 'message',
                input: CreateMessageWorkItemSchema, handler: (ctx, a) => this.work.create(ctx, a),
            },
            { name: 'messaging_messages_work_items', description: 'Tasks and tickets already created from a chat message.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: idInput, handler: (ctx, a) => this.work.createdFrom(ctx, a.id) },
            { name: 'messaging_reminders_list', description: 'My message reminders ("remind me about this message"): open, completed or all.', permission: 'messaging.messages.read', module: m, resource_type: 'message_reminder', input: ListMessageRemindersSchema, handler: (ctx, a) => this.reminders.list(ctx, a) },
            {
                name: 'messaging_reminders_create', description: 'Remind me about a message: preset later_today / tomorrow / next_week, or remind_at. Setting it again on the same message moves it.', permission: 'messaging.messages.read', module: m, resource_type: 'message_reminder',
                input: CreateMessageReminderSchema, handler: (ctx, { message_id, ...dto }) => this.reminders.create(ctx, message_id, dto),
            },
            { name: 'messaging_reminders_complete', description: 'Mark a message reminder done.', permission: 'messaging.messages.read', module: m, resource_type: 'message_reminder', input: idInput, handler: (ctx, a) => this.reminders.complete(ctx, a.id) },
            { name: 'messaging_reminders_delete', description: 'Cancel a message reminder.', permission: 'messaging.messages.read', module: m, resource_type: 'message_reminder', input: idInput, handler: (ctx, a) => this.reminders.remove(ctx, a.id) },
            { name: 'messaging_channels_list', description: 'List my channels and DMs with unread and mention counts.', permission: 'messaging.channels.read', module: m, resource_type: 'channel', input: z.object({}), handler: (ctx) => this.channels.mine(ctx) },
            { name: 'messaging_channels_browse', description: 'Browse public channels of the organization (search by name or topic).', permission: 'messaging.channels.read', module: m, resource_type: 'channel', input: BrowseChannelsQuerySchema, handler: (ctx, a) => this.channels.browse(ctx, a) },
            { name: 'messaging_channels_get', description: 'Get one channel.', permission: 'messaging.channels.read', module: m, resource_type: 'channel', input: idInput, handler: (ctx, a) => this.channels.findOne(ctx, a.id) },
            { name: 'messaging_channels_create', description: 'Create a public or private channel, optionally with members.', permission: 'messaging.channels.create', module: m, resource_type: 'channel', input: CreateChannelSchema, handler: (ctx, a) => this.channels.create(ctx, a) },
            { name: 'messaging_channels_join', description: 'Join a public channel.', permission: 'messaging.channels.read', module: m, resource_type: 'channel', input: idInput, handler: (ctx, a) => this.channels.join(ctx, a.id) },
            {
                name: 'messaging_channel_members_add', description: 'Add members (membership ids) to a channel.', permission: 'messaging.channel_members.manage', module: m, resource_type: 'channel',
                input: z.object({ id: z.string().uuid(), membership_ids: z.array(z.string().uuid()).min(1).max(200) }), handler: (ctx, a) => this.channels.addMembers(ctx, a.id, { membership_ids: a.membership_ids }),
            },
            { name: 'messaging_dms_open', description: 'Open (or create once) a direct or group message with these members.', permission: 'messaging.messages.post', module: m, resource_type: 'channel', input: OpenDmSchema, handler: (ctx, a) => this.channels.openDm(ctx, a) },
            {
                name: 'messaging_dms_remove_member', description: 'Remove someone (channel member row id from the members list) from a group conversation you started.', permission: 'messaging.messages.post', any_permissions: ['messaging.channels.manage'], module: m, resource_type: 'channel', sensitive: true,
                input: z.object({ id: z.string().uuid(), member_id: z.string().uuid() }), handler: (ctx, a) => this.channels.removeMember(ctx, a.id, a.member_id),
            },
            { name: 'messaging_dms_delete', description: 'Delete a group conversation you started, for everyone.', permission: 'messaging.messages.post', any_permissions: ['messaging.channels.manage'], module: m, resource_type: 'channel', sensitive: true, input: idInput, handler: (ctx, a) => this.channels.deleteConversation(ctx, a.id) },
            {
                name: 'messaging_messages_list', description: 'Read messages of a channel, oldest to newest (cursor: before/after message id).', permission: 'messaging.messages.read', module: m, resource_type: 'message',
                input: MessageListQuerySchema.extend({ channel_id: z.string().uuid() }), handler: (ctx, a) => this.messages.list(ctx, a.channel_id, a),
            },
            {
                name: 'messaging_channel_files_list', description: 'Files shared in a channel, newest first (the channel Files tab).', permission: 'messaging.messages.read', module: m, resource_type: 'message_attachment',
                input: z.object({ channel_id: z.string().uuid(), limit: z.number().int().min(1).max(200).optional() }), handler: (ctx, a) => this.attachments.channelFiles(ctx, a.channel_id, a.limit ?? 50),
            },
            { name: 'messaging_messages_thread', description: 'Read a thread (root message and replies).', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: idInput, handler: (ctx, a) => this.messages.thread(ctx, a.id) },
            {
                name: 'messaging_messages_post',
                description: 'Post a message in a channel or reply in a thread (parent_message_id). Mention people with @[Name](membership_id); @channel notifies everyone. Share Docs pages, checklists or forms as cards with record_shares. Optional: scheduled_for (send later), expire_after_seconds / expires_at (self-destruct). Not into end-to-end encrypted conversations.',
                permission: 'messaging.messages.post', module: m, resource_type: 'message', sensitive: false,
                input: PostMessageSchema, handler: (ctx, a) => this.messages.post(ctx, a.channel_id, a),
            },
            {
                name: 'messaging_messages_edit',
                description: 'Edit my message: new text and / or new content for its snippets (code / text files). Same rules as editing in the app (edit time limit, archived channels). Not end-to-end encrypted messages.',
                permission: 'messaging.messages.post', module: m, resource_type: 'message',
                input: EditMessageSchema, handler: (ctx, { id: mid, ...a }) => this.attachments.editWithSnippets(ctx, mid, a),
            },
            { name: 'messaging_messages_forward', description: 'Forward a message to up to 10 conversations, with an optional comment. Not encrypted or self-destructing messages, and not into encrypted conversations.', permission: 'messaging.messages.forward', module: m, resource_type: 'message', input: ForwardMessageSchema, handler: (ctx, { id: mid, ...a }) => this.messages.forward(ctx, mid, a) },
            { name: 'messaging_messages_scheduled', description: 'List my scheduled messages (and ones whose delivery failed), optionally in one channel.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: z.object({ channel_id: z.string().uuid().optional() }), handler: (ctx, a) => this.messages.scheduledList(ctx, a.channel_id) },
            { name: 'messaging_messages_reschedule', description: 'Move my scheduled message to another time (a past time sends it now). Cancel it with messaging_messages_delete.', permission: 'messaging.messages.schedule', module: m, resource_type: 'message', input: RescheduleMessageSchema, handler: (ctx, { id: mid, ...a }) => this.messages.reschedule(ctx, mid, a) },
            { name: 'messaging_messages_set_expiry', description: 'Change when my message disappears: a new timer from now, a date and time, or off. Works on sent and scheduled messages.', permission: 'messaging.messages.self_destruct', module: m, resource_type: 'message', input: SetMessageExpirySchema, handler: (ctx, { id: mid, ...a }) => this.messages.setExpiry(ctx, mid, a) },
            { name: 'messaging_messages_search', description: 'Search messages in conversations I can read: words, "exact phrases" and -exclusions in text and file names, filtered by channel, author, mentioned person, channels or DMs, has link/file/reaction/pin/record, threads only, saved, and date range. Paginated, newest or oldest first. Encrypted messages are not searchable.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: SearchMessagesQuerySchema, handler: (ctx, a) => this.messages.search(ctx, a) },
            { name: 'messaging_messages_react', description: 'Toggle an emoji reaction on a message.', permission: 'messaging.messages.post', module: m, resource_type: 'message', input: z.object({ id: z.string().uuid(), emoji: z.string().min(1).max(64) }), handler: (ctx, a) => this.messages.toggleReaction(ctx, a.id, a.emoji) },
            { name: 'messaging_messages_pin', description: 'Pin a message to its channel.', permission: 'messaging.messages.pin', module: m, resource_type: 'message', input: idInput, handler: (ctx, a) => this.messages.pin(ctx, a.id, true) },
            { name: 'messaging_messages_delete', description: 'Delete a message (own, or any with messaging.messages.delete_any).', permission: 'messaging.messages.post', any_permissions: ['messaging.messages.delete_any'], module: m, resource_type: 'message', sensitive: true, input: idInput, handler: (ctx, a) => this.messages.remove(ctx, a.id) },
            { name: 'messaging_mentions_list', description: 'Messages that mention me.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: InboxQuerySchema, handler: (ctx, a) => this.messages.mentionsInbox(ctx, a) },
            { name: 'messaging_threads_list', description: 'Threads I follow, newest reply first.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: InboxQuerySchema, handler: (ctx, a) => this.messages.threadsInbox(ctx, a) },
            { name: 'messaging_calls_list', description: 'Active (or recent) huddles and calls in channels I can read, with who is in them.', permission: 'messaging.channels.read', module: m, resource_type: 'channel_call', input: CallQuerySchema, handler: (ctx, a) => this.calls.list(ctx, a) },
            { name: 'messaging_calls_start', description: 'Start a huddle / call in a channel (or join the running one). In-app audio/camera is peer-to-peer WebRTC joined from the app (max 6 media peers); pass meeting_url for an external meeting.', permission: 'messaging.calls.start', module: m, resource_type: 'channel_call', input: StartCallSchema.extend({ channel_id: z.string().uuid() }), handler: (ctx, { channel_id, ...a }) => this.calls.start(ctx, channel_id, a) },
            { name: 'messaging_messages_report', description: 'Report a message to the moderators.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: ReportMessageSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id: mid, ...a }) => this.moderation.report(ctx, mid, a) },
            { name: 'messaging_moderation_reports', description: 'Moderation queue: reported messages (status OPEN | UNDER_REVIEW | ACTIONED | DISMISSED).', permission: 'messaging.moderation.manage', module: m, resource_type: 'message_report', input: ReportQuerySchema, handler: (ctx, a) => this.moderation.reports(ctx, a) },
            { name: 'messaging_moderation_review', description: 'Decide a report: dismiss, or hide / delete the message, mute / ban the author.', permission: 'messaging.moderation.manage', module: m, resource_type: 'message_report', sensitive: true, input: DecideReportSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id: rid, ...a }) => this.moderation.decide(ctx, rid, a) },
            { name: 'messaging_retention_manage', description: 'List retention policies and legal holds.', permission: 'messaging.retention.manage', module: m, resource_type: 'messaging_retention_policy', input: z.object({}), handler: async (ctx) => ({ policies: (await this.governance.policies(ctx)).data, holds: (await this.governance.holds(ctx)).data }) },
            { name: 'messaging_legal_holds_create', description: 'Put channels and / or people on legal hold (retention never deletes held messages).', permission: 'messaging.retention.manage', module: m, resource_type: 'messaging_legal_hold', sensitive: true, input: LegalHoldSchema, handler: (ctx, a) => this.governance.createHold(ctx, a) },
            { name: 'messaging_data_export', description: 'Request an export of messages (JSON / CSV / HTML) by channel, kind, person and dates.', permission: 'messaging.data.export', module: m, resource_type: 'messaging_export_job', sensitive: true, input: ExportSchema, handler: (ctx, a) => this.governance.requestExport(ctx, a) },
            { name: 'messaging_admin_overview_read', description: 'Messaging usage overview (messages, DMs, threads, files, calls, guests, moderation) for 7d / 30d / 90d.', permission: 'messaging.analytics.read', any_permissions: ['messaging.settings.manage'], module: m, resource_type: 'messaging_usage', input: OverviewQuerySchema, handler: (ctx, a) => this.admin.overview(ctx, a) },
            { name: 'messaging_settings_manage', description: 'Change organization messaging settings (calls, guests, edit / delete windows, file policy).', permission: 'messaging.settings.manage', module: m, resource_type: 'messaging_settings', sensitive: true, input: MessagingSettingsSchema, handler: (ctx, a) => this.admin.updateSettings(ctx, a) },
            { name: 'messaging_directory_search', description: 'Find members (for mentions and DMs) with presence.', permission: 'messaging.channels.read', module: m, resource_type: 'membership', input: DirectoryQuerySchema, handler: (ctx, a) => this.presence.directory(ctx, a) },

            // --- channels: details, membership, my preferences
            { name: 'messaging_channel_sources_list', description: 'Teams and projects a new channel can be linked to (team_id / project_id of messaging_channels_create), with the membership ids of their people. search filters by name or project code.', permission: 'messaging.channels.create', module: m, resource_type: 'channel', input: ChannelSourcesQuerySchema, handler: (ctx, a) => this.channels.sources(ctx, a.search) },
            { name: 'messaging_channels_update', description: 'Change a channel\'s name, description, purpose, topic or auto_join. Send only the fields to change. Any member may change the topic alone; the rest needs a channel owner / admin or messaging.channels.manage. Not for direct messages.', permission: 'messaging.channels.read', module: m, resource_type: 'channel', input: UpdateChannelSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...a }) => this.channels.update(ctx, id, a) },
            { name: 'messaging_channels_archive', description: 'Archive a channel: it stays readable but nobody can post, react or join. Channel owners / admins or messaging.channels.manage. Undo with messaging_channels_unarchive.', permission: 'messaging.channels.create', any_permissions: ['messaging.channels.manage'], module: m, resource_type: 'channel', input: idInput, handler: (ctx, a) => this.channels.setArchived(ctx, a.id, true) },
            { name: 'messaging_channels_unarchive', description: 'Make an archived channel active again. Same rules as messaging_channels_archive.', permission: 'messaging.channels.create', any_permissions: ['messaging.channels.manage'], module: m, resource_type: 'channel', input: idInput, handler: (ctx, a) => this.channels.setArchived(ctx, a.id, false) },
            { name: 'messaging_channels_leave', description: 'Leave a channel or group conversation. Not one-to-one direct messages or channels required for me. To come back to a private channel someone must add me.', permission: 'messaging.channels.read', module: m, resource_type: 'channel', input: idInput, handler: (ctx, a) => this.channels.leave(ctx, a.id) },
            { name: 'messaging_channel_members_list', description: 'Active members of a channel or conversation (up to 1,000), owners and admins first: channel member id (for messaging_channel_members_remove), role, membership_id or external_user_id, name, email, job title.', permission: 'messaging.channels.read', module: m, resource_type: 'channel', input: idInput, handler: (ctx, a) => this.channels.members(ctx, a.id) },
            {
                name: 'messaging_channel_members_remove', description: 'Remove a member or external participant from a channel (member_id = channel member id from messaging_channel_members_list, not the membership id). Channel owners / admins or messaging.channels.manage. For group conversations use messaging_dms_remove_member.', permission: 'messaging.channel_members.manage', module: m, resource_type: 'channel', sensitive: true,
                input: z.object({ id: z.string().uuid(), member_id: z.string().uuid() }), handler: (ctx, a) => this.channels.removeMember(ctx, a.id, a.member_id),
            },
            { name: 'messaging_channel_preferences_update', description: 'My own settings for a channel I am in: favorite, and mute until a time (null unmutes).', permission: 'messaging.channels.read', module: m, resource_type: 'channel', input: ChannelPreferencesSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...a }) => this.channels.preferences(ctx, id, a) },
            { name: 'messaging_channels_mark_read', description: 'Mark a channel as read for me, up to message_id or the newest message: resets my unread and mention counts there.', permission: 'messaging.messages.read', module: m, resource_type: 'channel', input: MarkReadSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...a }) => this.messages.markRead(ctx, id, a) },
            { name: 'messaging_pins_list', description: 'Pinned messages of a channel, in pin order.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: z.object({ channel_id: z.string().uuid() }), handler: (ctx, a) => this.messages.pins(ctx, a.channel_id) },

            // --- my drafts
            { name: 'messaging_drafts_list', description: 'My unsent drafts across conversations, most recently edited first (up to 100).', permission: 'messaging.messages.post', module: m, resource_type: 'message_draft', input: z.object({}), handler: (ctx) => this.messages.drafts(ctx) },
            { name: 'messaging_drafts_get', description: 'My draft in a channel, or in one of its threads (thread_root_message_id); null when there is none.', permission: 'messaging.messages.post', module: m, resource_type: 'message_draft', input: DraftQuerySchema.extend({ channel_id: z.string().uuid() }), handler: (ctx, a) => this.messages.getDraft(ctx, a.channel_id, a.thread_root_message_id) },
            { name: 'messaging_drafts_save', description: 'Create or replace my draft in a channel or thread (one per place; posting there deletes it). An empty body deletes it. Plain text only: not in end-to-end encrypted conversations.', permission: 'messaging.messages.post', module: m, resource_type: 'message_draft', input: SaveDraftSchema.extend({ channel_id: z.string().uuid() }), handler: (ctx, { channel_id, ...a }) => this.messages.saveDraft(ctx, channel_id, a) },
            { name: 'messaging_drafts_delete', description: 'Discard my draft in a channel or thread. Succeeds when there is none.', permission: 'messaging.messages.post', module: m, resource_type: 'message_draft', input: DraftQuerySchema.extend({ channel_id: z.string().uuid() }), handler: (ctx, a) => this.messages.deleteDraft(ctx, a.channel_id, a.thread_root_message_id) },

            // --- messages: get, unpin, save, follow, read state
            { name: 'messaging_messages_get', description: 'Get one message by id (permalinks), with author, reactions, files, shared records and my is_saved flag.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: idInput, handler: (ctx, a) => this.messages.findOne(ctx, a.id) },
            { name: 'messaging_messages_unpin', description: 'Remove a message from its channel\'s pinned list. Pin with messaging_messages_pin.', permission: 'messaging.messages.pin', module: m, resource_type: 'message', input: idInput, handler: (ctx, a) => this.messages.pin(ctx, a.id, false) },
            { name: 'messaging_saved_list', description: 'My saved messages, most recently saved first, with my note.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: InboxQuerySchema, handler: (ctx, a) => this.messages.savedList(ctx, a) },
            { name: 'messaging_messages_save', description: 'Save a message to my private saved list, with an optional note (saving again updates the note).', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: SaveMessageSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...a }) => this.messages.save(ctx, id, a, true) },
            { name: 'messaging_messages_unsave', description: 'Remove a message (and its note) from my saved list.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: idInput, handler: (ctx, a) => this.messages.save(ctx, a.id, {}, false) },
            { name: 'messaging_messages_follow', description: 'Follow a thread (id = thread root message) so it appears in messaging_threads_list.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: idInput, handler: (ctx, a) => this.messages.follow(ctx, a.id, true) },
            { name: 'messaging_messages_unfollow', description: 'Stop following a thread (id = thread root message).', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: idInput, handler: (ctx, a) => this.messages.follow(ctx, a.id, false) },
            { name: 'messaging_threads_mark_read', description: 'Mark a thread (id = thread root message) as read for me, including my mentions in its replies.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: idInput, handler: (ctx, a) => this.messages.markThreadRead(ctx, a.id) },
            { name: 'messaging_mentions_mark_read', description: 'Mark all my unread mentions as read, in every conversation. Returns how many changed.', permission: 'messaging.messages.read', module: m, resource_type: 'message', input: z.object({}), handler: (ctx) => this.messages.markMentionsRead(ctx) },
            { name: 'messaging_reminders_update', description: 'Move one of my message reminders (preset later_today / tomorrow / next_week, or remind_at) and / or change its note (null clears it).', permission: 'messaging.messages.read', module: m, resource_type: 'message_reminder', input: UpdateMessageReminderSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...a }) => this.reminders.update(ctx, id, a) },
            { name: 'messaging_attachments_url', description: 'Signed short-lived URL of a file attached to a message I can read (id = attachment id from the message). disposition: attachment (default, audited download) or inline.', permission: 'messaging.messages.read', module: m, resource_type: 'message_attachment', input: UrlQuerySchema.extend({ id: z.string().uuid() }), handler: (ctx, a) => this.attachments.url(ctx, a.id, a.disposition) },

            // --- presence and status
            { name: 'messaging_presence_list', description: 'Presence (state, custom status) of these members, or of everyone online when membership_ids is omitted.', permission: 'messaging.channels.read', module: m, resource_type: 'membership', input: PresenceQuerySchema, handler: (ctx, a) => this.presence.list(ctx, a) },
            { name: 'messaging_presence_get', description: 'My presence, with the manual state and custom status I set.', permission: 'messaging.channels.read', module: m, resource_type: 'membership', input: z.object({}), handler: (ctx) => this.presence.me(ctx) },
            { name: 'messaging_presence_update', description: 'Set my manual state (ACTIVE / AWAY / DO_NOT_DISTURB, null = automatic) and custom status text / emoji with an optional expiry. Omitted fields stay unchanged.', permission: 'messaging.channels.read', module: m, resource_type: 'membership', input: UpdatePresenceSchema, handler: (ctx, a) => this.presence.update(ctx, a) },

            // --- calls
            { name: 'messaging_calls_get', description: 'Get one call with its channel, starter, participants and whether it is live.', permission: 'messaging.channels.read', module: m, resource_type: 'channel_call', input: idInput, handler: (ctx, a) => this.calls.get(ctx, a.id) },
            { name: 'messaging_calls_join', description: 'Join a running call as a participant (audio / camera are joined from the app).', permission: 'messaging.calls.start', module: m, resource_type: 'channel_call', input: idInput, handler: (ctx, a) => this.calls.join(ctx, a.id) },
            { name: 'messaging_calls_leave', description: 'Leave a call. The call ends when the last participant leaves.', permission: 'messaging.channels.read', module: m, resource_type: 'channel_call', input: idInput, handler: (ctx, a) => this.calls.leave(ctx, a.id) },
            { name: 'messaging_calls_end', description: 'End a running call for everyone. Only its starter, a channel owner / admin or messaging.channels.manage.', permission: 'messaging.calls.start', module: m, resource_type: 'channel_call', input: idInput, handler: (ctx, a) => this.calls.end(ctx, a.id) },

            // --- moderation
            { name: 'messaging_moderation_report_get', description: 'One message report with the reported message, surrounding messages for context and the author\'s latest mutes and bans. Audited as report_viewed.', permission: 'messaging.moderation.manage', module: m, resource_type: 'message_report', input: idInput, handler: (ctx, a) => this.moderation.reportDetail(ctx, a.id) },
            { name: 'messaging_restrictions_list', description: 'Member mutes and bans (up to 200), newest first. active: true (default) only current ones; false includes lifted and expired.', permission: 'messaging.moderation.manage', module: m, resource_type: 'channel_member_restriction', input: z.object({ active: z.boolean().default(true) }), handler: (ctx, a) => this.moderation.restrictions(ctx, a.active) },
            { name: 'messaging_restrictions_create', description: 'Mute (cannot post) or ban (also removed) a member in one channel, or in all of messaging when channel_id is omitted, until expires_at or indefinitely. BANNED needs messaging.channel_members.manage. Lift with messaging_restrictions_lift.', permission: 'messaging.moderation.manage', module: m, resource_type: 'channel_member_restriction', sensitive: true, input: CreateRestrictionSchema, handler: (ctx, a) => this.moderation.restrict(ctx, a) },
            { name: 'messaging_restrictions_lift', description: 'End a mute or ban now. People removed by a ban are not added back.', permission: 'messaging.moderation.manage', module: m, resource_type: 'channel_member_restriction', sensitive: true, input: idInput, handler: (ctx, a) => this.moderation.lift(ctx, a.id) },

            // --- retention, legal holds, exports (list policies and holds with messaging_retention_manage)
            { name: 'messaging_retention_policies_create', description: 'Create a retention policy: scope ORGANIZATION / BRANCH / TEAM / CHANNEL_KIND / CHANNEL, action UNLIMITED / DELETE / ARCHIVE after retention_days. The most specific policy wins; legal holds are never touched. Check it with messaging_retention_policies_preview.', permission: 'messaging.retention.manage', module: m, resource_type: 'messaging_retention_policy', sensitive: true, input: RetentionPolicySchema, handler: (ctx, a) => this.governance.createPolicy(ctx, a) },
            { name: 'messaging_retention_policies_update', description: 'Replace a retention policy with these fields (same as messaging_retention_policies_create); channel_ids replaces the assigned channels.', permission: 'messaging.retention.manage', module: m, resource_type: 'messaging_retention_policy', sensitive: true, input: RetentionPolicySchema.safeExtend({ id: z.string().uuid() }), handler: (ctx, { id, ...a }) => this.governance.updatePolicy(ctx, id, a) },
            { name: 'messaging_retention_policies_delete', description: 'Delete a retention policy; its channels fall back to the next matching policy. Erased messages are not restored.', permission: 'messaging.retention.manage', module: m, resource_type: 'messaging_retention_policy', sensitive: true, input: idInput, handler: (ctx, a) => this.governance.deletePolicy(ctx, a.id) },
            { name: 'messaging_retention_policies_preview', description: 'Dry run of a retention policy: how many messages and attachments it would delete, channels it would archive and messages skipped by legal holds. Changes nothing.', permission: 'messaging.retention.manage', module: m, resource_type: 'messaging_retention_policy', input: idInput, handler: (ctx, a) => this.governance.runPolicy(ctx, a.id, true) },
            { name: 'messaging_retention_policies_run', description: 'Apply a retention policy now instead of tonight. Deletions are permanent (held messages are skipped; at most 5,000 messages per channel per run). Preview first with messaging_retention_policies_preview.', permission: 'messaging.retention.manage', module: m, resource_type: 'messaging_retention_policy', sensitive: true, input: idInput, handler: (ctx, a) => this.governance.runPolicy(ctx, a.id, false) },
            { name: 'messaging_legal_holds_release', description: 'Release a legal hold: retention policies apply to its messages again.', permission: 'messaging.retention.manage', module: m, resource_type: 'messaging_legal_hold', sensitive: true, input: idInput, handler: (ctx, a) => this.governance.releaseHold(ctx, a.id) },
            { name: 'messaging_exports_list', description: 'The 50 most recent message export jobs with filters, counts and status (PENDING, RUNNING, COMPLETED, FAILED, EXPIRED). Request one with messaging_data_export.', permission: 'messaging.data.export', module: m, resource_type: 'messaging_export_job', input: z.object({}), handler: (ctx) => this.governance.exports(ctx) },
            { name: 'messaging_exports_download_url', description: 'Signed short-lived download URL of a completed message export (kept 7 days). Every download is audited.', permission: 'messaging.data.export', module: m, resource_type: 'messaging_export_job', sensitive: true, input: idInput, handler: (ctx, a) => this.governance.exportDownload(ctx, a.id) },

            // --- guests and external participants
            { name: 'messaging_guests_list', description: 'Guests and external participants in channels, per person with their channel memberships (channel member id, channel, access expiry), plus pending channel invitations. Filter by search or expiring_days.', permission: 'messaging.external_users.manage', module: m, resource_type: 'channel_member', input: GuestQuerySchema, handler: (ctx, a) => this.admin.guests(ctx, a) },
            { name: 'messaging_guests_update', description: 'Change when a guest\'s access to one channel ends (access_expires_at, null = never) and the label shown next to their name (member_id = channel member id from messaging_guests_list).', permission: 'messaging.external_users.manage', module: m, resource_type: 'channel_member', sensitive: true, input: UpdateGuestSchema.extend({ member_id: z.string().uuid() }), handler: (ctx, { member_id, ...a }) => this.admin.updateGuest(ctx, member_id, a) },
            { name: 'messaging_guests_remove', description: 'Remove a guest or external participant from one channel (member_id = channel member id from messaging_guests_list).', permission: 'messaging.external_users.manage', module: m, resource_type: 'channel_member', sensitive: true, input: z.object({ member_id: z.string().uuid() }), handler: (ctx, a) => this.admin.removeGuest(ctx, a.member_id) },
            { name: 'messaging_invitations_revoke', description: 'Revoke a pending channel invitation (from messaging_guests_list) so it can no longer be accepted.', permission: 'messaging.external_users.manage', module: m, resource_type: 'channel_invitation', sensitive: true, input: idInput, handler: (ctx, a) => this.admin.revokeInvitation(ctx, a.id) },

            // --- settings, integrations, encryption administration
            { name: 'messaging_settings_get', description: 'Organization messaging settings: edit / delete rules, reactions, read receipts, presence, guest and external access, mention policies, calls, file policy and the encryption policy. Change them with messaging_settings_manage.', permission: 'messaging.settings.manage', any_permissions: ['messaging.audit.read'], module: m, resource_type: 'messaging_settings', input: z.object({}), handler: (ctx) => this.admin.getSettings(ctx) },
            { name: 'messaging_integrations_list', description: 'Connected messaging integrations (inbound webhooks and bots) with default channel, message count, status and last error. Tokens and secrets are never returned.', permission: 'messaging.integrations.manage', module: m, resource_type: 'messaging_integration', input: z.object({}), handler: (ctx) => this.admin.integrations(ctx) },
            { name: 'messaging_integrations_update', description: 'Change an integration\'s name, description, bot name, channels, rate limit or signature requirement, or disable / re-enable it with status. The token is not affected.', permission: 'messaging.integrations.manage', module: m, resource_type: 'messaging_integration', input: UpdateIntegrationSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...a }) => this.admin.updateIntegration(ctx, id, a) },
            { name: 'messaging_integrations_test', description: 'Post a test message from an active integration into its default channel.', permission: 'messaging.integrations.manage', module: m, resource_type: 'messaging_integration', input: idInput, handler: (ctx, a) => this.admin.testIntegration(ctx, a.id) },
            { name: 'messaging_integrations_disconnect', description: 'Disconnect an integration for good: its token and secret are erased and inbound posts are refused. Messages it posted stay.', permission: 'messaging.integrations.manage', module: m, resource_type: 'messaging_integration', sensitive: true, input: idInput, handler: (ctx, a) => this.admin.disconnectIntegration(ctx, a.id) },
            { name: 'messaging_encryption_setup_list', description: 'For administrators: every active member with their active end-to-end encryption key (id, fingerprint) or null, revoked key sets, the organization policy and a summary. No key material.', permission: 'messaging.encryption.manage', module: m, resource_type: 'messaging_user_key', input: z.object({}), handler: (ctx) => this.encryption.status(ctx) },
            { name: 'messaging_encryption_keys_revoke', description: 'Revoke a person\'s active end-to-end encryption key set (user_id), e.g. after a lost device. They must set up new keys; conversation keys rotate so the old key reads nothing new.', permission: 'messaging.encryption.manage', module: m, resource_type: 'messaging_user_key', sensitive: true, input: z.object({ user_id: z.string().uuid() }), handler: (ctx, a) => this.encryption.revoke(ctx, a.user_id) },
        ]);
    }
}
