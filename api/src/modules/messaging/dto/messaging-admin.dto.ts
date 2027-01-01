import { z } from 'zod';
import { ChannelNotificationLevel, MessagingIntegrationKind, MessagingIntegrationStatus } from 'generated/prisma';

export const Flag = z.object({
    include_released: z.enum(['true', 'false']).optional().describe('Legal holds: `true` also returns released holds. Default: active holds only.'),
    active: z.enum(['true', 'false']).optional().describe('Restrictions: `false` returns all restrictions, including lifted and expired ones. Default: active only.'),
});

export const OverviewQuerySchema = z.object({ range: z.enum(['7d', '30d', '90d']).default('30d').describe('Period covered: the last 7, 30 (default) or 90 days.') });

export type OverviewQuery = z.infer<typeof OverviewQuerySchema>;

export const MessagingSettingsSchema = z.object({
    allow_delete_own_messages: z.boolean().describe('Members may delete their own messages.'),
    delete_own_time_limit_minutes: z.number().int().min(1).max(525_600).nullable().describe('Minutes after sending during which authors may delete their messages; `null` for any time.'),
    allow_admin_delete_messages: z.boolean().describe('Holders of `messaging.messages.delete_any` may delete other people\'s messages.'),
    edit_time_limit_minutes: z.number().int().min(1).max(525_600).nullable().describe('Minutes after sending during which messages can be edited; `null` for no limit.'),
    preserve_edit_history: z.boolean().describe('Keep the previous version of a message on every edit.'),
    show_deleted_placeholder: z.boolean().describe('Deleted messages stay in the conversation as a "This message was deleted" placeholder instead of disappearing.'),
    allowed_reactions: z.array(z.string().min(1).max(64)).max(100).describe('Emoji allowed as reactions (up to 100). Empty: all emoji.'),
    read_receipts_direct: z.boolean().describe('Show read receipts in direct messages.'),
    read_receipts_group: z.boolean().describe('Show read receipts in group conversations.'),
    read_receipts_customer: z.boolean().describe('Show read receipts in customer conversations.'),
    presence_visibility: z.enum(['everyone', 'members', 'nobody']).describe('Who can see presence: `everyone`, `members` or `nobody`.'),
    default_notification_level: z.nativeEnum(ChannelNotificationLevel).describe('Default channel notification level for new members.'),
    external_access_enabled: z.boolean().describe('External participants (customer portal users) may be added to channels at all.'),
    guest_access_enabled: z.boolean().describe('Guests may be invited to channels.'),
    guest_default_expiry_days: z.number().int().min(1).max(3650).nullable().describe('Default number of days guest access lasts; `null` for no expiry.'),
    broadcast_mention_policy: z.enum(['everyone', 'admins', 'owners']).describe('Who may notify everyone with `@channel`, `@here` and `@everyone` in channels: `everyone`, channel `admins` (and owners) or `owners`.'),
    announcement_policy: z.enum(['everyone', 'admins', 'owners']).describe('Who may create announcement channels and post announcements.'),
    auto_create_project_channels: z.boolean().describe('Create a channel automatically for new projects.'),
    voice_messages_enabled: z.boolean().describe('Voice messages can be sent.'),
    calls_enabled: z.boolean().describe('Huddles and calls can be started. When `false`, starting or joining a call answers `403` `calls_disabled`.'),
    call_provider: z.enum(['internal', 'google_meet', 'zoom', 'teams', 'custom']).nullable().describe('Default call provider: `internal` (built-in WebRTC), `google_meet`, `zoom`, `teams` or `custom`.'),
    file_policy: z.object({ max_file_size_bytes: z.number().int().min(1024).max(2_147_483_647).nullable().optional(), blocked_extensions: z.array(z.string().max(20)).max(100).optional() }).nullable().describe('Upload limits for files in messages: `max_file_size_bytes` and `blocked_extensions` (e.g. `exe`). `null` removes the policy.'),
    admin_private_message_access_enabled: z.boolean().describe('Administrators may access private messages and direct messages under policy.'),
    notification_previews_include_text: z.boolean().describe('Notification previews may include message text.'),
    /** 12 §56 — needs messaging.encryption.manage as well. */
    encryption_enabled: z.boolean().describe('End-to-end encrypted conversations may be created. Needs `messaging.encryption.manage`. Existing encrypted conversations stay readable when turned off.'),
    encryption_allowed_kinds: z.array(z.enum(['PRIVATE', 'PROJECT', 'DIRECT', 'GROUP_DIRECT'])).max(4).describe('Conversation kinds that may be encrypted. Needs `messaging.encryption.manage`.'),
}).partial();

