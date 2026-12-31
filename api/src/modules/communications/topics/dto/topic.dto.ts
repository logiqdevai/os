import { CommChannel, CommConsentStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

/** Preference-center topics (11 "Customer Communication", "Recipients"). One zod schema per body, shared by REST and MCP. */
export const CreateTopicSchema = z.object({
    name: z.string().trim().min(1).max(120).meta({ description: 'Topic name shown to recipients in the preference center.', example: 'Product updates' }),
    slug: z.string().trim().regex(/^[a-z0-9-]+$/, 'Use lower-case letters, digits and dashes').max(60).optional().meta({ description: 'Unique key of the topic (lower-case letters, digits and dashes). Generated from the name on creation when omitted.', example: 'product-updates' }),
    description: z.string().max(500).optional().nullable().describe('Short explanation shown under the topic in the preference center.'),
    channel: z.nativeEnum(CommChannel).optional().nullable().describe('Restrict the topic to one channel; `null` or omitted for both. The preference center shows only topics for the channel of the message it was opened from.'),
    default_opt_in: z.boolean().optional().describe('Whether contacts who never made a choice count as subscribed. Defaults to `false`: only contacts who opted in receive campaigns of the topic.'),
    sort_order: z.number().int().min(0).max(1000).optional().describe('Position in lists and in the preference center, lowest first. Defaults to 0.'),
});
export type CreateTopicInput = z.infer<typeof CreateTopicSchema>;

export const UpdateTopicSchema = CreateTopicSchema.partial();
export type UpdateTopicInput = z.infer<typeof UpdateTopicSchema>;

export const TopicQuerySchema = BaseListQuerySchema.extend({
    archived: boolish.describe('`true` returns only archived topics; otherwise only active topics are returned.'),
    channel: z.nativeEnum(CommChannel).optional().describe('Only topics for this channel, plus topics for both channels.'),
});
export type TopicQuery = z.infer<typeof TopicQuerySchema>;

export const SetSubscriptionsSchema = z.object({
    subscriptions: z.array(z.object({
        topic_id: z.string().uuid().describe('Topic to set (UUID).'),
        status: z.nativeEnum(CommConsentStatus).describe('`OPTED_IN` subscribes the contact. Any other status is stored as sent and counts as not subscribed, even for topics that are opt-in by default.'),
    })).min(1).max(100).describe('Topic choices to save, 1 to 100. Topics not listed keep their current state.'),
});
export type SetSubscriptionsInput = z.infer<typeof SetSubscriptionsSchema>;
