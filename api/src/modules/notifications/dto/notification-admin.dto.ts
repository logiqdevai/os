import {
    ModuleKey, NotificationCategory, NotificationChannel, NotificationCoalesceKey, NotificationDeliveryMode, NotificationDeliveryRuleKind, NotificationDeliveryStatus,
    NotificationDigestFrequency, NotificationDigestStatus, NotificationEventStatus, NotificationLevel, NotificationPriority, NotificationSkipReason,
} from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

/**
 * 14 admin (event catalog, templates, organization defaults, delivery rules, delivery log, organization settings).
 * Bodies are validated with these zod schemas on REST (ZodBodyPipe) and MCP alike.
 */

const csvOf = <T extends z.ZodTypeAny>(item: T) => z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(item)).optional();
const bool = z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean()).optional();
const channels = z.array(z.nativeEnum(NotificationChannel)).max(5);

// ---------------------------------------------------------------- event catalog

export const EventTypeQuerySchema = BaseListQuerySchema.extend({
    limit: z.coerce.number().int().min(1).max(200).optional().default(50).describe('Page size (1–200, default 50).'),
    module: z.nativeEnum(ModuleKey).optional().describe('Only event types of this module.'),
    category: z.nativeEnum(NotificationCategory).optional().describe('Only event types of this category.'),
    scope: z.enum(['platform', 'organization']).optional().describe('`platform` for built-in event types, `organization` for your own.'),
    mandatory: bool.describe('`true` for event types that are mandatory, by platform default or organization default; `false` for the rest.'),
    active: bool.describe('`true` for active event types only, `false` for deprecated or inactive ones.'),
});
export type EventTypeQuery = z.infer<typeof EventTypeQuerySchema>;

export const CreateEventTypeSchema = z.object({
    key: z.string().trim().regex(/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/, 'lowercase, dot-separated, e.g. agency.client_review_due').max(120).meta({ description: 'Unique event key: lowercase, dot-separated segments. Cannot be changed later.', example: 'agency.client_review_due' }),
    module: z.nativeEnum(ModuleKey).describe('Module the event belongs to. Cannot be changed later.'),
    name: z.string().trim().min(1).max(120).meta({ description: 'Display name shown in preference lists.', example: 'Client review due' }),
    description: z.string().trim().max(1000).nullable().optional().describe('What the event means, shown to members choosing their preferences.'),
    category: z.nativeEnum(NotificationCategory).optional().describe('Category used for inbox filters.'),
    priority: z.nativeEnum(NotificationPriority).optional().describe('Default priority of notifications of this event.'),
    default_channels: channels.optional().describe('Channels used when neither the member nor the organization chose otherwise. Default in-app only.'),
    forced_channels: channels.optional().describe('Channels always used when the event is mandatory.'),
    mandatory_by_default: z.boolean().optional().describe('Make the event mandatory: members cannot turn it off.'),
    customer_visible: z.boolean().optional().describe('Whether customer portal users can receive this event.'),
    supports_digest: z.boolean().optional().describe('Whether the event can be batched into digests.'),
    can_coalesce: z.boolean().optional().describe('Whether repeated events can be folded into one unread notification.'),
    coalesce_window_seconds: z.number().int().min(10).max(86_400).nullable().optional().describe('Window for folding repeated events, in seconds (10–86400).'),
    default_expiry_minutes: z.number().int().min(1).max(525_600).nullable().optional().describe('Minutes after which notifications of this event expire and leave the inbox (up to one year). `null` never expires.'),
    available_actions: z.array(z.string().trim().max(40)).max(10).optional().describe('Keys of the inline actions notifications of this event offer (up to 10).'),
    is_active: z.boolean().optional().describe('Inactive event types are hidden from preference lists.'),
});
export type CreateEventTypeInput = z.infer<typeof CreateEventTypeSchema>;
export const UpdateEventTypeSchema = CreateEventTypeSchema.omit({ key: true, module: true }).partial();
export type UpdateEventTypeInput = z.infer<typeof UpdateEventTypeSchema>;

// ---------------------------------------------------------------- templates

export const TemplateQuerySchema = BaseListQuerySchema.extend({
    limit: z.coerce.number().int().min(1).max(200).optional().default(50).describe('Page size (1–200, default 50).'),
    event_type_id: z.string().uuid().optional().describe('Only templates of this event type.'),
    channel: z.nativeEnum(NotificationChannel).optional().describe('Only templates of this channel.'),
});
export type TemplateQuery = z.infer<typeof TemplateQuerySchema>;

