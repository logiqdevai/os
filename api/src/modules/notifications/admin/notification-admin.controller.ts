import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZodBodyPipe } from '@/modules/finance-shared/zod-body.pipe';
import { NotificationAdminService } from './notification-admin.service';
import { NotificationLogService } from './notification-log.service';
import { NotificationAnalyticsQuery, NotificationAnalyticsQuerySchema, NotificationAnalyticsService } from './notification-analytics.service';
import {
    CreateDeliveryRuleInput, CreateDeliveryRuleSchema, CreateEventTypeInput, CreateEventTypeSchema, CreateTemplateInput, CreateTemplateSchema, DeliveryQuery, DeliveryQuerySchema, DigestQuery,
    DigestQuerySchema, EventLogQuery, EventLogQuerySchema, EventTypeQuery, EventTypeQuerySchema, PreviewTemplateInput, PreviewTemplateSchema, SetOrgDefaultInput, SetOrgDefaultSchema,
    TemplateQuery, TemplateQuerySchema, UpdateDeliveryRuleInput, UpdateDeliveryRuleSchema, UpdateEventTypeInput, UpdateEventTypeSchema, UpdateOrgSettingsInput, UpdateOrgSettingsSchema,
    UpdateTemplateInput, UpdateTemplateSchema,
} from '../dto/notification-admin.dto';

/** Viewing the catalog is open to anyone who administers any part of notifications (mockup 14 "Event catalog"). */
const CATALOG_VIEW = ['notifications.defaults.manage', 'notifications.event_types.manage', 'notifications.templates.manage', 'notifications.delivery_rules.manage'];

const EVENT_TYPE_ID = { name: 'id', description: 'ID of the notification event type (UUID).' };
const TEMPLATE_ID = { name: 'id', description: 'ID of the notification template (UUID).' };
const DELIVERY_ID = { name: 'id', description: 'ID of the notification delivery (UUID).' };

/** 14 §4, §14 — event catalog. Platform rows (organization_id null) are read-only. */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller('notification-event-types')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationEventTypesController {
    constructor(private readonly admin: NotificationAdminService) { }

    @Get()
    @RequireAnyPermission(...CATALOG_VIEW)
    @ApiOperation({
        summary: 'List notification event types',
        description: [
            'Returns a page of the event catalog: platform event types (defined by the platform, read-only) and your organization\'s own, sorted by module and key. Each has `scope` (`platform` or `organization`), category, priority, default and forced channels, `mandatory_by_default`, plus your organization\'s overrides: `org_mandatory`, `org_enabled` and `org_template_count`.',
            '',
            'Filter by `module`, `category`, `scope`, `mandatory` and `active`; `search` matches key and name. The response also carries catalog-wide `stats` (total, mandatory, customer-visible).',
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(EventTypeQuerySchema)) q: EventTypeQuery) {
        return this.admin.listEventTypes(ctx, q);
    }

    @Get(':id')
    @ApiParam(EVENT_TYPE_ID)
    @RequireAnyPermission(...CATALOG_VIEW)
    @ApiOperation({
        summary: 'Get a notification event type',
        description: 'Returns one event type with `editable` (only organization event types), your organization\'s templates for it, its organization default, the delivery rules that target it, the 20 most recent events received and `stats.notifications_30d`. Answers `404` `event_type_not_found`.',
    })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.getEventType(ctx, id);
    }

    @Post()
    @RequirePermission('notifications.event_types.manage')
    @ApiOperation({
        summary: 'Create a notification event type',
        description: 'Registers an event type of your own organization, for example for notifications your workflows send. The `key` must be unique in the organization (`409` `event_type_key_taken`); `default_channels` defaults to in-app only. Creating a mandatory event type is flagged as sensitive in the audit event. Publishes `notification.event_type.created`.',
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(CreateEventTypeSchema)) dto: CreateEventTypeInput) {
        return this.admin.createEventType(ctx, dto);
    }

    @Patch(':id')
    @ApiParam(EVENT_TYPE_ID)
    @RequirePermission('notifications.event_types.manage')
    @ApiOperation({
        summary: 'Update a notification event type',
        description: 'Changes an organization event type; `key` and `module` cannot change. Platform event types answer `403` `platform_event_type_read_only`: adapt them with organization defaults and templates instead. Changing `mandatory_by_default` is flagged as sensitive in the audit event. Publishes `notification.event_type.updated`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodBodyPipe(UpdateEventTypeSchema)) dto: UpdateEventTypeInput) {
        return this.admin.updateEventType(ctx, id, dto);
    }

    @Post(':id/deprecate')
    @ApiParam(EVENT_TYPE_ID)
    @RequirePermission('notifications.event_types.manage')
    @ApiOperation({
        summary: 'Deprecate a notification event type',
        description: 'Marks an organization event type as deprecated and inactive: it disappears from members\' preference lists, while past notifications and their history are kept. Platform event types answer `403` `platform_event_type_read_only`. Records an audit event and publishes `notification.event_type.deprecated`.',
    })
    deprecate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.deprecateEventType(ctx, id);
    }
}

