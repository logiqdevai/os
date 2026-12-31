import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireOrgMember, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { NotificationsService } from './notifications.service';
import { NotificationPreferencesService } from './notification-preferences.service';
import { ActivityService } from './activity.service';
import { AnnouncementsService } from './announcements.service';
import { InboxActionsService } from './inbox-actions.service';
import { BulkNotificationDto, NotificationActionDto, NotificationQuery, NotificationQuerySchema, ReadAllNotificationsDto, UpdateNotificationDto } from './dto/notification.dto';
import { SetEventPreferenceDto, SetSubscriptionDto, UpdateRecipientSettingsDto } from './dto/notification-preference.dto';
import { NotificationKeywordsService } from './keywords/notification-keywords.service';
import { CreateNotificationKeywordDto, UpdateNotificationKeywordDto } from './keywords/dto/notification-keyword.dto';
import { ActivityActorsQuery, ActivityActorsQuerySchema, ActivityQuery, ActivityQuerySchema, MyActivityQuery, MyActivityQuerySchema } from './dto/activity-query.schema';
import { AnnouncementQuery, AnnouncementQuerySchema, CreateAnnouncementDto, UpdateAnnouncementDto } from './dto/announcement.dto';

const PREFS = 'notifications.preferences.manage_own';
const EVENT_TYPE_ID = { name: 'eventTypeId', description: 'ID of the notification event type (UUID), as listed by the event preferences endpoint.' };
const NOTIFICATION_ID = { name: 'id', description: 'ID of one of your notifications (UUID).' };
const ANNOUNCEMENT_ID = { name: 'id', description: 'ID of the announcement (UUID).' };

