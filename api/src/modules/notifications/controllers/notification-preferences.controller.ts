import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { NotificationPreferencesService } from '../notification-preferences.service';
import { NotificationKeywordsService } from '../keywords/notification-keywords.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { MANAGE_OWN_PREFERENCES } from '../notifications.constants';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { SetEventPreferenceDto, SetSubscriptionDto, UpdateRecipientSettingsDto } from '../dto/notification-preference.dto';
import { CreateNotificationKeywordDto, UpdateNotificationKeywordDto } from '../keywords/dto/notification-keyword.dto';

export const EVENT_TYPE_ID = { name: 'eventTypeId', description: 'ID of the notification event type (UUID), as listed by the event preferences endpoint.' };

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
    @RequirePermission(MANAGE_OWN_PREFERENCES)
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
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'Update my notification settings',
        description: 'Changes your global notification settings; omitted fields keep their value. The settings apply only to you and only in this organization. Events the organization made mandatory still reach you. Records an audit event, publishes `notification.preferences.updated` and returns the full settings as on the get endpoint.',
    })
    updateSettings(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateRecipientSettingsDto) {
        return this.prefs.updateSettings(ctx, dto);
    }

    @Get('events')
    @RequirePermission(MANAGE_OWN_PREFERENCES)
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
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'Set my preference for an event type',
        description: 'Turns one channel on or off for one event type, for you only, optionally with a `delivery_mode` (`IMMEDIATE`, `DIGEST` or `OFF`). Calling it again overwrites your previous choice. Answers `404` `event_type_not_found` and `409` `notification_mandatory` when the channel is locked by a mandatory event. Records an audit event and returns the saved preference.',
    })
    setEvent(@CurrentOrg() ctx: OrgContext, @Param('eventTypeId', ParseUUIDPipe) eventTypeId: string, @Body() dto: SetEventPreferenceDto) {
        return this.prefs.setEventPreference(ctx, eventTypeId, dto);
    }

    @Delete('events/:eventTypeId')
    @ApiParam(EVENT_TYPE_ID)
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'Reset my preference for an event type',
        description: 'Removes your own choices for every channel of the event type, so the organization default (or the platform default) applies again. Returns `{ removed }`, the number of channel choices deleted. Records an audit event.',
    })
    resetEvent(@CurrentOrg() ctx: OrgContext, @Param('eventTypeId', ParseUUIDPipe) eventTypeId: string) {
        return this.prefs.resetEventPreference(ctx, eventTypeId);
    }

    @Get('subscriptions')
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiQuery({ name: 'state', required: false, enum: ['following', 'muted'], description: '`following` lists records you follow, `muted` records you muted. Omit for both.' })
    @ApiOperation({
        summary: 'List records I follow or muted',
        description: 'Returns your record subscriptions, most recently changed first: `entity_type`, `entity_id`, `entity_label`, `is_following`, `enabled` (false when muted) and `muted_until` for temporary mutes.',
    })
    listSubscriptions(@CurrentOrg() ctx: OrgContext, @Query('state') state?: 'following' | 'muted') {
        return this.prefs.listSubscriptions(ctx, state === 'following' || state === 'muted' ? state : undefined);
    }

    @Put('subscriptions')
    @RequirePermission(MANAGE_OWN_PREFERENCES)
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
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'Remove a record subscription',
        description: 'Deletes one of your follow or mute entries, so the record is treated like any other again. Answers `404` `subscription_not_found` when it is not yours. Records an audit event and returns `{ success: true }`.',
    })
    removeSubscription(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.prefs.removeSubscription(ctx, id);
    }

    @Get('keywords')
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'List my keywords',
        description: 'Returns `{ data, limit }`: your keyword subscriptions sorted alphabetically and the maximum you can have (50). Each keyword has its matching options, `disabled_until` and `active` (enabled and not paused right now). Keywords are private: nobody else can read them.',
    })
    listKeywords(@CurrentOrg() ctx: OrgContext) {
        return this.keywords.list(ctx);
    }

    @Post('keywords')
    @RequirePermission(MANAGE_OWN_PREFERENCES)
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
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'Update a keyword',
        description: 'Changes the text or matching options of one of your keywords, turns it off (`is_enabled: false`) or pauses it until a moment (`disabled_until`; `null` resumes). Answers `404` `keyword_not_found` and `409` `keyword_exists` when the new text duplicates another keyword. Records an audit event.',
    })
    updateKeyword(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateNotificationKeywordDto) {
        return this.keywords.update(ctx, id, dto);
    }

    @Delete('keywords/:id')
    @ApiParam({ name: 'id', description: 'ID of your keyword (UUID).' })
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'Delete a keyword',
        description: 'Permanently deletes one of your keywords. Answers `404` `keyword_not_found` when it is not yours. Records an audit event and returns `{ success: true }`.',
    })
    deleteKeyword(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.keywords.remove(ctx, id);
    }
}
