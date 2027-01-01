import { z } from 'zod';
import { ChannelCallKind } from 'generated/prisma';

export const StartCallSchema = z.object({
    kind: z.nativeEnum(ChannelCallKind).default(ChannelCallKind.HUDDLE).describe('`HUDDLE` (default, a lightweight audio room), `VOICE` or `VIDEO`.'),
    title: z.string().trim().max(120).optional().describe('Optional title, shown in the call and in the system message (up to 120 characters).'),
    /** External meeting link (Meet, Zoom, Teams …) when the organization uses one; media is not hosted by the platform. */
    meeting_url: z.string().url().max(500).optional().describe('Link to an external meeting (Google Meet, Zoom, Teams…). When set, media is not hosted by the platform.'),
});

export type StartCallInput = z.infer<typeof StartCallSchema>;

export const CallQuerySchema = z.object({
    status: z.enum(['active', 'recent']).default('active').describe('`active` (default): ringing or in progress. `recent`: calls that have finished.'),
    channel_id: z.string().uuid().optional().describe('Only calls in this channel or conversation.'),
    limit: z.coerce.number().int().min(1).max(100).default(30).describe('Maximum number of calls (1–100, default 30).'),
});

export type CallQuery = z.infer<typeof CallQuerySchema>;