/** Own preferences (14 §6). Registered before the inbox controller so `/notifications/preferences` never hits `/:id`. */
@ApiTags('Notifications · Preferences')
@ApiBearerAuth()
@Controller('notifications/preferences')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationPreferencesController {
    constructor(
        private readonly prefs: NotificationPreferencesService,
        private readonly keywords: NotificationKeywordsService,
    ) { }

    @Get('settings')
    @RequirePermission(PREFS)
    @ApiOperation({
        summary: 'Get my notification settings',
        description: [
            'Returns your global notification settings in this organization: `level`, the on/off switch per channel (`in_app_enabled`, `email_enabled`, `sms_enabled`, `push_enabled`, `desktop_enabled`), sound and previews, quiet hours (`dnd_*`, `timezone`), digest frequency and timing, and language. Until you save anything, the organization defaults are returned with `id: null`.',
            '',
            'Also includes `organization` (channels the organization enabled, whether SMS is available) and `contact`: where notifications reach you (email, masked phone number, number of active browser push devices). Service accounts get `403` `preferences_require_membership`.',
        ].join('\n'),
    })
    getSettings(@CurrentOrg() ctx: OrgContext) {
        return this.prefs.getSettings(ctx);
    }

    @Patch('settings')
    @RequirePermission(PREFS)
    @ApiOperation({
        summary: 'Update my notification settings',
        description: 'Changes your global notification settings; omitted fields keep their value. The settings apply only to you and only in this organization. Events the organization made mandatory still reach you. Records an audit event, publishes `notification.preferences.updated` and returns the full settings as on the get endpoint.',
    })
    updateSettings(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateRecipientSettingsDto) {
        return this.prefs.updateSettings(ctx, dto);
    }

    @Get('events')
    @RequirePermission(PREFS)
    @ApiOperation({
        summary: 'List my event preferences',
        description: [
            'Returns every active notification event type of the modules enabled for you, with the effective value per channel (`IN_APP`, plus `EMAIL`, `PUSH` and `SMS` when the organization enabled them). Each channel shows `enabled`, `source` (`own` choice, `organization` default or `platform` default) and `locked`.',
            '',
            'Mandatory events (`mandatory: true`) are locked on in-app and on the channels the event forces; you cannot turn those off.',
        ].join('\n'),
    })
    listEvents(@CurrentOrg() ctx: OrgContext) {
        return this.prefs.listEventPreferences(ctx);
    }

    @Put('events/:eventTypeId')
    @ApiParam(EVENT_TYPE_ID)
    @RequirePermission(PREFS)
    @ApiOperation({
        summary: 'Set my preference for an event type',
        description: 'Turns one channel on or off for one event type, for you only, optionally with a `delivery_mode` (`IMMEDIATE`, `DIGEST` or `OFF`). Calling it again overwrites your previous choice. Answers `404` `event_type_not_found` and `409` `notification_mandatory` when the channel is locked by a mandatory event. Records an audit event and returns the saved preference.',
    })
    setEvent(@CurrentOrg() ctx: OrgContext, @Param('eventTypeId', ParseUUIDPipe) eventTypeId: string, @Body() dto: SetEventPreferenceDto) {
        return this.prefs.setEventPreference(ctx, eventTypeId, dto);
    }

    @Delete('events/:eventTypeId')
    @ApiParam(EVENT_TYPE_ID)
    @RequirePermission(PREFS)
    @ApiOperation({
        summary: 'Reset my preference for an event type',
        description: 'Removes your own choices for every channel of the event type, so the organization default (or the platform default) applies again. Returns `{ removed }`, the number of channel choices deleted. Records an audit event.',
    })
    resetEvent(@CurrentOrg() ctx: OrgContext, @Param('eventTypeId', ParseUUIDPipe) eventTypeId: string) {
        return this.prefs.resetEventPreference(ctx, eventTypeId);
    }

    @Get('subscriptions')
    @RequirePermission(PREFS)
    @ApiQuery({ name: 'state', required: false, enum: ['following', 'muted'], description: '`following` lists records you follow, `muted` records you muted. Omit for both.' })
    @ApiOperation({
        summary: 'List records I follow or muted',
        description: 'Returns your record subscriptions, most recently changed first: `entity_type`, `entity_id`, `entity_label`, `is_following`, `enabled` (false when muted) and `muted_until` for temporary mutes.',
    })
    listSubscriptions(@CurrentOrg() ctx: OrgContext, @Query('state') state?: 'following' | 'muted') {
        return this.prefs.listSubscriptions(ctx, state === 'following' || state === 'muted' ? state : undefined);
    }

    @Put('subscriptions')
    @RequirePermission(PREFS)
    @ApiOperation({
        summary: 'Follow or mute a record',
        description: [
            'Follows (`state: follow`) or mutes (`state: mute`) one record of any module for you. Muting stops notifications about the record from reaching your inbox, until `muted_until` when set; mandatory events still arrive. Following records your interest in the record and lists it under your followed records.',
            '',
            'Idempotent: one subscription exists per record, and calling again switches its state. Records an audit event and returns the subscription.',
        ].join('\n'),
    })
    setSubscription(@CurrentOrg() ctx: OrgContext, @Body() dto: SetSubscriptionDto) {
        return this.prefs.setSubscription(ctx, dto);
    }

    @Delete('subscriptions/:id')
    @ApiParam({ name: 'id', description: 'ID of your record subscription (UUID), as listed by the subscriptions endpoint.' })
    @RequirePermission(PREFS)
    @ApiOperation({
        summary: 'Remove a record subscription',
        description: 'Deletes one of your follow or mute entries, so the record is treated like any other again. Answers `404` `subscription_not_found` when it is not yours. Records an audit event and returns `{ success: true }`.',
    })
    removeSubscription(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.prefs.removeSubscription(ctx, id);
    }

    @Get('keywords')
    @RequirePermission(PREFS)
    @ApiOperation({
        summary: 'List my keywords',
        description: 'Returns `{ data, limit }`: your keyword subscriptions sorted alphabetically and the maximum you can have (50). Each keyword has its matching options, `disabled_until` and `active` (enabled and not paused right now). Keywords are private: nobody else can read them.',
    })
    listKeywords(@CurrentOrg() ctx: OrgContext) {
        return this.keywords.list(ctx);
    }

    @Post('keywords')
    @RequirePermission(PREFS)
    @ApiOperation({
        summary: 'Create a keyword',
        description: [
            'Follows a word or phrase: you get a `messaging.keyword_matched` notification when someone uses it in a conversation you belong to. Spaces are collapsed and the keyword is trimmed.',
            '',
            '**Errors.** `400` `keyword_too_short`; `400` `keyword_limit_reached` at 50 keywords; `409` `keyword_exists` when you already follow it (compared case-insensitively). Records an audit event.',
        ].join('\n'),
    })
    createKeyword(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateNotificationKeywordDto) {
        return this.keywords.create(ctx, dto);
    }

    @Patch('keywords/:id')
    @ApiParam({ name: 'id', description: 'ID of your keyword (UUID).' })
    @RequirePermission(PREFS)
    @ApiOperation({
        summary: 'Update a keyword',
        description: 'Changes the text or matching options of one of your keywords, turns it off (`is_enabled: false`) or pauses it until a moment (`disabled_until`; `null` resumes). Answers `404` `keyword_not_found` and `409` `keyword_exists` when the new text duplicates another keyword. Records an audit event.',
    })
    updateKeyword(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateNotificationKeywordDto) {
        return this.keywords.update(ctx, id, dto);
    }

    @Delete('keywords/:id')
    @ApiParam({ name: 'id', description: 'ID of your keyword (UUID).' })
    @RequirePermission(PREFS)
    @ApiOperation({
        summary: 'Delete a keyword',
        description: 'Permanently deletes one of your keywords. Answers `404` `keyword_not_found` when it is not yours. Records an audit event and returns `{ success: true }`.',
    })
    deleteKeyword(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.keywords.remove(ctx, id);
    }
}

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

