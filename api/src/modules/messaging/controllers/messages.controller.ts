import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ChannelsService } from '../services/channels.service';
import { MessagesService } from '../services/messages.service';
import { MessageRemindersService } from '../services/message-reminders.service';
import { CreateMessageReminderDto, ListMessageRemindersQuery, UpdateMessageReminderDto } from '../dto/message-reminder.dto';
import { PresenceService } from '../services/presence.service';
import { CreateMessageWorkItemBody, CreateMessageWorkItemBodySchema, DraftMessageWorkItemBody, DraftMessageWorkItemBodySchema, MessageWorkService } from '../services/message-work.service';
import { OpenDmDto } from '../dto/channel.dto';
import { EditMessageDto, ForwardMessageDto, ReactionDto, RescheduleMessageDto, SaveMessageDto, SetMessageExpiryDto, UpdatePresenceDto } from '../dto/message.dto';
import {
    DirectoryQuery, DirectoryQuerySchema, InboxQuery, InboxQuerySchema, PresenceQuery, PresenceQuerySchema, SearchMessagesQuery, SearchMessagesQuerySchema,
} from '../dto/messaging-query.schema';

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
    @ApiOperation({ summary: 'Draft a task or ticket from a message with the text AI (tasks.tasks.create / support.tickets.create)' })
    draftWorkItem(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(DraftMessageWorkItemBodySchema)) body: DraftMessageWorkItemBody) {
        return this.work.draft(ctx, { ...body, id });
    }

    @Post('messages/:id/work-items')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Create a task or ticket from a message (tasks.tasks.create / support.tickets.create)' })
    createWorkItem(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(CreateMessageWorkItemBodySchema)) body: CreateMessageWorkItemBody) {
        return this.work.create(ctx, { ...body, id });
    }

    @Get('messages/:id/work-items')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Tasks and tickets created from a message' })
    workItems(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.work.createdFrom(ctx, id);
    }

    @Post('dms')
    @RequirePermission('messaging.messages.post')
    @ApiOperation({ summary: 'Open (or create once) a direct or group message with these members' })
    openDm(@CurrentOrg() ctx: OrgContext, @Body() dto: OpenDmDto) {
        return this.channels.openDm(ctx, dto);
    }

    @Delete('dms/:id/members/:memberId')
    @RequireAnyPermission('messaging.messages.post', 'messaging.channels.manage')
    @ApiOperation({ summary: 'Remove someone from a group conversation (the person who started it, or messaging.channels.manage)' })
    removeGroupDmMember(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
        return this.channels.removeMember(ctx, id, memberId);
    }

    @Delete('dms/:id')
    @RequireAnyPermission('messaging.messages.post', 'messaging.channels.manage')
    @ApiOperation({ summary: 'Delete a group conversation for everyone (the person who started it, or messaging.channels.manage)' })
    deleteGroupDm(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.channels.deleteConversation(ctx, id);
    }

    @Get('search')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Search messages in channels you can read' })
    search(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SearchMessagesQuerySchema)) query: SearchMessagesQuery) {
        return this.messages.search(ctx, query);
    }

    @Get('threads')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Threads I follow, newest reply first' })
    threads(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(InboxQuerySchema)) query: InboxQuery) {
        return this.messages.threadsInbox(ctx, query);
    }

    @Get('mentions')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Messages that mention me' })
    mentions(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(InboxQuerySchema)) query: InboxQuery) {
        return this.messages.mentionsInbox(ctx, query);
    }

    @Post('mentions/read')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Mark all my mentions read' })
    mentionsRead(@CurrentOrg() ctx: OrgContext) {
        return this.messages.markMentionsRead(ctx);
    }

    @Get('saved')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'My saved messages' })
    saved(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(InboxQuerySchema)) query: InboxQuery) {
        return this.messages.savedList(ctx, query);
    }

    @Get('drafts')
    @RequirePermission('messaging.messages.post')
    @ApiOperation({ summary: 'My unsent drafts' })
    drafts(@CurrentOrg() ctx: OrgContext) {
        return this.messages.drafts(ctx);
    }

    @Get('directory')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({ summary: 'Organization members for mentions and DMs, with presence' })
    directory(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DirectoryQuerySchema)) query: DirectoryQuery) {
        return this.presence.directory(ctx, query);
    }

    @Get('presence')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({ summary: 'Presence of members (default: everyone online)' })
    presenceList(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(PresenceQuerySchema)) query: PresenceQuery) {
        return this.presence.list(ctx, query);
    }

    @Get('presence/me')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({ summary: 'My presence and custom status' })
    presenceMe(@CurrentOrg() ctx: OrgContext) {
        return this.presence.me(ctx);
    }

    @Put('presence/me')
    @RequirePermission('messaging.channels.read')
    @ApiOperation({ summary: 'Set Away / Do not disturb and a custom status' })
    updatePresence(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdatePresenceDto) {
        return this.presence.update(ctx, dto);
    }

    @Get('messages/:id')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Get one message (permalink)' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.findOne(ctx, id);
    }

    @Patch('messages/:id')
    @RequirePermission('messaging.messages.post')
    @ApiOperation({ summary: 'Edit my message (keeps a MessageVersion)' })
    edit(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EditMessageDto) {
        return this.messages.edit(ctx, id, dto);
    }

    @Delete('messages/:id')
    @RequireAnyPermission('messaging.messages.post', 'messaging.messages.delete_any')
    @ApiOperation({ summary: 'Delete my message, or anyone\'s with messaging.messages.delete_any' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.remove(ctx, id);
    }

    @Patch('messages/:id/expiry')
    @RequirePermission('messaging.messages.self_destruct')
    @ApiOperation({ summary: 'Change when my message disappears (new timer, date and time, or off)' })
    setExpiry(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetMessageExpiryDto) {
        return this.messages.setExpiry(ctx, id, dto);
    }

    @Get('scheduled')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'My scheduled messages (and ones whose delivery failed), soonest first' })
    scheduled(@CurrentOrg() ctx: OrgContext, @Query('channel_id', new ParseUUIDPipe({ optional: true })) channelId?: string) {
        return this.messages.scheduledList(ctx, channelId);
    }

    @Patch('messages/:id/schedule')
    @RequirePermission('messaging.messages.schedule')
    @ApiOperation({ summary: 'Reschedule my scheduled message (a time in the past sends it now)' })
    reschedule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RescheduleMessageDto) {
        return this.messages.reschedule(ctx, id, dto);
    }

    @Post('messages/:id/forward')
    @RequirePermission('messaging.messages.forward')
    @ApiOperation({ summary: 'Forward a message to up to 10 conversations (not encrypted or self-destructing messages; not into encrypted conversations)' })
    forward(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ForwardMessageDto) {
        return this.messages.forward(ctx, id, dto);
    }

    @Get('messages/:id/thread')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Thread root and replies' })
    thread(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.thread(ctx, id);
    }

    @Post('messages/:id/thread/read')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Mark a thread read' })
    threadRead(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.markThreadRead(ctx, id);
    }

    @Put('messages/:id/follow')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Follow a thread' })
    follow(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.follow(ctx, id, true);
    }

    @Delete('messages/:id/follow')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Unfollow a thread' })
    unfollow(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.follow(ctx, id, false);
    }

    @Post('messages/:id/reactions')
    @RequirePermission('messaging.messages.post')
    @ApiOperation({ summary: 'Toggle my reaction' })
    react(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReactionDto) {
        return this.messages.toggleReaction(ctx, id, dto.emoji);
    }

    @Put('messages/:id/pin')
    @RequirePermission('messaging.messages.pin')
    @ApiOperation({ summary: 'Pin to channel' })
    pin(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.pin(ctx, id, true);
    }

    @Delete('messages/:id/pin')
    @RequirePermission('messaging.messages.pin')
    @ApiOperation({ summary: 'Unpin' })
    unpin(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.pin(ctx, id, false);
    }

    @Put('messages/:id/save')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Save for later' })
    save(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveMessageDto) {
        return this.messages.save(ctx, id, dto, true);
    }

    @Get('message-reminders')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'My message reminders' })
    reminders(@CurrentOrg() ctx: OrgContext, @Query() query: ListMessageRemindersQuery) {
        return this.messageReminders.list(ctx, query);
    }

    @Post('messages/:id/reminders')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Remind me about this message (preset or time); setting it again moves it' })
    remind(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateMessageReminderDto) {
        return this.messageReminders.create(ctx, id, dto);
    }

    @Patch('message-reminders/:id')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Move or edit a message reminder' })
    updateReminder(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMessageReminderDto) {
        return this.messageReminders.update(ctx, id, dto);
    }

    @Post('message-reminders/:id/complete')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Mark a message reminder done' })
    completeReminder(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messageReminders.complete(ctx, id);
    }

    @Delete('message-reminders/:id')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Cancel a message reminder' })
    deleteReminder(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messageReminders.remove(ctx, id);
    }

    @Delete('messages/:id/save')
    @RequirePermission('messaging.messages.read')
    @ApiOperation({ summary: 'Remove from saved' })
    unsave(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.messages.save(ctx, id, {}, false);
    }
}