export type MessagingSettingsInput = z.infer<typeof MessagingSettingsSchema>;

export const GuestQuerySchema = z.object({
    search: z.string().trim().max(100).optional().describe('Matches the guest\'s name, email and label (case-insensitive).'),
    expiring_days: z.coerce.number().int().min(1).max(365).optional().describe('Only memberships whose access ends within this many days (1–365), including already expired ones.'),
});

export type GuestQuery = z.infer<typeof GuestQuerySchema>;

export const UpdateGuestSchema = z.object({
    access_expires_at: z.string().datetime().nullable().meta({ description: 'When the guest\'s access to this channel ends (ISO 8601, UTC); `null` for no expiry. Required.', example: '2027-03-31T23:59:00Z' }),
    external_label: z.string().trim().max(120).nullable().optional().describe('Label shown next to the guest\'s name, e.g. their company (up to 120 characters); `null` clears it.'),
});

export type UpdateGuestInput = z.infer<typeof UpdateGuestSchema>;

export const INTEGRATION_KINDS = [MessagingIntegrationKind.INBOUND_WEBHOOK, MessagingIntegrationKind.BOT, MessagingIntegrationKind.CUSTOM] as const;

export const IntegrationSchema = z.object({
    kind: z.enum(INTEGRATION_KINDS).default(MessagingIntegrationKind.INBOUND_WEBHOOK).describe('`INBOUND_WEBHOOK` (default), `BOT` or `CUSTOM`.'),
    name: z.string().trim().min(1).max(120).describe('Name of the integration, unique in the organization (up to 120 characters).'),
    description: z.string().trim().max(500).nullable().optional().describe('What the integration posts (up to 500 characters).'),
    bot_display_name: z.string().trim().max(80).nullable().optional().describe('Name shown as the author of its messages. Defaults to `name`.'),
    default_channel_id: z.string().uuid().describe('Channel posts go to when no `channel_id` is given. Must be an active channel, not a direct message.'),
    allowed_channel_ids: z.array(z.string().uuid()).max(50).default([]).describe('Other channels a post may target with `channel_id` (up to 50).'),
    rate_limit_per_minute: z.number().int().min(1).max(600).nullable().optional().describe('Maximum posts per minute (1–600). Default 30.'),
    /** Require `X-Lq-Signature` (HMAC-SHA256 with the integration's signing secret) on every inbound post. */
    require_signature: z.boolean().optional().describe('Require an `X-Lq-Signature` HMAC-SHA256 header, made with the signing secret, on every inbound post. Default `false`.'),
});

export type IntegrationInput = z.infer<typeof IntegrationSchema>;

export const UpdateIntegrationSchema = IntegrationSchema.partial().extend({ status: z.enum([MessagingIntegrationStatus.ACTIVE, MessagingIntegrationStatus.DISABLED]).optional().describe('`DISABLED` refuses inbound posts; `ACTIVE` enables the integration again and clears its last error.') });

export type UpdateIntegrationInput = z.infer<typeof UpdateIntegrationSchema>;

export const InboundHookSchema = z.object({
    text: z.string().trim().min(1).max(8000).describe('Message text in Markdown (up to 8,000 characters).'),
    channel_id: z.string().uuid().optional().describe('Target channel: the default channel or one of the allowed channels. Defaults to the default channel.'),
    /** Provider event id for idempotency (retries post once). */
    event_id: z.string().max(200).optional().describe('Your event ID for idempotency: retries with the same ID post only once.'),
    source: z.string().max(60).optional().describe('Source label shown on the message. Defaults to the bot display name.'),
});

export type InboundHookInput = z.infer<typeof InboundHookSchema>;