/** Activity feed (14 §7) — organization / project / customer scope; plus the caller's own recent actions. */
@ApiTags('Notifications · Activity')
@ApiBearerAuth()
@Controller('activity')
@UseGuards(JwtGuard, PermissionsGuard)
export class ActivityController {
    constructor(private readonly activity: ActivityService) { }

    @Get()
    @RequirePermission('notifications.activity.read')
    @ApiOperation({
        summary: 'List activity',
        description: [
            'Returns a page of the activity feed, newest first: what happened to business records across modules, written by the modules themselves. Each entry has its `summary`, event key, module, record, `channel` (app, REST API, MCP, assistant, automation or system), occurrence time and the resolved `actor`, `service_account`, `api_key` and `confirmed_by` member of a confirmed MCP call.',
            '',
            '`scope` is `organization` (default), `project` (requires `project_id`, else `400` `project_required`) or `customer` (requires `company_id`, else `400` `company_required`). Filter further by `module`, `actor_membership_id`, `entity_type`, `entity_id`, `channel` and a `from` / `to` range; `search` matches summary and record label.',
            '',
            'Entries you can reverse right now carry `undo: { label }`. **Visibility.** With `notifications.activity.read` below organization scope you see activity of your branches, projects and customers, plus your own actions.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ActivityQuerySchema)) query: ActivityQuery) {
        return this.activity.findAll(ctx, query);
    }

    @Get('mine')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'List my recent activity',
        description: 'Returns a page of your own actions across the organization, newest first, with the same fields as the activity feed. Nobody else can read this list, and no permission is needed. Filter by `module`; `search` matches the summary. Service accounts get `403` `activity_requires_membership`.',
    })
    mine(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(MyActivityQuerySchema)) query: MyActivityQuery) {
        return this.activity.mine(ctx, query);
    }

    @Get('actors')
    @RequirePermission('notifications.activity.read')
    @ApiOperation({
        summary: 'List activity actors',
        description: 'Returns up to 50 members to filter the activity feed by (`actor_membership_id`), sorted by name, including suspended and offboarded members because the feed outlives them; invited members are left out. `search` matches display name, first and last name and email. Returns names and status only.',
    })
    actors(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ActivityActorsQuerySchema)) query: ActivityActorsQuery) {
        return this.activity.actors(ctx, query.search);
    }

    /** Gated twice: reading the feed here, and the inverse action's own permission inside (e.g. crm.companies.archive). */
    @Post(':id/undo')
    @ApiParam({ name: 'id', description: 'ID of the activity entry (UUID).' })
    @RequirePermission('notifications.activity.read')
    @ApiOperation({
        summary: 'Undo an activity',
        description: [
            'Reverses one activity entry through the module that owns the record, for example restoring an archived company or moving a deal back to its previous stage. You also need the permission of the reverse action (for example the archive permission of that record type).',
            '',
            'The module records its own audit event and activity for the reverse action, and an audit event links it to the entry that was undone. Returns `{ id, undone: true }`.',
            '',
            '**Errors.** `404` `activity_not_found`; `400` `activity_not_undoable` for entries with no safe reverse action; `403` `permission_denied` (the response names the missing `permission`); `409` `activity_undo_stale` when the record changed since.',
        ].join('\n'),
    })
    undo(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.activity.undo(ctx, id);
    }
}

/** System announcements (14 §4). Managing needs notifications.announcements.manage*; any member reads and acknowledges their own. */
@ApiTags('Notifications · Announcements')
@ApiBearerAuth()
@Controller('announcements')
@UseGuards(JwtGuard, PermissionsGuard)
export class AnnouncementsController {
    constructor(private readonly announcements: AnnouncementsService) { }

