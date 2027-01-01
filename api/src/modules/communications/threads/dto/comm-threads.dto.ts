import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';
import { CommChannel } from 'generated/prisma';

export const ThreadReplySchema = z.object({
    subject: z.string().max(300).optional().describe('Email subject of the follow-up. Defaults to "Re: " plus the thread subject. Ignored for SMS.'),
    body_html: z.string().max(500_000).optional().describe('HTML body of the follow-up (email only), with optional `{{variables}}`.'),
    body_text: z.string().max(100_000).optional().describe('Plain-text body: the SMS text, or the text version of an email. Generated from `body_html` when omitted.'),
    sender_identity_id: z.string().uuid().optional().describe('Sender identity to send from (UUID). Defaults to the default verified sender of the channel.'),
});

export type ThreadReplyInput = z.infer<typeof ThreadReplySchema>;

export const ThreadQuerySchema = BaseListQuerySchema.extend({
    channel: z.nativeEnum(CommChannel).optional().describe('Only threads of this channel.'),
    contact_id: z.string().uuid().optional().describe('Only threads with this CRM contact (UUID).'),
    company_id: z.string().uuid().optional().describe('Only threads linked to this CRM company (UUID).'),
    project_id: z.string().uuid().optional().describe('Only threads linked to this project (UUID).'),
    archived: boolish.describe('`true` returns only archived threads; otherwise only active threads are returned.'),
});

export type ThreadQuery = z.infer<typeof ThreadQuerySchema>;
