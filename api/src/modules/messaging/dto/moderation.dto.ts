import { z } from 'zod';
import { ChannelRestrictionKind, MessageReportStatus } from 'generated/prisma';

export const REPORT_REASONS = ['spam', 'abuse', 'sensitive_data', 'off_topic', 'other'] as const;

export const ReportMessageSchema = z.object({
    reason: z.enum(REPORT_REASONS).describe('Why the message is reported: `spam`, `abuse`, `sensitive_data`, `off_topic` or `other`.'),
    details: z.string().trim().max(1000).optional().describe('Optional explanation for the moderators (up to 1,000 characters).'),
    /** 12 §56 — encrypted message: the text the reporter's browser decrypted and chose to share with moderators, with the sender's signature. */
    disclosed_plaintext: z.string().max(40_000).optional().describe('Encrypted messages only: the decrypted text you choose to share with the moderators.'),
    disclosed_signature: z.string().max(200).regex(/^[A-Za-z0-9+/]+={0,2}$/).optional().describe('Encrypted messages only: the sender\'s Ed25519 signature from the decrypted content (base64), so the server can verify the disclosed text.'),
});

export type ReportMessageInput = z.infer<typeof ReportMessageSchema>;

export const ReportQuerySchema = z.object({
    status: z.nativeEnum(MessageReportStatus).optional().describe('Only reports in this state. Default: `OPEN` and `UNDER_REVIEW`.'),
    channel_id: z.string().uuid().optional().describe('Only reports of messages in this channel.'),
    limit: z.coerce.number().int().min(1).max(100).default(50).describe('Maximum number of reports (1–100, default 50).'),
});

export type ReportQuery = z.infer<typeof ReportQuerySchema>;

export const DecideReportSchema = z.object({
    status: z.enum([MessageReportStatus.UNDER_REVIEW, MessageReportStatus.ACTIONED, MessageReportStatus.DISMISSED]).describe('New state: `UNDER_REVIEW` keeps the report open; `ACTIONED` and `DISMISSED` close it.'),
    /** hide = remove from view, content kept for audit; delete = content erased; mute / ban = restriction on the author in the channel. */
    action: z.enum(['none', 'hide', 'delete', 'mute', 'ban', 'warning']).default('none').describe('What to do: `none` (default), `warning`, `hide` (remove from view, content kept), `delete` (erase content), `mute` or `ban` the author in the channel. All but `none` and `warning` need status `ACTIONED`.'),
    reason: z.string().trim().max(500).optional().describe('Reason for the decision, stored with the moderation action and used as the restriction reason (up to 500 characters).'),
    resolution_note: z.string().trim().max(2000).optional().describe('Note stored on the report. Defaults to `reason`.'),
    restriction_hours: z.number().int().min(1).max(24 * 365).optional().describe('For `mute` and `ban`: duration in hours (1–8,760). Omit for an indefinite restriction.'),
});

export type DecideReportInput = z.infer<typeof DecideReportSchema>;

export const CreateRestrictionSchema = z.object({
    membership_id: z.string().uuid().describe('Membership ID of the member to restrict.'),
    channel_id: z.string().uuid().nullable().optional().describe('Channel the restriction applies to. Omit or `null` for all of messaging.'),
    kind: z.nativeEnum(ChannelRestrictionKind).describe('`MUTED`: cannot post. `BANNED`: cannot post and is removed from the channel (or all channels).'),
    reason: z.string().trim().max(500).optional().describe('Reason, shown to moderators (up to 500 characters).'),
    expires_at: z.string().datetime().nullable().optional().meta({ description: 'When the restriction ends (ISO 8601, UTC). Omit or `null` for indefinite.', example: '2027-01-15T09:00:00Z' }),
});

export type CreateRestrictionInput = z.infer<typeof CreateRestrictionSchema>;