/** 14 §10 — templates per event type, channel and locale (+ version history). */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller('notification-templates')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationTemplatesController {
    constructor(private readonly admin: NotificationAdminService) { }

    @Get()
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'List notification templates',
        description: 'Returns a page of your organization\'s notification templates, most recently updated first (`order_by` accepts `updated_at` and `created_at`), each with its event type. Filter by `event_type_id` and `channel`; `search` matches the title and the event key.',
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TemplateQuerySchema)) q: TemplateQuery) {
        return this.admin.listTemplates(ctx, q);
    }

    @Post('preview')
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Preview a notification template',
        description: 'Renders template text with sample data without saving or sending anything. `{{variable}}` placeholders are filled from built-in sample values (`title`, `body`, `entity_label`, `url`, `actor.name`, `recipient.name`, `organization.name`) merged with your `sample`. Returns the rendered `subject`, `title`, `body`, the email `html` and `missing_variables`: placeholders with no value.',
    })
    preview(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(PreviewTemplateSchema)) dto: PreviewTemplateInput) {
        return this.admin.previewTemplate(ctx, dto);
    }

    @Get(':id')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Get a notification template',
        description: 'Returns one template with its event type (including the event\'s payload schema, useful for variables) and up to 30 earlier versions, newest first. Answers `404` `template_not_found`.',
    })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.getTemplate(ctx, id);
    }

    @Post()
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Create a notification template',
        description: 'Creates the organization\'s template for one event type, channel and locale (`null` locale is the fallback for every language). Deliveries on that channel then use it instead of the event\'s own title and text. Answers `404` `event_type_not_found`, and `409` `template_exists` (with `template_id`) when that combination already has a template. Records an audit event and publishes `notification.template.created`.',
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(CreateTemplateSchema)) dto: CreateTemplateInput) {
        return this.admin.createTemplate(ctx, dto);
    }

    @Patch(':id')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Update a notification template',
        description: 'Saves new content for a template: the previous content is kept as a version and `version` is incremented. Omitted fields keep their value. Records an audit event with the previous text and publishes `notification.template.updated`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodBodyPipe(UpdateTemplateSchema)) dto: UpdateTemplateInput) {
        return this.admin.updateTemplate(ctx, id, dto);
    }

    @Post(':id/versions/:version/restore')
    @ApiParam(TEMPLATE_ID)
    @ApiParam({ name: 'version', description: 'Version number to restore (integer, from the template\'s version history).' })
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Restore a notification template version',
        description: 'Copies the content of an earlier version back into the template, saved as a new version, so history is never lost. Answers `404` `template_version_not_found`. Same side effects as updating the template.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('version', ParseIntPipe) version: number) {
        return this.admin.restoreTemplateVersion(ctx, id, version);
    }

    @Delete(':id')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Delete a notification template',
        description: 'Permanently deletes the template; deliveries for that event, channel and locale fall back to the event\'s own title and text. Records an audit event, publishes `notification.template.deleted` and returns `{ success: true }`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.deleteTemplate(ctx, id);
    }
}

/** 14 §6 layer 4 — organization defaults per module / event type and mandatory events. */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller('notification-defaults')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationDefaultsController {
    constructor(private readonly admin: NotificationAdminService) { }

    @Get()
    @RequirePermission('notifications.defaults.manage')
    @ApiOperation({
        summary: 'List notification defaults',
        description: 'Returns the organization\'s defaults, which apply to members who have not set their own preference: `modules` (one row per module) and `events` (overrides for single event types), plus the organization\'s `enabled_channels`, `portal_enabled_channels` and the `available_modules`.',
    })
    list(@CurrentOrg() ctx: OrgContext) {
        return this.admin.listDefaults(ctx);
    }

    @Put()
    @RequirePermission('notifications.defaults.manage')
    @ApiOperation({
        summary: 'Set a notification default',
        description: [
            'Creates or replaces the default for exactly one `module` or one `event_type_id`: whether it is on, which channels it uses (in-app is always included), delivery mode and digest frequency.',
            '',
            '`is_mandatory: true` makes the event (or every event of the module) mandatory: members can no longer turn it off and it skips their preferences and delivery rules. Changing `is_mandatory` is recorded as the sensitive audit event `notification.default_mandatory_changed`. Answers `404` `event_type_not_found`. Publishes `notification.default.updated`.',
        ].join('\n'),
    })
    set(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(SetOrgDefaultSchema)) dto: SetOrgDefaultInput) {
        return this.admin.setDefault(ctx, dto);
    }

    @Delete(':id')
    @ApiParam({ name: 'id', description: 'ID of the organization default (UUID).' })
    @RequirePermission('notifications.defaults.manage')
    @ApiOperation({
        summary: 'Remove a notification default',
        description: 'Deletes an organization default, so the module default (for an event override) or the platform default applies again. Removing a mandatory default is flagged as sensitive in the audit event. Answers `404` `default_not_found`. Publishes `notification.default.removed` and returns `{ success: true }`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.removeDefault(ctx, id);
    }
}

