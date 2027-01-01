import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { NotificationsService } from './notifications.service';
import { NotificationPreferencesService } from './notification-preferences.service';
import { ActivityService } from './activity.service';
import { AnnouncementsService } from './announcements.service';
import { BulkNotificationSchema, NotificationActionSchema, NotificationQuerySchema, ReadAllNotificationsSchema, UpdateNotificationSchema } from './dto/notification.dto';
import { SetEventPreferenceSchema, SetSubscriptionSchema, UpdateRecipientSettingsSchema } from './dto/notification-preference.dto';
import { ActivityActorsQuerySchema, ActivityQuerySchema, MyActivityQuerySchema, UndoActivitySchema } from './dto/activity-query.schema';
import { AnnouncementQuerySchema, CreateAnnouncementSchema, UpdateAnnouncementSchema } from './dto/announcement.dto';
import { MyDigestQuerySchema } from './dto/notification-device.dto';
import { PushDevicesService } from './push/push-devices.service';
import { NotificationKeywordsService } from './keywords/notification-keywords.service';
import { InboxActionsService } from './inbox-actions.service';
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
        private readonly actions: InboxActionsService,
    ) { }

    onModuleInit() {
        const OWN = 'notifications.preferences.manage_own';
        const ANN = 'notifications.announcements.manage';
        const M = ModuleKey.NOTIFICATIONS;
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
            // --- Own inbox: one notification, bulk, actions -------------------------------------------
            { name: 'notifications_notifications_get', description: 'Get one of my notifications with its event type and available actions.', permission: OWN, module: M, resource_type: 'notification', input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.notifications.findOne(ctx, a.id) },
            { name: 'notifications_notifications_open', description: 'Open one of my notifications: marks it read and seen and returns action_url, the link to the record it is about.', permission: OWN, module: M, resource_type: 'notification', input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.notifications.open(ctx, a.id) },
            { name: 'notifications_notifications_bulk_update', description: 'Apply one action (read, unread, archive, unarchive) to up to 200 of my notifications by id. Returns { updated }.', permission: OWN, module: M, resource_type: 'notification', input: BulkNotificationSchema, handler: (ctx, a) => this.notifications.bulk(ctx, a) },
            { name: 'notifications_notifications_act', description: 'Take one of a notification\'s actions (action key from notifications_notifications_get, e.g. acknowledge or approve). Runs the owning module\'s action with my permissions.', permission: OWN, module: M, resource_type: 'notification', sensitive: true, input: NotificationActionSchema, handler: (ctx, a) => this.actions.act(ctx, a.id, a.action) },
            // --- Own preferences -------------------------------------------------------------------
            { name: 'notifications_preferences_get', description: 'My notification settings (level, channels, quiet hours, digest, language) and what the organization allows. Change them with notifications_preferences_manage_own.', permission: OWN, module: M, resource_type: 'notification_recipient_settings', input: z.object({}), handler: (ctx) => this.prefs.getSettings(ctx) },
            { name: 'notifications_event_preferences_list', description: 'Every active event type of my modules with the effective value per channel (IN_APP, EMAIL, PUSH, SMS): enabled, source (own | organization | platform) and locked. Mandatory events are locked on.', permission: OWN, module: M, resource_type: 'notification_preference', input: z.object({}), handler: (ctx) => this.prefs.listEventPreferences(ctx) },
            { name: 'notifications_event_preferences_set', description: 'Turn one channel (IN_APP, EMAIL, PUSH, SMS) on or off for one event type, for me only, optionally with delivery_mode IMMEDIATE | DIGEST | OFF. Mandatory channels cannot be turned off.', permission: OWN, module: M, resource_type: 'notification_preference', input: SetEventPreferenceSchema, handler: (ctx, { event_type_id, ...dto }) => this.prefs.setEventPreference(ctx, event_type_id, dto) },
            { name: 'notifications_event_preferences_reset', description: 'Remove my choices for every channel of an event type, so the organization or platform default applies again.', permission: OWN, module: M, resource_type: 'notification_preference', input: z.object({ event_type_id: z.string().uuid() }), handler: (ctx, a) => this.prefs.resetEventPreference(ctx, a.event_type_id) },
            { name: 'notifications_subscriptions_list', description: 'Records I follow or muted (state following | muted; omit for both), most recently changed first.', permission: OWN, module: M, resource_type: 'notification_subscription', input: z.object({ state: z.enum(['following', 'muted']).optional() }), handler: (ctx, a) => this.prefs.listSubscriptions(ctx, a.state) },
            { name: 'notifications_subscriptions_set', description: 'Follow or mute a record (entity_type, entity_id; state follow | mute; muted_until for a temporary mute).', permission: OWN, module: M, resource_type: 'notification_subscription', input: SetSubscriptionSchema, handler: (ctx, a) => this.prefs.setSubscription(ctx, a) },
            { name: 'notifications_subscriptions_remove', description: 'Delete one of my follow or mute entries (id from notifications_subscriptions_list).', permission: OWN, module: M, resource_type: 'notification_subscription', input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.prefs.removeSubscription(ctx, a.id) },
            // --- Activity ----------------------------------------------------------------------------
            { name: 'notifications_activity_mine_list', description: 'My own recent actions across the organization, newest first (filter by module; search the summary). Nobody else can read this list.', permission: OWN, module: M, resource_type: 'activity_event', input: MyActivityQuerySchema, handler: (ctx, a) => this.activity.mine(ctx, a) },
            { name: 'notifications_activity_actors_list', description: 'Up to 50 members to filter the activity feed by (actor_membership_id in notifications_activity_read), including suspended and offboarded ones.', permission: 'notifications.activity.read', module: M, resource_type: 'activity_event', input: ActivityActorsQuerySchema, handler: (ctx, a) => this.activity.actors(ctx, a.search) },
            // --- Announcements ------------------------------------------------------------------------
            { name: 'notifications_announcements_live_list', description: 'Live announcements addressed to me, newest first, with my acknowledged_at.', permission: OWN, module: M, resource_type: 'announcement', input: z.object({}), handler: (ctx) => this.announcements.live(ctx) },
            { name: 'notifications_announcements_acknowledge', description: 'Acknowledge a live announcement addressed to me (idempotent); my inbox copy is marked read.', permission: OWN, module: M, resource_type: 'announcement', input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.announcements.acknowledge(ctx, a.id) },
            { name: 'notifications_announcements_list', description: 'List the organization\'s announcements in every status (filter by status DRAFT | SCHEDULED | LIVE | EXPIRED | WITHDRAWN; search the title), with author and acknowledgement count.', permission: ANN, module: M, resource_type: 'announcement', sensitive: true, input: AnnouncementQuerySchema, handler: (ctx, a) => this.announcements.findAll(ctx, a) },
            { name: 'notifications_announcements_audience_list', description: 'Choices for an announcement audience: active members, teams (with member count) and branches.', permission: ANN, module: M, resource_type: 'announcement', sensitive: true, input: z.object({}), handler: (ctx) => this.announcements.audienceOptions(ctx) },
            { name: 'notifications_announcements_get', description: 'Get one announcement with its author, latest acknowledgements, total acknowledgements and audience_size.', permission: ANN, module: M, resource_type: 'announcement', sensitive: true, input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.announcements.findOne(ctx, a.id) },
            { name: 'notifications_announcements_update', description: 'Change a draft or scheduled announcement; publish_now: true publishes it after saving. Live, expired or withdrawn ones cannot be edited.', permission: ANN, module: M, resource_type: 'announcement', sensitive: true, input: UpdateAnnouncementSchema, handler: (ctx, { id, ...dto }) => this.announcements.update(ctx, id, dto) },
            { name: 'notifications_announcements_delete', description: 'Permanently delete a draft or scheduled announcement. Published ones are withdrawn with notifications_announcements_withdraw instead.', permission: ANN, module: M, resource_type: 'announcement', sensitive: true, input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.announcements.remove(ctx, a.id) },
            { name: 'notifications_announcements_withdraw', description: 'Withdraw a live or scheduled announcement: its notifications leave every inbox; acknowledgements already given are kept.', permission: ANN, module: M, resource_type: 'announcement', sensitive: true, input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.announcements.withdraw(ctx, a.id) },
        ]);
    }
}