const templateFields = {
    subject: z.string().max(250).nullable().optional().meta({ description: 'Email subject. Supports `{{variable}}` placeholders.', example: 'Review due: {{entity_label}}' }),
    title: z.string().trim().min(1).max(300).describe('Notification title. Supports `{{variable}}` placeholders.'),
    body: z.string().max(10_000).describe('Plain-text body. Supports `{{variable}}` placeholders.'),
    html_body: z.string().max(100_000).nullable().optional().describe('Custom email HTML. When omitted, the body is placed in the standard email layout.'),
    cta_label: z.string().max(60).nullable().optional().meta({ description: 'Label of the call-to-action button.', example: 'Open review' }),
    cta_url: z.string().max(500).nullable().optional().describe('Link of the call-to-action button. Defaults to the notification link.'),
    is_active: z.boolean().optional().describe('Inactive templates are ignored; the event\'s own title and text are used.'),
};
export const CreateTemplateSchema = z.object({
    event_type_id: z.string().uuid().describe('Event type the template is for.'),
    channel: z.nativeEnum(NotificationChannel).describe('Channel the template is for.'),
    locale: z.string().trim().regex(/^[a-z]{2}(-[A-Z]{2})?$/, 'e.g. en or el').nullable().optional().meta({ description: 'Language of the template, matched against the recipient\'s language. `null` is the fallback for every language.', example: 'en' }),
    ...templateFields,
});
export type CreateTemplateInput = z.infer<typeof CreateTemplateSchema>;
export const UpdateTemplateSchema = z.object(templateFields).partial();
export type UpdateTemplateInput = z.infer<typeof UpdateTemplateSchema>;
export const PreviewTemplateSchema = z.object({
    subject: z.string().max(250).nullable().optional().describe('Email subject to render.'),
    title: z.string().max(300).describe('Title to render.'),
    body: z.string().max(10_000).describe('Body to render.'),
    cta_label: z.string().max(60).nullable().optional().describe('Call-to-action label to render.'),
    sample: z.record(z.string(), z.unknown()).optional().meta({ description: 'Values for the placeholders, merged over the built-in sample values. Nested objects are reached with dots, e.g. `{{deal.name}}`.', example: { entity_label: 'Acme website redesign' } }),
});
export type PreviewTemplateInput = z.infer<typeof PreviewTemplateSchema>;

// ---------------------------------------------------------------- organization defaults

export const SetOrgDefaultSchema = z.object({
    module: z.nativeEnum(ModuleKey).nullable().optional().describe('Module the default applies to. Set this or `event_type_id`, not both.'),
    event_type_id: z.string().uuid().nullable().optional().describe('Event type the default applies to. Set this or `module`, not both.'),
    enabled: z.boolean().describe('Whether members receive these notifications by default.'),
    channels: channels.describe('Default channels for members. In-app is always added.'),
    portal_channels: channels.optional().describe('Default channels for customer portal users.'),
    delivery_mode: z.nativeEnum(NotificationDeliveryMode).optional().describe('`IMMEDIATE`, `DIGEST` or `OFF`.'),
    digest_frequency: z.nativeEnum(NotificationDigestFrequency).optional().describe('Digest frequency when batched.'),
    is_mandatory: z.boolean().optional().describe('Make the event (or every event of the module) mandatory for members.'),
}).refine((v) => !!v.module !== !!v.event_type_id, { message: 'Set exactly one of module or event_type_id', path: ['module'] });
export type SetOrgDefaultInput = z.infer<typeof SetOrgDefaultSchema>;

// ---------------------------------------------------------------- delivery rules

const ruleBase = z.object({
    name: z.string().trim().min(1).max(120).meta({ description: 'Display name of the rule.', example: 'Throttle task reminders' }),
    kind: z.nativeEnum(NotificationDeliveryRuleKind).describe('`SUPPRESS`, `DEDUPLICATE`, `THROTTLE` or `COALESCE`.'),
    event_type_id: z.string().uuid().nullable().optional().describe('Limit the rule to one event type. Set this or `module`, or neither for every event.'),
    module: z.nativeEnum(ModuleKey).nullable().optional().describe('Limit the rule to one module\'s events.'),
    channel: z.nativeEnum(NotificationChannel).nullable().optional().describe('Limit the rule to one channel. `null` applies to every channel.'),
    window_seconds: z.number().int().min(10).max(7 * 86_400).nullable().optional().describe('Time window in seconds (10 seconds to 7 days). Required for every kind except `SUPPRESS`.'),
    max_per_window: z.number().int().min(1).max(1000).nullable().optional().describe('For `THROTTLE` (required): notifications allowed per recipient within the window.'),
    coalesce_key: z.nativeEnum(NotificationCoalesceKey).nullable().optional().describe('For `COALESCE`: what makes two notifications the same, e.g. the same record.'),
    conditions: z.record(z.string(), z.string()).nullable().optional().meta({ description: 'Extra conditions, all of which must match: `actor` (`none` for system events, `member` for events caused by a member) and `entity_type`. Unknown keys never match.', example: { actor: 'none' } }),
    priority: z.number().int().min(0).max(1000).optional().describe('Evaluation order: lower numbers run first (0–1000).'),
    is_active: z.boolean().optional().describe('Inactive rules are not applied.'),
});
type RuleInput = Partial<z.infer<typeof ruleBase>>;
const ruleChecks = (s: typeof ruleBase) => s
    .refine((v: RuleInput) => !(v.event_type_id && v.module), { message: 'Choose an event type or a module, not both', path: ['module'] })
    .refine((v: RuleInput) => v.kind === 'SUPPRESS' || !!v.window_seconds, { message: 'Set a window for this kind of rule', path: ['window_seconds'] })
    .refine((v: RuleInput) => v.kind !== 'THROTTLE' || !!v.max_per_window, { message: 'Set the maximum per window', path: ['max_per_window'] });