/** 14 §9, §16 — dedup / coalesce / throttle / suppress rules. */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller('notification-delivery-rules')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationDeliveryRulesController {
    constructor(private readonly admin: NotificationAdminService) { }

    @Get()
    @RequirePermission('notifications.delivery_rules.manage')
    @ApiOperation({
        summary: 'List delivery rules',
        description: 'Returns all delivery rules of the organization in evaluation order (lowest `priority` first), each with its target event type, if any.',
    })
    list(@CurrentOrg() ctx: OrgContext) {
        return this.admin.listRules(ctx);
    }

    @Post()
    @RequirePermission('notifications.delivery_rules.manage')
    @ApiOperation({
        summary: 'Create a delivery rule',
        description: [
            'Creates a rule that filters notifications before delivery, for one event type, one module or everything, optionally limited to one channel:',
            '',
            '- `SUPPRESS` drops matching notifications.',
            '- `DEDUPLICATE` skips the same event on the same record within `window_seconds`.',
            '- `THROTTLE` allows at most `max_per_window` per recipient within `window_seconds`.',
            '- `COALESCE` folds a new in-app notification into the recipient\'s unread one with the same `coalesce_key`.',
            '',
            'Mandatory events are never filtered. Validation errors answer `400` `validation_failed`; an unknown event type answers `404` `event_type_not_found`. Takes effect within seconds. Records an audit event and publishes `notification.delivery_rule.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(CreateDeliveryRuleSchema)) dto: CreateDeliveryRuleInput) {
        return this.admin.createRule(ctx, dto);
    }

    @Patch(':id')
    @ApiParam({ name: 'id', description: 'ID of the delivery rule (UUID).' })
    @RequirePermission('notifications.delivery_rules.manage')
    @ApiOperation({
        summary: 'Update a delivery rule',
        description: 'Changes a rule; omitted fields keep their value. Use `is_active` to turn it on or off and `priority` to reorder. The merged rule is validated like on create (`400` `validation_failed`). Answers `404` `delivery_rule_not_found`. Records an audit event and publishes `notification.delivery_rule.updated`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodBodyPipe(UpdateDeliveryRuleSchema)) dto: UpdateDeliveryRuleInput) {
        return this.admin.updateRule(ctx, id, dto);
    }

    @Delete(':id')
    @ApiParam({ name: 'id', description: 'ID of the delivery rule (UUID).' })
    @RequirePermission('notifications.delivery_rules.manage')
    @ApiOperation({
        summary: 'Delete a delivery rule',
        description: 'Permanently deletes a rule. Answers `404` `delivery_rule_not_found`. Records an audit event, publishes `notification.delivery_rule.deleted` and returns `{ success: true }`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.deleteRule(ctx, id);
    }
}

/** 14 §9, §13 — delivery log (sensitive). */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationLogController {
    constructor(
        private readonly log: NotificationLogService,
        private readonly analytics: NotificationAnalyticsService,
    ) { }

    @Get('notification-analytics')
    @RequirePermission('notifications.analytics.read')
    @ApiOperation({
        summary: 'Get notification analytics',
        description: [
            'Returns aggregate notification figures for a date range (default: the last 30 days, at most 90): `totals` (notifications, recipients, read, read rate, actioned, median minutes to read), a `daily` series, per-`channels` outcomes (planned, sent, failed, skipped, digested, pending, expired, opened, clicked with delivery, open and click rates), `skip_reasons`, and the busiest `event_types` and `modules` with read rates.',
            '',
            'Counts only: no titles, bodies, recipients or addresses. `truncated: true` means the daily series was computed from a capped sample. Filter by `module` and `event_key`. Answers `400` `invalid_range` or `range_too_long`.',
        ].join('\n'),
    })
    analyticsSummary(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(NotificationAnalyticsQuerySchema)) q: NotificationAnalyticsQuery) {
        return this.analytics.summary(ctx, q);
    }

    @Get('notification-deliveries')
    @RequirePermission('notifications.audit.read')
    @ApiOperation({
        summary: 'List notification deliveries',
        description: [
            'Returns a page of deliveries to channels outside the app (email, SMS and push), newest first: status, `skip_reason`, attempts, sent / delivered / failed / opened times, failure reason, destination address, provider and the notification (title, event key, recipient). The response also has `stats` for the last 24 hours (total, sent, failed, skipped, pending).',
            '',
            'Filter by `status` (comma-separated), `channel`, `skip_reason`, `event_key`, recipient `membership_id` and a `from` / `to` range; `search` matches the notification title and event key. This log shows addresses, so treat it as sensitive.',
        ].join('\n'),
    })
    deliveries(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DeliveryQuerySchema)) q: DeliveryQuery) {
        return this.log.deliveries(ctx, q);
    }

    @Get('notification-deliveries/:id')
    @ApiParam(DELIVERY_ID)
    @RequirePermission('notifications.audit.read')
    @ApiOperation({
        summary: 'Get a notification delivery',
        description: 'Returns one delivery with the notification (title, body, link, recipient), the template and digest used, the rendered body (`null` when the recipient hides previews) and `can_retry`. Every call records the sensitive audit event `notification.delivery_viewed`. Answers `404` `delivery_not_found`, also for deliveries purged by retention.',
    })
    delivery(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.log.delivery(ctx, id);
    }

    @Post('notification-deliveries/:id/retry')
    @ApiParam(DELIVERY_ID)
    @RequirePermission('notifications.deliveries.retry')
    @ApiOperation({
        summary: 'Retry a notification delivery',
        description: [
            'Sends an email, SMS or push delivery again. Retryable: `FAILED` deliveries, deliveries `SKIPPED` because no provider was connected (`CHANNEL_NOT_AVAILABLE`, e.g. after you connect Resend or Twilio) and push deliveries skipped because the member had no device (`NO_DEVICE`). Digest items cannot be retried.',
            '',
            'Answers `409` `delivery_not_retryable` otherwise. Records an audit event, publishes `notification.delivery.retried` and returns the delivery detail.',
        ].join('\n'),
    })
    retry(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.log.retry(ctx, id);
    }

    @Get('notification-events')
    @RequirePermission('notifications.audit.read')
    @ApiOperation({
        summary: 'List notification events',
        description: 'Returns a page of events the notification engine received, newest first: event key, idempotency key, record, status (`RECEIVED`, `PROCESSING`, `PROCESSED`, `IGNORED`, `FAILED`), number of notifications created, error, actor and timing. Filter by `status`, `event_key` and a `from` / `to` range; `search` matches event key, record label and idempotency key.',
    })
    events(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(EventLogQuerySchema)) q: EventLogQuery) {
        return this.log.eventLog(ctx, q);
    }

    @Get('notification-digests')
    @RequirePermission('notifications.audit.read')
    @ApiOperation({
        summary: 'List notification digests',
        description: 'Returns a page of digests across members, newest scheduled first: member, frequency, channel, status, item count, period start, scheduled and sent times, failure reason and the communication message that carried it. Filter by `status`, `membership_id` and a `from` / `to` range on the scheduled time.',
    })
    digests(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DigestQuerySchema)) q: DigestQuery) {
        return this.log.digests(ctx, q);
    }
}

