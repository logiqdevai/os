import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ChannelsService } from '../services/channels.service';
import { MessagesService } from '../services/messages.service';
import { AddChannelMembersDto, ChannelPreferencesDto, CreateChannelDto, UpdateChannelDto } from '../dto/channel.dto';
import { MarkReadDto, PostMessageDto, SaveDraftDto } from '../dto/message.dto';
import { BrowseChannelsQuery, BrowseChannelsQuerySchema, MessageListQuery, MessageListQuerySchema } from '../dto/messaging-query.schema';
import { boolish } from '@/shared/utils/pagination/pagination.utils';
import { z } from 'zod';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';

const MineQuerySchema = z.object({ archived: boolish.describe('`true` also returns archived channels you are still a member of. Default: active channels only.') });
const DraftQuerySchema = z.object({ thread_root_message_id: z.string().uuid().optional().describe('Root message of the thread the draft belongs to. Omit for the draft of the channel itself (top level).') });
const TypingSchema = z.object({ thread_root_id: z.string().uuid().nullish().describe('Root message of the thread you are typing in. Omit or `null` when typing at the channel top level.') });
type TypingInput = z.infer<typeof TypingSchema>;
/** `connection_id`: the realtime stream (`realtime.ready`) of the tab that previews the channel. */
const WatchSchema = z.object({ connection_id: z.string().uuid().describe('ID of your realtime connection, as received in the `realtime.ready` event of the stream. Must belong to you.') });
type WatchInput = z.infer<typeof WatchSchema>;

/**
 * Channels, membership and channel-scoped message endpoints (12). Membership, visibility (private → 404) and channel roles are
 * enforced in the services on top of the permission keys below.
 */
@ApiTags('Messaging · Channels')
@ApiBearerAuth()
@Controller('messaging/channels')
@UseGuards(JwtGuard, PermissionsGuard)
export class ChannelsController {
    constructor(
        private readonly channels: ChannelsService,
        private readonly messages: MessagesService,
    ) { }