export const CreateDeliveryRuleSchema = ruleChecks(ruleBase);
export type CreateDeliveryRuleInput = z.infer<typeof ruleBase>;
export const UpdateDeliveryRuleSchema = ruleBase.partial();
export type UpdateDeliveryRuleInput = z.infer<typeof UpdateDeliveryRuleSchema>;

// ---------------------------------------------------------------- delivery log

const range = {
    from: z.string().optional().meta({ description: 'Start of the range: a date (`YYYY-MM-DD`, from 00:00 UTC) or an ISO 8601 time.', example: '2026-12-01' }),
    to: z.string().optional().meta({ description: 'End of the range: a date (`YYYY-MM-DD`, through 23:59 UTC) or an ISO 8601 time.', example: '2026-12-31' }),
};
export const DeliveryQuerySchema = BaseListQuerySchema.extend({
    status: csvOf(z.nativeEnum(NotificationDeliveryStatus)).meta({ description: 'Only deliveries in these statuses, comma-separated.', example: 'FAILED,SKIPPED' }),
    channel: z.nativeEnum(NotificationChannel).optional().describe('Only deliveries on this channel.'),
    skip_reason: z.nativeEnum(NotificationSkipReason).optional().describe('Only skipped deliveries with this reason.'),
    event_key: z.string().max(120).optional().describe('Only deliveries of this event key (exact match).'),
    membership_id: z.string().uuid().optional().describe('Only deliveries to this member.'),
    ...range,
});
export type DeliveryQuery = z.infer<typeof DeliveryQuerySchema>;
export const EventLogQuerySchema = BaseListQuerySchema.extend({ status: z.nativeEnum(NotificationEventStatus).optional().describe('Only events in this status.'), event_key: z.string().max(120).optional().describe('Only events with this key (exact match).'), ...range });
export type EventLogQuery = z.infer<typeof EventLogQuerySchema>;
export const DigestQuerySchema = BaseListQuerySchema.extend({ status: z.nativeEnum(NotificationDigestStatus).optional().describe('Only digests in this status.'), membership_id: z.string().uuid().optional().describe('Only digests of this member.'), ...range });
export type DigestQuery = z.infer<typeof DigestQuerySchema>;

// ---------------------------------------------------------------- organization settings

export const UpdateOrgSettingsSchema = z.object({
    enabled_channels: channels.optional().describe('Channels the organization uses for members. In-app is always kept.'),
    portal_enabled_channels: channels.optional().describe('Channels used for customer portal users.'),
    email_sender_identity_id: z.string().uuid().nullable().optional().describe('Email sender identity used for notification emails. `null` clears it.'),
    sms_sender_identity_id: z.string().uuid().nullable().optional().describe('SMS sender identity used for notification texts. `null` clears it.'),
    default_level: z.nativeEnum(NotificationLevel).optional().describe('Notification level for members who have not chosen one.'),
    default_digest_frequency: z.nativeEnum(NotificationDigestFrequency).optional().describe('Digest frequency for members who have not chosen one.'),
    default_digest_hour: z.number().int().min(0).max(23).optional().describe('Default hour of day digests are sent (0–23).'),
    default_digest_weekday: z.number().int().min(0).max(6).optional().describe('Default day weekly digests are sent: 0 = Sunday … 6 = Saturday.'),
    hide_previews_by_default: z.boolean().optional().describe('Hide notification content in email, SMS and push for members who have not chosen otherwise.'),
    max_delivery_attempts: z.number().int().min(1).max(10).optional().describe('Attempts per email, SMS or push delivery before it is marked failed (1–10).'),
    retry_backoff_seconds: z.number().int().min(10).max(3600).optional().describe('Delay before retrying a failed delivery, in seconds (10–3600).'),
    retention_days: z.number().int().min(7).max(3650).nullable().optional().describe('Days notifications and deliveries are kept (7–3650). `null` keeps them indefinitely.'),
    webhook_events_enabled: z.boolean().optional().describe('Publish notification events such as `notification.read` for outbound webhooks.'),
});
export type UpdateOrgSettingsInput = z.infer<typeof UpdateOrgSettingsSchema>;
