import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { NotificationsService } from '../notifications.service';
import { InboxActionsService } from '../inbox-actions.service';
import { CurrentOrg, RequireOrgMember } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { BulkNotificationDto, NotificationActionDto, NotificationQuery, NotificationQuerySchema, ReadAllNotificationsDto, UpdateNotificationDto } from '../dto/notification.dto';

export const NOTIFICATION_ID = { name: 'id', description: 'ID of one of your notifications (UUID).' };

/**
 * Own inbox (14 §7). Reading the own inbox needs no key (implicit for every recipient): @RequireOrgMember and the
 * service restricts every query to recipient_membership_id = caller.
 */
@ApiTags('Notifications · Inbox')
@ApiBearerAuth()
@Controller('notifications')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationsController {
    constructor(
        private readonly notifications: NotificationsService,
        private readonly actions: InboxActionsService,
    ) { }

    @Get()
    @RequireOrgMember()
    @ApiOperation({
        summary: 'List my notifications',
        description: [
            'Returns a page of your own notifications, most recent activity first. Every organization member has an inbox; no permission is needed, and you only ever see your own rows. Expired notifications are left out.',
            '',
            '`state` picks the tab: `all` (default: not archived, not snoozed), `unread`, `read`, `archived`, `snoozed` or `action` (waiting on you, e.g. announcements to acknowledge). Filter by `module` and `category`; `search` matches title, body and record label.',
            '',
            'Each notification has its title, body, category, priority, record (`entity_type`, `entity_id`, `entity_label`), `action_url`, read / seen / archived / snoozed times, inline `actions` and the `actor`. Service accounts get `403` `inbox_requires_membership`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(NotificationQuerySchema)) query: NotificationQuery) {
        return this.notifications.findAll(ctx, query);
    }

    @Get('unread-count')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Get my notification counts',
        description: 'Returns `{ unread, unseen, action }`: unread notifications (not archived or snoozed), unread ones you have not seen yet (the bell badge), and notifications waiting on an action from you.',
    })
    counts(@CurrentOrg() ctx: OrgContext) {
        return this.notifications.counts(ctx);
    }

    @Post('read-all')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Mark all my notifications read',
        description: 'Marks every unread notification in your inbox as read and seen, or only those of one `module`. Returns `{ updated }`, the number of notifications changed. Snoozed notifications are not touched.',
    })
    readAll(@CurrentOrg() ctx: OrgContext, @Body() dto: ReadAllNotificationsDto) {
        return this.notifications.readAll(ctx, dto);
    }

    @Post('seen')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Mark my notifications seen',
        description: 'Marks every notification in your inbox as seen, which clears the `unseen` badge count. Notifications stay unread. Returns `{ updated }`.',
    })
    seen(@CurrentOrg() ctx: OrgContext) {
        return this.notifications.markSeen(ctx);
    }

    @Post('bulk')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Update several notifications',
        description: 'Applies one `action` (`read`, `unread`, `archive` or `unarchive`) to up to 200 of your notifications by ID. IDs that are not yours are ignored. Returns `{ updated }`, the number of notifications changed.',
    })
    bulk(@CurrentOrg() ctx: OrgContext, @Body() dto: BulkNotificationDto) {
        return this.notifications.bulk(ctx, dto);
    }

    @Get(':id')
    @ApiParam(NOTIFICATION_ID)
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Get a notification',
        description: 'Returns one of your notifications with its event type (name, description and available actions). Someone else\'s notification answers `404` `notification_not_found`, never `403`, so nothing leaks about other inboxes.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.notifications.findOne(ctx, id);
    }

    @Patch(':id')
    @ApiParam(NOTIFICATION_ID)
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Update a notification',
        description: 'Marks one of your notifications read or unread (`read`), archives it or moves it back to the inbox (`archived`), or snoozes it until a moment (`snoozed_until`; `null` unsnoozes). Marking it read also marks it seen. Reading a mandatory notification records an audit event; when the organization publishes notification webhook events, the first read publishes `notification.read`. Returns the updated notification.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateNotificationDto) {
        return this.notifications.update(ctx, id, dto);
    }

    @Post(':id/open')
    @ApiParam(NOTIFICATION_ID)
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Open a notification',
        description: 'Marks one of your notifications read and seen and returns `{ id, action_url }`: the link to the record or screen the notification is about. Same side effects as marking it read.',
    })
    open(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.notifications.open(ctx, id);
    }

    @Post(':id/actions')
    @ApiParam(NOTIFICATION_ID)
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Take a notification action',
        description: [
            'Performs one of the inline `actions` the notification offers, by its `key`. For an announcement, `acknowledge` records your acknowledgement of the announcement. Other actions are recorded on the notification (`action_taken`), which then stops waiting on you and is marked read.',
            '',
            'Answers `400` `notification_action_unavailable` when the notification does not offer that action. Returns the updated notification.',
        ].join('\n'),
    })
    act(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: NotificationActionDto) {
        return this.actions.act(ctx, id, dto.action);
    }
}