    @Get()
    @RequirePermission('messaging.channels.read')
    @ApiOperation({
        summary: 'List my channels and conversations',
        description: [
            'Returns every channel, direct message and group conversation you are an active member of, most recent activity first. This is the data behind a messaging sidebar.',
            '',
            'Each entry includes your `my_role`, `is_favorite`, `muted_until`, `unread_count`, `mention_count` and `last_read_message_id`. Direct and group messages also carry `participants` (up to 9 other people) and a `label` built from their names.',
            '',
            '**Side effects.** The first call in an organization creates the organization-wide `#general` channel. Every call adds you to organization-wide (`auto_join`) channels you are not in yet; channels you left are not re-joined.',
            '',
            'The list is not paginated. Callers without a member identity (service accounts) get `403` `messaging_member_required`.',
        ].join('\n'),
    })
    mine(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(MineQuerySchema)) query: { archived?: boolean }) {
        return this.channels.mine(ctx, !!query.archived);
    }

    @Get('browse')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({
        summary: 'Browse open channels',
        description: [
            'Lists the discoverable public, announcement and project channels of the organization, including the ones you have not joined. `is_member` tells you whether you are in each one. Private channels and direct messages never appear here.',
            '',
            '- `search` matches the channel name, topic and description (case-insensitive).',
            '- `order_by` accepts `member_count` or `last_message_at` (with `order_direction`); any other value sorts by name, A to Z.',
            '- `archived=true` lists archived channels instead of active ones.',
            '',
            'The response is paginated.',
        ].join('\n'),
    })
    browse(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BrowseChannelsQuerySchema)) query: BrowseChannelsQuery) {
        return this.channels.browse(ctx, query);
    }

    @Get('sources')
    @RequirePermission('messaging.channels.create')
    @ApiOperation({
        summary: 'List teams and projects for a new channel',
        description: [
            'Returns the teams and projects a new channel can be linked to, each with the membership IDs of the people who belong to it (`member_ids`). Use it to fill `team_id` or `project_id` when you create a channel and to preview who will be added.',
            '',
            '- **Teams:** up to 100 active teams, sorted by name, with their active members.',
            '- **Projects:** up to 100 active projects within your `projects.projects.read` scope, most recently updated first, with the owner and active members. Empty when you do not hold `projects.projects.read`.',
            '',
            '`search` filters teams by name and projects by name or code.',
        ].join('\n'),
    })
    sources(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(z.object({ search: z.string().max(100).optional().describe('Filters teams by name and projects by name or code (case-insensitive).') }))) query: { search?: string }) {
        return this.channels.sources(ctx, query.search);
    }

    @Post()
    @RequirePermission('messaging.channels.create')
    @ApiOperation({
        summary: 'Create a channel',
        description: [
            'Creates a public or private channel. The name is turned into a lowercase, dash-separated `name` (the #slug); what you typed is kept as `display_name`. You become the channel `OWNER`.',
            '',
            'Members come from `membership_ids`, plus every active member of `team_id` and the owner and active members of `project_id`. Private channels are hidden from everyone who is not a member.',
            '',
            '- `auto_join: true` makes the channel organization-wide: every member joins automatically. Needs `messaging.channels.manage` (`403` `permission_denied`) and a public channel (`400` `auto_join_kind`).',
            '- `encrypted: true` creates an end-to-end encrypted channel. Only for private channels (`400` `encryption_kind_not_allowed`), needs `messaging.encryption.use` and the organization encryption policy (`403` `encryption_disabled`). A member\'s client then starts the first conversation key with the create-epoch endpoint before encrypted messages can be posted.',
            '',
            '**Errors.** `409` `channel_conflict` when a channel with the same slug exists; `400` `channel_name_invalid` when the name has no letters or digits; `404` `team_not_found`, `project_not_found` or `membership_not_found`.',
            '',
            'Records the `channel.created` audit event and emits `messaging.channel.created`. Returns the channel in the same shape as the get endpoint.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateChannelDto) {
        return this.channels.create(ctx, dto);
    }

    @Get(':id')
    @RequirePermission('messaging.channels.read')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Get a channel',
        description: [
            'Returns a channel, direct message or group conversation together with your own state in it: `is_member`, `my_role`, `is_favorite`, `muted_until`, `unread_count`, `mention_count`, `last_read_message_id`, `pin_count`, and the flags `can_manage` and `can_post`.',
            '',
            'The linked `team` and `project` are included (the project only when you can read it). Direct and group messages include `participants` and a `label` built from their names.',
            '',
            'Open channels can be read without joining. Private channels and conversations you are not a member of answer `404` `channel_not_found`, so their IDs do not leak.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.channels.findOne(ctx, id);
    }

    @Patch(':id')
    @RequirePermission('messaging.channels.read')
    @ApiParam({ name: 'id', description: 'ID of the channel (UUID).' })
    @ApiOperation({
        summary: 'Update a channel',
        description: [
            'Changes the name, description, purpose, topic or `auto_join` setting of a channel. Send only the fields you want to change.',
            '',
            '**Who can change what.** A request that changes only `topic` is allowed for any member. Everything else needs a channel owner or admin, or `messaging.channels.manage` (`403` `channel_admin_required`). Making a channel organization-wide (`auto_join: true`) also needs `messaging.channels.manage`.',
            '',
            'Renaming changes the slug and posts a system message in the channel; so does changing the topic. Records the `channel.updated` audit event and emits `messaging.channel.updated`.',
            '',
            '**Errors.** `400` `dm_not_editable` for direct messages; `403` `channel_not_member` or `channel_archived`; `409` `channel_conflict` when the new name is taken.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateChannelDto) {
        return this.channels.update(ctx, id, dto);
    }

    @Post(':id/archive')
    @RequireAnyPermission('messaging.channels.create', 'messaging.channels.manage')
    @ApiParam({ name: 'id', description: 'ID of the channel (UUID).' })
    @ApiOperation({
        summary: 'Archive a channel',
        description: [
            'Archives a channel. It stays readable but becomes read-only: posting, editing, reactions, pins and new members are refused with `403` `channel_archived`. Archived channels drop out of the channel list unless you ask for `archived=true`.',
            '',
            'Only channel owners and admins, or holders of `messaging.channels.manage`, can archive (`403` `channel_admin_required`). Direct messages cannot be archived (`400` `dm_not_archivable`). Archiving an archived channel returns it unchanged.',
            '',
            'Posts a system message, records the `channel.archived` audit event and emits `messaging.channel.archived`.',
        ].join('\n'),
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.channels.setArchived(ctx, id, true);
    }

    @Post(':id/unarchive')
    @RequireAnyPermission('messaging.channels.create', 'messaging.channels.manage')
    @ApiParam({ name: 'id', description: 'ID of the channel (UUID).' })
    @ApiOperation({
        summary: 'Unarchive a channel',
        description: [
            'Makes an archived channel active again, so members can post in it. Same rules as archiving: channel owners and admins, or `messaging.channels.manage`. Unarchiving an active channel returns it unchanged.',
            '',
            'Posts a system message, records the `channel.unarchived` audit event and emits `messaging.channel.unarchived`.',
        ].join('\n'),
    })
    unarchive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.channels.setArchived(ctx, id, false);
    }

    @Post(':id/join')
    @RequirePermission('messaging.channels.read')
    @ApiParam({ name: 'id', description: 'ID of the open channel to join (UUID).' })
    @ApiOperation({
        summary: 'Join a channel',
        description: [
            'Adds you to an open (public, announcement or project) channel. If you are already a member, the channel is returned unchanged.',
            '',
            'Private channels answer `403` `channel_invite_only`: a member has to add you. Archived channels answer `403` `channel_archived`. People a moderator banned from the channel (or from messaging) answer `403` `messaging_restricted` until the ban ends or is lifted.',
            '',
            'Posts a "joined the channel" system message, records the `channel.member_joined` audit event and emits `messaging.member.joined`. Returns the channel.',
        ].join('\n'),
    })
    join(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.channels.join(ctx, id);
    }

    @Post(':id/leave')
    @RequirePermission('messaging.channels.read')
    @ApiParam({ name: 'id', description: 'ID of the channel or group conversation (UUID).' })
    @ApiOperation({
        summary: 'Leave a channel',
        description: [
            'Removes you from a channel or group conversation and clears your favorite flag. You stop receiving its messages; to come back to a private channel someone has to add you again.',
            '',
            'One-to-one direct messages cannot be left (`400` `dm_not_leavable`), nor can channels that are required for you (`403` `channel_required`).',
            '',
            'Posts a "left the channel" system message, records the `channel.member_left` audit event and emits `messaging.member.left`.',
        ].join('\n'),
    })
    leave(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.channels.leave(ctx, id);
    }

    @Post(':id/typing')
    @RequirePermission('messaging.messages.post')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Send a typing indicator',
        description: [
            'Tells the other members, over the realtime stream, that you are typing in this channel or in one of its threads (`thread_root_id`). Nothing is stored and the event is not replayed to clients that connect later.',
            '',
            'Send it at most about once every 3 seconds while the person types. You must be a member of the channel (`403` `channel_not_member`).',
        ].join('\n'),
    })
    typing(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(TypingSchema)) dto: TypingInput) {
        return this.channels.typing(ctx, id, dto.thread_root_id ?? null);
    }

    @Post(':id/watch')
    @RequirePermission('messaging.channels.read')
    @ApiParam({ name: 'id', description: 'ID of the open channel to preview (UUID).' })
    @ApiOperation({
        summary: 'Watch an open channel live',
        description: [
            'Subscribes one of your realtime connections to the live events of an open channel you have not joined, so a preview stays up to date without joining. Only that connection (one tab) receives the events.',
            '',
            'Members already receive the channel\'s events on every connection, so for them the call does nothing and returns `ok: true`. `ok: false` means the connection was not found or is not yours.',
        ].join('\n'),
    })
    watch(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(WatchSchema)) dto: WatchInput) {
        return this.channels.watch(ctx, id, dto.connection_id, true);
    }

    @Post(':id/unwatch')
    @RequirePermission('messaging.channels.read')
    @ApiParam({ name: 'id', description: 'ID of the channel being previewed (UUID).' })
    @ApiOperation({
        summary: 'Stop watching a channel',
        description: 'Ends the live preview started with the watch endpoint on one realtime connection. For members it does nothing and returns `ok: true`; `ok: false` means the connection was not found or is not yours.',
    })
    unwatch(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(WatchSchema)) dto: WatchInput) {
        return this.channels.watch(ctx, id, dto.connection_id, false);
    }

    @Get(':id/members')
    @RequirePermission('messaging.channels.read')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'List channel members',
        description: [
            'Returns the active members of a channel (up to 1,000), owners and admins first, then by join date.',
            '',
            'Each entry has the channel member `id` (use it to remove the member), `role`, `source`, `joined_at`, either `membership_id` (internal member) or `external_user_id` (external participant, with `external: true` and an optional `external_label`), and the person\'s `name`, `email`, `profile_photo_url` and `job_title`.',
        ].join('\n'),
    })
    members(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.channels.members(ctx, id);
    }

    @Post(':id/members')
    @RequirePermission('messaging.channel_members.manage')
    @ApiParam({ name: 'id', description: 'ID of the channel or group conversation (UUID).' })
    @ApiOperation({
        summary: 'Add members to a channel',
        description: [
            'Adds internal members (`membership_ids`) and external participants (`external_user_ids`, customer portal users) to a channel or group conversation. People who are already in are skipped; former members are re-activated. You must be a member yourself, unless you hold `messaging.channels.manage` (`403` `channel_not_member`).',
            '',
            '**External participants** need `messaging.external_users.manage` (`403` `permission_denied`) and external access turned on for the channel (`400` `channel_external_disabled`). They cannot be added to end-to-end encrypted conversations (`403` `ENCRYPTION_GUESTS_NOT_SUPPORTED`).',
            '',
            '**Errors.** `400` `dm_fixed_members` for one-to-one direct messages (open a group message instead); `400` `members_required` when both lists are empty; `404` `membership_not_found` or `external_user_not_found`; `403` `channel_archived`; `403` `messaging_restricted` when someone was banned from the channel (only holders of `messaging.channel_members.manage` can add them back).',
            '',
            'Posts a system message naming the people added, records the `channel.members_added` audit event and emits `messaging.member.added`. Returns the updated member list.',
        ].join('\n'),
    })
    addMembers(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddChannelMembersDto) {
        return this.channels.addMembers(ctx, id, dto);
    }

    @Delete(':id/members/:memberId')
    @RequirePermission('messaging.channel_members.manage')
    @ApiParam({ name: 'id', description: 'ID of the channel (UUID).' })
    @ApiParam({ name: 'memberId', description: 'Channel member ID (UUID): the `id` from the channel member list, not the membership ID.' })
    @ApiOperation({
        summary: 'Remove a channel member',
        description: [
            'Removes a member or external participant from a channel. Channel owners and admins can do this, as can holders of `messaging.channels.manage` (`403` `channel_admin_required`). In group conversations only the person who started the conversation can remove people.',
            '',
            'The channel owner can only be removed with `messaging.channels.manage` (`403` `channel_owner`). One-to-one direct messages have fixed members (`400` `dm_fixed_members`). `404` `channel_member_not_found` when the ID is not an active member of this channel.',
            '',
            'Posts a system message, records the `channel.member_removed` audit event and emits `messaging.member.removed`. The removed person stops receiving the channel\'s live events.',
        ].join('\n'),
    })
    removeMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
        return this.channels.removeMember(ctx, id, memberId);
    }

    @Patch(':id/preferences')
    @RequirePermission('messaging.channels.read')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Update my channel preferences',
        description: 'Marks a channel as favorite and mutes or unmutes it for you only. Send `muted_until: null` to unmute; use a far-future date to mute indefinitely. You must be a member (`403` `channel_not_member`). Returns `channel_id`, `is_favorite` and `muted_until`.',
    })
    preferences(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ChannelPreferencesDto) {
        return this.channels.preferences(ctx, id, dto);
    }

    @Get(':id/messages')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'List messages in a channel',
        description: [
            'Returns the top-level messages of a channel (thread replies are fetched with the thread endpoint), always ordered oldest to newest. Without a cursor you get the newest `limit` messages.',
            '',
            '**Pagination.** Pass a message ID as `before` to load older messages or as `after` to load newer ones; `has_more` tells you whether more exist in that direction. A cursor that is not in this channel answers `404` `message_not_found`.',
            '',
            '**What is included.** Each message carries its author, reactions grouped by emoji, attachments, shared records, mentions, reply count and your `is_saved` flag. Scheduled messages are not listed. Deleted messages are left out, except thread roots that still have replies (or all of them when the organization shows deleted-message placeholders); those come back with an empty `body`.',
            '',
            '**Encryption.** For end-to-end encrypted messages `body` is empty and `encrypted` holds the ciphertext, IV, key epoch and sender key ID. The server cannot read them; decrypt them in the client.',
        ].join('\n'),
    })
    listMessages(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(MessageListQuerySchema)) query: MessageListQuery) {
        return this.messages.list(ctx, id, query);
    }

    @Post(':id/messages')
    @RequirePermission('messaging.messages.post')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation to post in (UUID).' })
    @ApiOperation({
        summary: 'Post a message',
        description: [
            'Posts a message, or a thread reply when `parent_message_id` is set. The body is Markdown. Mention people with `@[Name](membership_id)`; `@channel`, `@here` and `@everyone` notify every member, subject to the organization\'s broadcast policy (`403` `broadcast_mention_denied`).',
            '',
            '- **Idempotency:** send a `client_message_id`; a retry with the same value returns the first message instead of posting twice.',
            '- **Files:** upload each file to this channel first, then pass it in `attachments`. Only files uploaded to this channel or owned by you can be attached (`404` `document_not_found`).',
            '- **Records:** `record_shares` adds cards for records you can read; every reader opens them with their own permissions.',
            '- **Scheduling:** `scheduled_for` (one minute to one year ahead) stores the message as `SCHEDULED`, visible only to you until it is sent. Needs `messaging.messages.schedule`.',
            '- **Self-destruct:** `expire_after_seconds` or `expires_at` (not both, `400` `expiry_conflict`). Needs `messaging.messages.self_destruct`.',
            '',
            '**End-to-end encryption.** Encrypted conversations accept only encrypted messages (`400` `encrypted_conversation`), so API keys and integrations cannot post there. Send an empty `body`, the ciphertext in `encrypted` and a `client_message_id`. The server stores only ciphertext: it cannot read the text, file names or shared records. Name the people you mention in `mentioned_membership_ids` (and `mentions_channel`) so they are notified. Key errors: `409` `key_epoch_outdated`, `409` `KEY_ROTATION_REQUIRED`, `400` `encryption_key_mismatch`.',
            '',
            '**Posting rules.** `403` `channel_not_member`, `channel_read_only`, `channel_posting_restricted`, `channel_archived` or `messaging_restricted` (muted or banned by a moderator). Thread replies: `404` `thread_not_found`, `400` `thread_depth`, `400` `thread_deleted`.',
            '',
            'Posting deletes your draft for the same place, records the `message.posted` audit event, emits `messaging.message.posted` (notifications, automations, webhooks) and pushes `message.created` to members.',
        ].join('\n'),
    })
    post(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PostMessageDto) {
        return this.messages.post(ctx, id, dto);
    }

    @Get(':id/pins')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'List pinned messages',
        description: 'Returns the messages pinned in a channel, in pin order and then most recently pinned first, in the same shape as the message list. Deleted messages are left out.',
    })
    pins(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.pins(ctx, id);
    }

    @Post(':id/read')
    @RequirePermission('messaging.messages.read')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Mark a channel as read',
        description: [
            'Moves your read marker to `message_id`, or to the newest top-level message when you omit it. Your `unread_count` and `mention_count` for the channel go to 0 and your mentions in it are marked read. Your other sessions receive a live `read` event.',
            '',
            'For a channel you are not a member of nothing is stored and zero counts are returned.',
        ].join('\n'),
    })
    markRead(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MarkReadDto) {
        return this.messages.markRead(ctx, id, dto);
    }

    @Get(':id/draft')
    @RequirePermission('messaging.messages.post')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Get my draft',
        description: 'Returns your unsent draft for the channel, or for one of its threads when `thread_root_message_id` is given, or `null` when there is none. Drafts are private to you. An encrypted draft has an empty `body` and its content in `encrypted` (ciphertext, IV, epoch).',
    })
    getDraft(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(DraftQuerySchema)) query: { thread_root_message_id?: string }) {
        return this.messages.getDraft(ctx, id, query.thread_root_message_id);
    }

    @Put(':id/draft')
    @RequirePermission('messaging.messages.post')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Save my draft',
        description: [
            'Creates or replaces your draft for the channel, or for a thread (`thread_root_message_id`). There is one draft per place; posting a message there deletes it automatically. An empty `body` without `encrypted` deletes the draft and returns `null`.',
            '',
            'In end-to-end encrypted conversations drafts must be encrypted too: plain text answers `400` `encrypted_conversation`. You must be a member of the channel. `404` `thread_not_found` when the thread root is not in this channel.',
        ].join('\n'),
    })
    saveDraft(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveDraftDto) {
        return this.messages.saveDraft(ctx, id, dto);
    }

    @Delete(':id/draft')
    @RequirePermission('messaging.messages.post')
    @ApiParam({ name: 'id', description: 'ID of the channel or conversation (UUID).' })
    @ApiOperation({
        summary: 'Discard my draft',
        description: 'Deletes your draft for the channel, or for a thread when `thread_root_message_id` is given. Succeeds even when there is no draft.',
    })
    deleteDraft(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(DraftQuerySchema)) query: { thread_root_message_id?: string }) {
        return this.messages.deleteDraft(ctx, id, query.thread_root_message_id);
    }
}
