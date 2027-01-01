import { Module } from '@nestjs/common';
import { AnnouncementsController } from './controllers/announcements.controller';
import { NotificationsService } from './notifications.service';
import { NotificationPreferencesService } from './notification-preferences.service';
import { ActivityService } from './activity.service';
import { AnnouncementsService } from './announcements.service';
import { InboxActionsService } from './inbox-actions.service';
import { NotificationsFanout } from './notifications.fanout';
import { NotificationsMcp } from './notifications.mcp';
import { CommunicationsModule } from '@/modules/communications/communications.module';
import { NotificationRulesService } from './delivery/notification-rules.service';
import { NotificationDeliveryService } from './delivery/notification-delivery.service';
import { NotificationAdminService } from './admin/notification-admin.service';
import { NotificationLogService } from './admin/notification-log.service';
import { NotificationAdminMcp } from './admin/notification-admin.mcp';
import {
    NotificationSettingsController,
} from './admin/controllers/notification-settings.controller';
import { NotificationWebhookEvents } from './delivery/notification-webhook-events.service';
import { WebPushKeysService } from './push/web-push-keys.service';
import { WebPushSender } from './push/web-push.sender';
import { PushDevicesService } from './push/push-devices.service';
import { MyNotificationDigestsController } from './push/my-notification-digests.controller';
import { NotificationRetentionService } from './retention/notification-retention.service';
import { NotificationsRealtime } from './realtime/notifications-realtime.service';
import { NotificationsStarterData } from './notifications.starter-data';
import { NotificationKeywordsService } from './keywords/notification-keywords.service';
import { NotificationKeywordMatcher } from './keywords/notification-keyword-matcher';
import { NotificationAnalyticsService } from './admin/notification-analytics.service';
import { NotificationPreferencesController } from './controllers/notification-preferences.controller';
import { NotificationsController } from './controllers/notifications.controller';
import { ActivityController } from './controllers/activity.controller';
import { NotificationEventTypesController } from './admin/controllers/notification-event-types.controller';
import { NotificationTemplatesController } from './admin/controllers/notification-templates.controller';
import { NotificationDefaultsController } from './admin/controllers/notification-defaults.controller';
import { NotificationDeliveryRulesController } from './admin/controllers/notification-delivery-rules.controller';
import { NotificationLogController } from './admin/controllers/notification-log.controller';
import { NotificationDevicesController } from './push/notification-devices.controller';

/**
 * 14 Notifications & Activity Center. Other modules import this module and call `NotificationsService.notify()`,
 * or simply publish events with the payload contract (see notifications.fanout.ts / PROGRESS.md).
 */
@Module({
    // Email and SMS go through 11 (CommDispatchService) with the organization's own Resend / Twilio connection; push uses platform VAPID keys.
    imports: [CommunicationsModule],
    // Order matters: /notifications/preferences/*, /devices, /digests must register before /notifications/:id.
    controllers: [
        NotificationPreferencesController, NotificationDevicesController, MyNotificationDigestsController, NotificationsController, ActivityController, AnnouncementsController,
        NotificationEventTypesController, NotificationTemplatesController, NotificationDefaultsController, NotificationDeliveryRulesController, NotificationLogController, NotificationSettingsController,
    ],
    providers: [
        NotificationsRealtime, NotificationsService, NotificationPreferencesService, ActivityService, AnnouncementsService, InboxActionsService, NotificationsFanout, NotificationsMcp,
        NotificationRulesService, NotificationDeliveryService, NotificationAdminService, NotificationLogService, NotificationAdminMcp, NotificationsStarterData,
        NotificationWebhookEvents, WebPushKeysService, WebPushSender, PushDevicesService, NotificationRetentionService,
        NotificationKeywordsService, NotificationKeywordMatcher, NotificationAnalyticsService,
    ],
    exports: [NotificationsService, ActivityService],
})
export class NotificationsModule { }
