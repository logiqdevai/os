import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { NotificationAdminService } from './notification-admin.service';
import { NotificationLogService } from './notification-log.service';
import { NotificationAnalyticsService } from './notification-analytics.service';
import { CreateDeliveryRuleSchema, CreateEventTypeSchema, CreateTemplateSchema, DeliveryQuerySchema, DigestQuerySchema, EventLogQuerySchema, EventTypeQuerySchema, PreviewTemplateSchema, SetOrgDefaultSchema, TemplateQuerySchema, UpdateDeliveryRuleSchema, UpdateEventTypeSchema, UpdateOrgSettingsSchema, UpdateTemplateSchema } from '../dto/notification-admin.dto';
import { CATALOG_VIEW } from './controllers/notification-event-types.controller';
import { NotificationAnalyticsQuerySchema } from './dto/notification-analytics-query.schema';

/** MCP adapter for the 14 administration (same services and schemas as REST). */
@Injectable()
export class NotificationAdminMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly admin: NotificationAdminService,
        private readonly log: NotificationLogService,
        private readonly analytics: NotificationAnalyticsService,
    ) { }

    onModuleInit() {
        const M = ModuleKey.NOTIFICATIONS;
        this.registry.registerMany([
            {
                name: 'notifications_event_types_list',
                description: 'List the notification event catalog (platform + organization event types) with organization overrides.',
                permission: 'notifications.defaults.manage', module: M, resource_type: 'notification_event_type',
                input: EventTypeQuerySchema,
                handler: (ctx, args) => this.admin.listEventTypes(ctx, args),
            },
            {
                name: 'notifications_defaults_manage',
                description: 'Set the organization default of a module or an event type: enabled, channels (IN_APP, EMAIL, PUSH, SMS), delivery mode, digest frequency, mandatory.',
                permission: 'notifications.defaults.manage', module: M, resource_type: 'notification_org_default', sensitive: true,
                input: SetOrgDefaultSchema,
                handler: (ctx, args) => this.admin.setDefault(ctx, args),
            },
            {
                name: 'notifications_delivery_rules_list',
                description: 'List delivery rules (deduplicate, coalesce, throttle, suppress) in evaluation order.',
                permission: 'notifications.delivery_rules.manage', module: M, resource_type: 'notification_delivery_rule',
                input: z.object({}),
                handler: (ctx) => this.admin.listRules(ctx),
            },
            {
                name: 'notifications_delivery_rules_create',
                description: 'Create a delivery rule for an event type or module (window_seconds required except SUPPRESS; max_per_window for THROTTLE).',
                permission: 'notifications.delivery_rules.manage', module: M, resource_type: 'notification_delivery_rule',
                input: CreateDeliveryRuleSchema,
                handler: (ctx, args) => this.admin.createRule(ctx, args),
            },
            {
                name: 'notifications_delivery_rules_update',
                description: 'Update, activate or deactivate a delivery rule.',
                permission: 'notifications.delivery_rules.manage', module: M, resource_type: 'notification_delivery_rule',
                input: UpdateDeliveryRuleSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.admin.updateRule(ctx, id, dto),
            },
            {
                name: 'notifications_audit_read',
                description: 'Delivery log: why a notification was (not) delivered — status, skip reason, attempts per channel. Filter by status, channel, skip_reason, event_key, membership_id.',
                permission: 'notifications.audit.read', module: M, resource_type: 'notification_delivery', sensitive: true,
                input: DeliveryQuerySchema,
                handler: (ctx, args) => this.log.deliveries(ctx, args),
            },
            {
                name: 'notifications_deliveries_retry',
                description: 'Retry a failed email delivery (or one skipped because no email provider was connected).',
                permission: 'notifications.deliveries.retry', module: M, resource_type: 'notification_delivery', sensitive: true,
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.log.retry(ctx, args.id),
            },
            {
                name: 'notifications_analytics_read',
                description: 'Notification analytics for a date range (max 90 days, default last 30; optional module or event_key): totals, read rate, median minutes to read, daily series, per-channel sent / failed / skipped / opened / clicked with rates, skip reasons, top event types and modules. Counts only.',
                permission: 'notifications.analytics.read', module: M, resource_type: 'notification_analytics',
                input: NotificationAnalyticsQuerySchema,
                handler: (ctx, args) => this.analytics.summary(ctx, args),
            },
            // --- Defaults -----------------------------------------------------------------------------
            { name: 'notifications_defaults_list', description: 'Organization notification defaults: one row per module, overrides per event type, enabled channels for members and the portal, available modules.', permission: 'notifications.defaults.manage', module: M, resource_type: 'notification_org_default', input: z.object({}), handler: (ctx) => this.admin.listDefaults(ctx) },
            { name: 'notifications_defaults_remove', description: 'Remove an organization default (id from notifications_defaults_list), so the module or platform default applies again.', permission: 'notifications.defaults.manage', module: M, resource_type: 'notification_org_default', sensitive: true, input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.admin.removeDefault(ctx, a.id) },
            { name: 'notifications_delivery_rules_delete', description: 'Permanently delete a delivery rule. To pause it, use notifications_delivery_rules_update with is_active false.', permission: 'notifications.delivery_rules.manage', module: M, resource_type: 'notification_delivery_rule', sensitive: true, input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.admin.deleteRule(ctx, a.id) },
            // --- Event catalog ---------------------------------------------------------------------------
            { name: 'notifications_event_types_get', description: 'Get one event type with editable, the organization\'s templates and default for it, delivery rules that target it, the 20 latest events and notifications in the last 30 days.', permission: CATALOG_VIEW[0], any_permissions: CATALOG_VIEW.slice(1), module: M, resource_type: 'notification_event_type', input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.admin.getEventType(ctx, a.id) },
            { name: 'notifications_event_types_create', description: 'Register an organization event type (unique key, module, category, priority, default channels — in-app only by default, mandatory_by_default), e.g. for notifications your workflows send.', permission: 'notifications.event_types.manage', module: M, resource_type: 'notification_event_type', input: CreateEventTypeSchema, handler: (ctx, a) => this.admin.createEventType(ctx, a) },
            { name: 'notifications_event_types_update', description: 'Change an organization event type (key and module cannot change). Platform event types are read-only: adapt them with defaults and templates.', permission: 'notifications.event_types.manage', module: M, resource_type: 'notification_event_type', input: UpdateEventTypeSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...dto }) => this.admin.updateEventType(ctx, id, dto) },
            { name: 'notifications_event_types_deprecate', description: 'Deprecate an organization event type: it becomes inactive and leaves members\' preference lists; past notifications are kept.', permission: 'notifications.event_types.manage', module: M, resource_type: 'notification_event_type', input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.admin.deprecateEventType(ctx, a.id) },
            // --- Logs ----------------------------------------------------------------------------------
            { name: 'notifications_deliveries_get', description: 'Get one delivery with the notification (title, body, link, recipient), template and digest used, rendered body and can_retry. Each call is audited.', permission: 'notifications.audit.read', module: M, resource_type: 'notification_delivery', sensitive: true, input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.log.delivery(ctx, a.id) },
            { name: 'notifications_events_list', description: 'Events the notification engine received, newest first: key, record, status RECEIVED | PROCESSING | PROCESSED | IGNORED | FAILED, notifications created, error. Filter by status, event_key, from / to; search.', permission: 'notifications.audit.read', module: M, resource_type: 'notification_event', sensitive: true, input: EventLogQuerySchema, handler: (ctx, a) => this.log.eventLog(ctx, a) },
            { name: 'notifications_digest_log_list', description: 'Digests across members, newest scheduled first: member, frequency, channel, status, item count, sent time, failure reason. Filter by status, membership_id, from / to. My own digests: notifications_digests_list.', permission: 'notifications.audit.read', module: M, resource_type: 'notification_digest', sensitive: true, input: DigestQuerySchema, handler: (ctx, a) => this.log.digests(ctx, a) },
            // --- Organization settings ----------------------------------------------------------------------
            { name: 'notifications_org_settings_get', description: 'Organization notification settings: enabled channels for members and the portal, sender identities, default level and digest timing, preview hiding, retries, retention, webhook events, and whether email / SMS / push providers are connected.', permission: 'notifications.settings.manage', module: M, resource_type: 'notification_org_settings', input: z.object({}), handler: (ctx) => this.admin.getSettings(ctx) },
            { name: 'notifications_org_settings_update', description: 'Change the organization notification settings; omitted fields keep their value (in-app always stays enabled). My own settings: notifications_preferences_manage_own.', permission: 'notifications.settings.manage', module: M, resource_type: 'notification_org_settings', input: UpdateOrgSettingsSchema, handler: (ctx, a) => this.admin.updateSettings(ctx, a) },
            // --- Templates ----------------------------------------------------------------------------------
            { name: 'notifications_templates_list', description: 'List the organization\'s notification templates, most recently updated first (filter by event_type_id, channel; search title and event key).', permission: 'notifications.templates.manage', module: M, resource_type: 'notification_template', input: TemplateQuerySchema, handler: (ctx, a) => this.admin.listTemplates(ctx, a) },
            { name: 'notifications_templates_preview', description: 'Render template text with sample data ({{variable}} placeholders; sample merges over built-in values) without saving or sending. Returns subject, title, body, html and missing_variables.', permission: 'notifications.templates.manage', module: M, resource_type: 'notification_template', input: PreviewTemplateSchema, handler: (ctx, a) => this.admin.previewTemplate(ctx, a) },
            { name: 'notifications_templates_get', description: 'Get one template with its event type (payload schema for variables) and up to 30 earlier versions.', permission: 'notifications.templates.manage', module: M, resource_type: 'notification_template', input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.admin.getTemplate(ctx, a.id) },
            { name: 'notifications_templates_create', description: 'Create the organization\'s template for one event type, channel and locale (null locale = fallback for every language); deliveries on that channel then use it.', permission: 'notifications.templates.manage', module: M, resource_type: 'notification_template', input: CreateTemplateSchema, handler: (ctx, a) => this.admin.createTemplate(ctx, a) },
            { name: 'notifications_templates_update', description: 'Save new content for a template; the previous content is kept as a version.', permission: 'notifications.templates.manage', module: M, resource_type: 'notification_template', input: UpdateTemplateSchema.extend({ id: z.string().uuid() }), handler: (ctx, { id, ...dto }) => this.admin.updateTemplate(ctx, id, dto) },
            { name: 'notifications_templates_version_restore', description: 'Copy an earlier version (version number from notifications_templates_get) back into the template, saved as a new version.', permission: 'notifications.templates.manage', module: M, resource_type: 'notification_template', input: z.object({ id: z.string().uuid(), version: z.number().int().min(1) }), handler: (ctx, a) => this.admin.restoreTemplateVersion(ctx, a.id, a.version) },
            { name: 'notifications_templates_delete', description: 'Permanently delete a template; deliveries fall back to the event\'s own title and text.', permission: 'notifications.templates.manage', module: M, resource_type: 'notification_template', sensitive: true, input: z.object({ id: z.string().uuid() }), handler: (ctx, a) => this.admin.deleteTemplate(ctx, a.id) },
        ]);
    }
}