    @Get('live')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'List live announcements for me',
        description: 'Returns up to 50 live, unexpired announcements addressed to you (everyone, you directly, or one of your teams or branches), newest first, each with your `acknowledged_at` (or `null`). Any member can call it. Callers without a membership get an empty list.',
    })
    live(@CurrentOrg() ctx: OrgContext) {
        return this.announcements.live(ctx);
    }

    @Get()
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'List announcements',
        description: 'Returns a page of the organization\'s announcements in every status, newest first by default (`order_by` accepts `created_at`, `published_at` and `title`), with the author and the number of acknowledgements. Filter by `status`; `search` matches the title.',
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AnnouncementQuerySchema)) query: AnnouncementQuery) {
        return this.announcements.findAll(ctx, query);
    }

    @Get('audience-options')
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'List announcement audience options',
        description: 'Returns the choices for an announcement\'s `audience`: active `members` (up to 1,000, with name and email), active `teams` with their member count, and active `branches`.',
    })
    audienceOptions(@CurrentOrg() ctx: OrgContext) {
        return this.announcements.audienceOptions(ctx);
    }

    @Get(':id')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Get an announcement',
        description: 'Returns one announcement with its author, the latest 100 acknowledgements (member and time), the total acknowledgement count and `audience_size`: how many active members the audience covers right now. Answers `404` `announcement_not_found`.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.announcements.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Create an announcement',
        description: [
            'Saves an announcement as a `DRAFT`, or as `SCHEDULED` when `publish_at` is in the future; scheduled announcements are published automatically within a minute of that time. Pass `publish_now: true` to publish immediately instead (then the response is the published announcement with `recipients`).',
            '',
            '`audience` limits it to members, teams and branches; omit it (or send `null`) to address every active member. Records an audit event and publishes `notifications.announcement.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateAnnouncementDto) {
        return this.announcements.create(ctx, dto);
    }

    @Patch(':id')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Update an announcement',
        description: 'Changes a draft or scheduled announcement; omitted fields keep their value. The status is recalculated: `SCHEDULED` when `publish_at` is in the future, otherwise `DRAFT`. `publish_now: true` publishes it after saving. Answers `409` `announcement_not_editable` once it is live, expired or withdrawn. Records an audit event and publishes `notifications.announcement.updated`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAnnouncementDto) {
        return this.announcements.update(ctx, id, dto);
    }

    @Delete(':id')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Delete an announcement',
        description: 'Permanently deletes a draft or scheduled announcement. Published announcements cannot be deleted (`409` `announcement_not_deletable`); withdraw them instead. Records an audit event and returns `{ success: true }`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.announcements.remove(ctx, id);
    }

    @Post(':id/publish')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Publish an announcement',
        description: [
            'Publishes a draft or scheduled announcement now: it becomes `LIVE` and every active member of the audience (expanded from teams and branches at this moment) gets an `announcement.published` notification. Delivery to email, push and SMS follows each member\'s preferences.',
            '',
            'With `requires_ack` the notification is mandatory, cannot be turned off and waits on each member until they acknowledge it. You count as acknowledged yourself. Returns the announcement with `recipients`, the number of notifications created.',
            '',
            'Answers `409` `announcement_already_published`. Records an audit event, publishes `notifications.announcement.published` and adds an entry to the activity feed.',
        ].join('\n'),
    })
    publish(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.announcements.publish(ctx, id);
    }

    @Post(':id/withdraw')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequirePermission('notifications.announcements.manage')
    @ApiOperation({
        summary: 'Withdraw an announcement',
        description: 'Withdraws a live or scheduled announcement: it moves to `WITHDRAWN`, its notifications disappear from every inbox and stop waiting on acknowledgement. Acknowledgements already given are kept. Answers `409` `announcement_not_live` otherwise. Records an audit event and publishes `notifications.announcement.withdrawn`.',
    })
    withdraw(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.announcements.withdraw(ctx, id);
    }

    @Post(':id/acknowledge')
    @ApiParam(ANNOUNCEMENT_ID)
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Acknowledge an announcement',
        description: 'Records that you read a live announcement addressed to you. Idempotent: acknowledging again keeps the first time. Your inbox copy is marked read and no longer waits on you. Answers `404` `announcement_not_found` when it is not live or not addressed to you. Records an audit event and returns the acknowledgement.',
    })
    acknowledge(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.announcements.acknowledge(ctx, id);
    }
}
