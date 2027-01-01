import { z } from 'zod';
import { boolish } from '@/shared/utils/pagination/pagination.utils';

export const MineQuerySchema = z.object({ archived: boolish.describe('`true` also returns archived channels you are still a member of. Default: active channels only.') });

export const DraftQuerySchema = z.object({ thread_root_message_id: z.string().uuid().optional().describe('Root message of the thread the draft belongs to. Omit for the draft of the channel itself (top level).') });

export const TypingSchema = z.object({ thread_root_id: z.string().uuid().nullish().describe('Root message of the thread you are typing in. Omit or `null` when typing at the channel top level.') });

export type TypingInput = z.infer<typeof TypingSchema>;

/** `connection_id`: the realtime stream (`realtime.ready`) of the tab that previews the channel. */
export const WatchSchema = z.object({ connection_id: z.string().uuid().describe('ID of your realtime connection, as received in the `realtime.ready` event of the stream. Must belong to you.') });

export type WatchInput = z.infer<typeof WatchSchema>;

export const ChannelSourcesQuerySchema = z.object({ search: z.string().max(100).optional().describe('Filters teams by name and projects by name or code (case-insensitive).') });

export type ChannelSourcesQuery = z.infer<typeof ChannelSourcesQuerySchema>;
