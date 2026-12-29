import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { NotificationsService } from './notifications.service';
import { NotificationPreferencesService } from './notification-preferences.service';
import { ActivityService } from './activity.service';
import { AnnouncementsService } from './announcements.service';
import { NotificationQuerySchema, ReadAllNotificationsSchema, UpdateNotificationSchema } from './dto/notification.dto';
import { UpdateRecipientSettingsSchema } from './dto/notification-preference.dto';
import { ActivityQuerySchema, UndoActivitySchema } from './dto/activity-query.schema';
import { CreateAnnouncementSchema } from './dto/announcement.dto';
import { MyDigestQuerySchema } from './dto/notification-device.dto';
import { PushDevicesService } from './push/push-devices.service';
import { NotificationKeywordsService } from './keywords/notification-keywords.service';
import { CreateNotificationKeywordSchema, UpdateNotificationKeywordSchema } from './keywords/dto/notification-keyword.dto';

/**
 * MCP adapter for 14. Own-inbox tools act as the caller (own rows only) and are listed to holders of
 * notifications.preferences.manage_own — the key every member role carries for self-service notifications.
 */
@Injectable()
export class NotificationsMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly notifications: NotificationsService,
        private readonly prefs: NotificationPreferencesService,
        private readonly activity: ActivityService,
        private readonly announcements: AnnouncementsService,
        private readonly devices: PushDevicesService,
        private readonly keywords: NotificationKeywordsService,
    ) { }

    onModuleInit() {
        const OWN = 'notifications.preferences.manage_own';
        this.registry.registerMany([
            {
                name: 'notifications_notifications_list',
                description: 'List my notifications (state: unread | read | all | archived | snoozed | action; filter by module or category; search).',
                permission: OWN,
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'notification',
                input: NotificationQuerySchema,
                handler: (ctx, args) => this.notifications.findAll(ctx, args),
            },
            {
                name: 'notifications_notifications_counts',
                description: 'My unread, unseen and waiting-on-me notification counts.',
                permission: OWN,
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'notification',
                input: z.object({}),
                handler: (ctx) => this.notifications.counts(ctx),
            },
            {
                name: 'notifications_notifications_mark_read',
                description: 'Mark one of my notifications read/unread, archive it or snooze it.',
                permission: OWN,
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'notification',
                input: UpdateNotificationSchema,
                handler: (ctx, { id, ...dto }) => this.notifications.update(ctx, id, dto),
            },
            {
                name: 'notifications_notifications_read_all',
                description: 'Mark all my unread notifications read (optionally one module).',
                permission: OWN,
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'notification',
                input: ReadAllNotificationsSchema,
                handler: (ctx, args) => this.notifications.readAll(ctx, args),
            },
            {
                name: 'notifications_preferences_manage_own',
                description: 'Update my notification settings (level, channels, quiet hours, digest).',
                permission: OWN,
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'notification_recipient_settings',
                input: UpdateRecipientSettingsSchema,
                handler: (ctx, args) => this.prefs.updateSettings(ctx, args),
            },
            {
                name: 'notifications_keywords_list',
                description: 'My keyword subscriptions: words or phrases that notify me when used in a conversation I belong to (not in encrypted or 1:1 messages).',
                permission: OWN,
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'notification_keyword',
                input: z.object({}),
                handler: (ctx) => this.keywords.list(ctx),
            },
            {
                name: 'notifications_keywords_create',
                description: 'Follow a keyword (2–60 characters; whole word and case-insensitive by default; up to 50 per member).',
                permission: OWN,
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'notification_keyword',
                input: CreateNotificationKeywordSchema,
                handler: (ctx, args) => this.keywords.create(ctx, args),
            },
            {
                name: 'notifications_keywords_update',
                description: 'Edit a keyword, turn it on or off, or pause it until a time (disabled_until; null resumes).',
                permission: OWN,
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'notification_keyword',
                input: UpdateNotificationKeywordSchema,
                handler: (ctx, { id, ...dto }) => this.keywords.update(ctx, id, dto),
            },
            {
                name: 'notifications_keywords_delete',
                description: 'Delete one of my keywords.',
                permission: OWN,
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'notification_keyword',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.keywords.remove(ctx, args.id),
            },
            {
                name: 'notifications_digests_list',
                description: 'My notification digest history: period, frequency, item count, status (OPEN, SENT, EMPTY, FAILED) and sent time.',
                permission: OWN,
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'notification_digest',
                input: MyDigestQuerySchema,
                handler: (ctx, args) => this.devices.digests(ctx, args),
            },
            {
                name: 'notifications_activity_read',
                description: 'Read the activity feed (organization, project or customer scope; filter by module, actor, record, dates).',
                permission: 'notifications.activity.read',
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'activity_event',
                input: ActivityQuerySchema,
                handler: (ctx, args) => this.activity.findAll(ctx, args),
            },
            {
                name: 'notifications_activity_undo',
                description: 'Undo an activity feed row whose `undo` is set (archive → restore, deal stage move → previous stage). Runs the owning module\'s inverse action and needs its permission too.',
                permission: 'notifications.activity.read',
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'activity_event',
                input: UndoActivitySchema,
                handler: (ctx, args) => this.activity.undo(ctx, args.id),
            },
            {
                name: 'notifications_announcements_create',
                description: 'Create a draft (or scheduled) announcement for members; publish_now: true publishes it at once.',
                permission: 'notifications.announcements.manage',
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'announcement',
                sensitive: true,
                input: CreateAnnouncementSchema,
                handler: (ctx, args) => this.announcements.create(ctx, args),
            },
            {
                name: 'notifications_announcements_publish',
                description: 'Publish an announcement now (notifies its whole audience).',
                permission: 'notifications.announcements.manage',
                module: ModuleKey.NOTIFICATIONS,
                resource_type: 'announcement',
                sensitive: true,
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.announcements.publish(ctx, args.id),
            },
        ]);
    }
}