/** 14 §5, §8, §11 — organization notification settings. */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller('notification-settings')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationSettingsController {
    constructor(private readonly admin: NotificationAdminService) { }

    @Get()
    @RequirePermission('notifications.settings.manage')
    @ApiOperation({
        summary: 'Get notification settings',
        description: 'Returns the organization\'s notification settings (defaults when never saved): enabled channels for members and the customer portal, sender identities, default level and digest timing, preview hiding, delivery retry settings, retention and whether notification webhook events are published. `providers` tells whether email (your own Resend connection) and SMS (your own Twilio connection) are connected, and how many member browsers can receive push. Also lists the available email and SMS sender identities.',
    })
    get(@CurrentOrg() ctx: OrgContext) {
        return this.admin.getSettings(ctx);
    }

    @Patch()
    @RequirePermission('notifications.settings.manage')
    @ApiOperation({
        summary: 'Update notification settings',
        description: 'Changes the organization\'s notification settings; omitted fields keep their value. In-app is always kept in `enabled_channels`. Sender identities must belong to the organization and match the channel (`404` `sender_identity_not_found`). Records an audit event with the previous values, publishes `notification.settings.updated` and returns the settings as on the get endpoint.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(UpdateOrgSettingsSchema)) dto: UpdateOrgSettingsInput) {
        return this.admin.updateSettings(ctx, dto);
    }
}
