import { z } from 'zod';
import { ChannelKind, MessagingExportFormat, MessagingRetentionAction, MessagingRetentionScope } from 'generated/prisma';

export const RetentionPolicySchema = z
    .object({
        name: z.string().trim().min(1).max(120).describe('Name of the policy (up to 120 characters).'),
        scope: z.nativeEnum(MessagingRetentionScope).default(MessagingRetentionScope.ORGANIZATION).describe('What the policy covers: `ORGANIZATION` (default), `BRANCH`, `TEAM`, `CHANNEL_KIND` or `CHANNEL`. The most specific matching policy wins.'),
        branch_id: z.string().uuid().nullable().optional().describe('Required for `BRANCH` scope: the branch whose channels it covers.'),
        team_id: z.string().uuid().nullable().optional().describe('Required for `TEAM` scope: the team whose channels it covers.'),
        channel_kind: z.nativeEnum(ChannelKind).nullable().optional().describe('Required for `CHANNEL_KIND` scope: the kind of channel it covers, e.g. `DIRECT`.'),
        /** CHANNEL scope: channels that use this policy. */
        channel_ids: z.array(z.string().uuid()).max(200).optional().describe('For `CHANNEL` scope: the channels that use this policy (up to 200). On update, replaces the assigned channels.'),
        action: z.nativeEnum(MessagingRetentionAction).describe('`UNLIMITED`: keep forever. `DELETE`: erase messages older than `retention_days`. `ARCHIVE`: archive channels inactive for `retention_days`.'),
        retention_days: z.number().int().min(1).max(36500).nullable().optional().describe('Retention period in days (1–36,500). Required unless `action` is `UNLIMITED`.'),
        applies_to_attachments: z.boolean().optional().describe('`DELETE` also removes the files attached to deleted messages. Default `true`.'),
        applies_to_reactions: z.boolean().optional().describe('`DELETE` also removes reactions. Default `true`.'),
        applies_to_metadata: z.boolean().optional().describe('`DELETE` also clears message metadata. Default `false`.'),
        is_default: z.boolean().optional().describe('Wins over other policies of the same scope that match the same channel. Default `false`.'),
    })
    .superRefine((v, ctx) => {
        if (v.action !== MessagingRetentionAction.UNLIMITED && !v.retention_days) ctx.addIssue({ code: 'custom', path: ['retention_days'], message: 'Set the number of days' });
        if (v.scope === MessagingRetentionScope.BRANCH && !v.branch_id) ctx.addIssue({ code: 'custom', path: ['branch_id'], message: 'Pick a branch' });
        if (v.scope === MessagingRetentionScope.TEAM && !v.team_id) ctx.addIssue({ code: 'custom', path: ['team_id'], message: 'Pick a team' });
        if (v.scope === MessagingRetentionScope.CHANNEL_KIND && !v.channel_kind) ctx.addIssue({ code: 'custom', path: ['channel_kind'], message: 'Pick a channel kind' });
    });

export type RetentionPolicyInput = z.infer<typeof RetentionPolicySchema>;

export const LegalHoldSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Name of the hold, e.g. the matter it is for (up to 120 characters).'),
    reason: z.string().trim().min(1).max(2000).describe('Why the messages are preserved (up to 2,000 characters).'),
    channel_ids: z.array(z.string().uuid()).max(500).default([]).describe('Channels whose messages are preserved (up to 500).'),
    membership_ids: z.array(z.string().uuid()).max(500).default([]).describe('Members whose messages are preserved, in any channel (up to 500).'),
    date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().meta({ description: 'Only messages sent on or after this date (YYYY-MM-DD, UTC). Omit for no lower bound.', example: '2026-01-01' }),
    date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().meta({ description: 'Only messages sent on or before this date (YYYY-MM-DD, UTC, inclusive). Omit for no upper bound.', example: '2026-12-31' }),
}).refine((v) => v.channel_ids.length || v.membership_ids.length, { message: 'Hold at least one channel or person', path: ['channel_ids'] });

export type LegalHoldInput = z.infer<typeof LegalHoldSchema>;

export const ExportSchema = z.object({
    format: z.nativeEnum(MessagingExportFormat).default(MessagingExportFormat.JSON).describe('File format: `JSON` (default), `CSV` or `HTML`.'),
    channel_ids: z.array(z.string().uuid()).max(200).default([]).describe('Only these channels (up to 200). Empty: all channels.'),
    channel_kinds: z.array(z.nativeEnum(ChannelKind)).max(10).default([]).describe('Only channels of these kinds, e.g. `PUBLIC`, `DIRECT`. Empty: all kinds.'),
    membership_id: z.string().uuid().optional().describe('Only messages written by this member.'),
    date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'Only messages sent on or after this date (YYYY-MM-DD, UTC).', example: '2026-01-01' }),
    date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'Only messages sent on or before this date (YYYY-MM-DD, UTC, inclusive).', example: '2026-12-31' }),
    include_threads: z.boolean().default(true).describe('Include thread replies. Default `true`; `false` exports top-level messages only.'),
    include_reactions: z.boolean().default(false).describe('Include reactions. Default `false`.'),
    include_attachments_metadata: z.boolean().default(true).describe('Include attachment file names (not the files). Default `true`.'),
});

export type ExportInput = z.infer<typeof ExportSchema>;
