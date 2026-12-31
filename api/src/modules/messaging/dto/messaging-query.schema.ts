import { z } from 'zod';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

/** Browse discoverable channels. */
export const BrowseChannelsQuerySchema = BaseListQuerySchema.extend({
    archived: boolish.describe('`true` lists archived channels instead of active ones.'),
});
export type BrowseChannelsQuery = z.infer<typeof BrowseChannelsQuerySchema>;

/** Cursor pagination over a channel's (or a thread's) messages. `before`/`after` are message ids. Results are oldest → newest. */
export const MessageListQuerySchema = z.object({
    before: z.string().uuid().optional().describe('Message ID: return messages older than this one.'),
    after: z.string().uuid().optional().describe('Message ID: return messages newer than this one.'),
    limit: z.coerce.number().int().min(1).max(100).optional().default(50).describe('Maximum number of messages (1–100, default 50).'),
});
export type MessageListQuery = z.infer<typeof MessageListQuerySchema>;

/** 12 §30 — what a message must contain (`has=`). */
export const MESSAGE_SEARCH_HAS = ['link', 'file', 'reaction', 'pin', 'record'] as const;

/**
 * 12 §30 — message search. Every filter narrows the result (AND); a list filter matches any of its values (OR).
 * Send `q` (at least two characters), at least one filter, or both.
 */
export const SearchMessagesQuerySchema = z.object({
    q: z.string().trim().max(200).optional().default('').describe([
        'Words to find (up to 200 characters). Every word must appear in the message text or in the name of one of its files (case-insensitive, also inside longer words: `channel` finds `/api/channel-formulas`).',
        '`"exact phrase"` in double quotes must appear as written; `-word` or `-"phrase"` excludes messages that contain it.',
        'Optional when at least one filter is set; otherwise at least two characters.',
    ].join(' ')),
    channel_ids: csv(z.string().uuid()).describe('In: comma-separated channel or conversation IDs. Only conversations you can read are searched.'),
    from: csv(z.string().uuid()).describe('From: comma-separated membership IDs of the authors.'),
    mentions: csv(z.string().uuid()).describe('Mentions: comma-separated membership IDs; the message mentions at least one of them by name (`@person`). Send your own membership ID for messages that mention you.'),
    conversation_type: z.enum(['channels', 'dms']).optional().describe('`channels` (public, private and project channels) or `dms` (direct and group messages).'),
    has: csv(z.enum(MESSAGE_SEARCH_HAS)).describe('Comma-separated: `link`, `file` (an attachment), `reaction`, `pin` (pinned) or `record` (a shared record). The message must have all of them.'),
    threads_only: boolish.describe('`true`: only thread replies and messages that started a thread.'),
    saved: boolish.describe('`true`: only messages you saved.'),
    after: z.coerce.date().optional().describe('Sent at or after this time (ISO 8601). For "on a day", send the start of that day in your time zone.'),
    before: z.coerce.date().optional().describe('Sent before this time (ISO 8601, exclusive).'),
    sort: z.enum(['newest', 'oldest']).optional().default('newest').describe('`newest` (default) or `oldest` first.'),
    page: z.coerce.number().int().min(1).optional().default(1).describe('Page number, starting at 1.'),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20).describe('Results per page (1–50, default 20).'),
});
export type SearchMessagesQuery = z.infer<typeof SearchMessagesQuerySchema>;

export const DirectoryQuerySchema = z.object({
    search: z.string().trim().max(100).optional().describe('Matches display name, first and last name, email and job title (case-insensitive).'),
    /** The Messages sidebar lists every member (direct messages), so the cap is high. */
    limit: z.coerce.number().int().min(1).max(500).optional().default(50).describe('Maximum number of members (1–500, default 50).'),
});
export type DirectoryQuery = z.infer<typeof DirectoryQuerySchema>;

export const InboxQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(100).optional().default(30).describe('Maximum number of items (1–100, default 30).'),
    unread: boolish.describe('`true` returns only unread items.'),
});
export type InboxQuery = z.infer<typeof InboxQuerySchema>;

export const PresenceQuerySchema = z.object({
    membership_ids: z.preprocess((v) => (typeof v === 'string' ? v.split(',').filter(Boolean) : v), z.array(z.string().uuid()).max(200)).optional().describe('Comma-separated membership IDs (up to 200). Omit to get everyone currently online.'),
});
export type PresenceQuery = z.infer<typeof PresenceQuerySchema>;
