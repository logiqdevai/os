import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { MessageAttachmentKind, MessageVisibility, MessagingPresenceState, RecordEntityType } from 'generated/prisma';
import { z } from 'zod';
import { EncryptedDraftDto, EncryptedPayloadDto } from './encryption.dto';

/** 12 §11 — self-destruct timer bounds: one minute to one year. */
export const MIN_EXPIRE_SECONDS = 60;
export const MAX_EXPIRE_SECONDS = 366 * 24 * 3600;

export const MESSAGE_MAX_LENGTH = 40000;

export class MessageAttachmentInputDto {
    @ApiProperty({ description: 'Document ID returned by the file upload endpoint of this channel (UUID).' })
    @IsUUID()
    document_id: string;

    @ApiProperty({ description: 'File name shown in the message. For encrypted messages the server stores "Encrypted file" instead; the real name travels in the ciphertext.' })
    @IsString()
    @MaxLength(255)
    file_name: string;

    @ApiProperty({ required: false, description: 'MIME type of the file, e.g. `image/png`. Ignored for encrypted messages.' })
    @IsOptional()
    @IsString()
    @MaxLength(150)
    mime_type?: string;

    @ApiProperty({ required: false, description: 'File size in bytes.' })
    @IsOptional()
    @IsInt()
    @Min(0)
    size_bytes?: number;

    @ApiProperty({ enum: MessageAttachmentKind, required: false, description: 'How the file is displayed. Detected from the MIME type and file name when omitted.' })
    @IsOptional()
    @IsEnum(MessageAttachmentKind)
    kind?: MessageAttachmentKind;
}

/** 12 §24 — records that can be shared into a message as cards (the reader opens them with their own access). */
export const SHAREABLE_RECORD_TYPE_VALUES = [
    RecordEntityType.PROJECT, RecordEntityType.TASK,
    RecordEntityType.CRM_COMPANY, RecordEntityType.CRM_CONTACT, RecordEntityType.CRM_DEAL,
    RecordEntityType.TICKET,
    RecordEntityType.INVOICE, RecordEntityType.PROPOSAL, RecordEntityType.CONTRACT,
    RecordEntityType.WIKI_PAGE, RecordEntityType.WIKI_CHECKLIST, RecordEntityType.CUSTOM_FORM, RecordEntityType.WIKI_POLL,
] as const;
const SHAREABLE_HELP = 'PROJECT, TASK, CRM_COMPANY (customer), CRM_CONTACT, CRM_DEAL, TICKET, INVOICE, PROPOSAL, CONTRACT, WIKI_PAGE (Docs page), WIKI_CHECKLIST, CUSTOM_FORM or WIKI_POLL (Docs poll: readers vote on it in the message)';

export class RecordShareInputDto {
    @ApiProperty({ enum: SHAREABLE_RECORD_TYPE_VALUES, description: 'Type of the shared record: ' + SHAREABLE_HELP + '. You must be able to read the record.' })
    @IsIn(SHAREABLE_RECORD_TYPE_VALUES)
    entity_type: RecordEntityType;

    @ApiProperty({ description: 'ID of the shared record (UUID).' })
    @IsUUID()
    entity_id: string;
}

/**
 * Message body is Markdown. Mentions use the token `@[Display name](<membership uuid>)`; `@channel`, `@here` and `@everyone`
 * notify every member of the channel (subject to MessagingSettings.broadcast_mention_policy).
 */
@ApiSchema({ name: 'MessagingPostMessageDto' })
export class PostMessageDto {
    @ApiProperty({ example: 'Hi @[Anna Meyer](2b1d…) — the new homepage is up for review.', description: 'Message text in Markdown, up to 40,000 characters. Mention people with `@[Name](membership_id)`. May be empty when the message carries attachments or shared records, and must be empty for encrypted messages.' })
    @IsString()
    @MaxLength(MESSAGE_MAX_LENGTH)
    body: string;

    @ApiProperty({ required: false, description: 'Post as a reply in the thread of this top-level message (UUID). Replies cannot have replies.' })
    @IsOptional()
    @IsUUID()
    parent_message_id?: string;

    @ApiProperty({ required: false, description: 'Message being quoted (UUID). It must be in a channel you can read; an encrypted message can only be quoted in an encrypted message.' })
    @IsOptional()
    @IsUUID()
    quoted_message_id?: string;

    @ApiProperty({ required: false, description: 'Client-generated idempotency key, unique per channel. A retry with the same key returns the first message instead of posting again. Required for encrypted messages.' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    client_message_id?: string;

    @ApiProperty({ enum: MessageVisibility, required: false, default: 'INTERNAL', description: '`INTERNAL` (default) or `EXTERNAL` (meant for external participants of the channel).' })
    @IsOptional()
    @IsEnum(MessageVisibility)
    visibility?: MessageVisibility;

    @ApiProperty({ required: false, type: [MessageAttachmentInputDto], description: 'Files to attach (up to 10), uploaded to this channel first.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @ValidateNested({ each: true })
    @Type(() => MessageAttachmentInputDto)
    attachments?: MessageAttachmentInputDto[];

    @ApiProperty({ required: false, type: [RecordShareInputDto], description: 'Records to share as cards (up to 10): projects, tasks, CRM records, tickets, invoices, proposals, contracts, Docs pages, checklists, forms and polls. Readers open them with their own permissions. Not allowed on encrypted messages, where the references travel inside the ciphertext.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @ValidateNested({ each: true })
    @Type(() => RecordShareInputDto)
    record_shares?: RecordShareInputDto[];

    @ApiProperty({ required: false, type: EncryptedPayloadDto, description: 'End-to-end encrypted content. `body` must then be empty: the text, file names, file keys and shared records are all inside this ciphertext.' })
    @IsOptional()
    @ValidateNested()
    @Type(() => EncryptedPayloadDto)
    encrypted?: EncryptedPayloadDto;

    @ApiProperty({ required: false, type: [String], description: 'Encrypted messages only: membership IDs of the people mentioned in the text. The server cannot read the text, so the client names them for notifications.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(200)
    @IsUUID('all', { each: true })
    mentioned_membership_ids?: string[];

    @ApiProperty({ required: false, description: 'Encrypted messages only: `true` when the text notifies everyone (`@channel`, `@here`, `@everyone`).' })
    @IsOptional()
    @IsBoolean()
    mentions_channel?: boolean;

    @ApiProperty({ required: false, description: 'Send later at this time (ISO 8601), at least a minute and at most a year ahead. Needs `messaging.messages.schedule`.', example: '2027-01-15T09:00:00Z' })
    @IsOptional()
    @IsDateString()
    scheduled_for?: string;

    @ApiProperty({ required: false, description: 'Self-destruct this many seconds after the message is sent (60 seconds to 1 year). Needs `messaging.messages.self_destruct`.' })
    @IsOptional()
    @IsInt()
    @Min(MIN_EXPIRE_SECONDS)
    @Max(MAX_EXPIRE_SECONDS)
    expire_after_seconds?: number;

    @ApiProperty({ required: false, description: 'Self-destruct at this time (ISO 8601), instead of `expire_after_seconds`. At least a minute and at most a year after sending.' })
    @IsOptional()
    @IsDateString()
    expires_at?: string;
}

/** 12 §11 — move a scheduled message to another time (or now). */
export class RescheduleMessageDto {
    @ApiProperty({ description: 'New delivery time (ISO 8601), at most a year ahead. A time now or in the past sends the message immediately.', example: '2027-01-15T09:00:00Z' })
    @IsDateString()
    scheduled_for: string;
}

/** 12 §11 — change when my message self-destructs: a new timer (from now), a date and time, or `off`. */
export class SetMessageExpiryDto {
    @ApiProperty({ required: false, description: 'Disappear this many seconds from now (60 seconds to 1 year). For a scheduled message the timer starts when it is sent.' })
    @IsOptional()
    @IsInt()
    @Min(MIN_EXPIRE_SECONDS)
    @Max(MAX_EXPIRE_SECONDS)
    expire_after_seconds?: number;

    @ApiProperty({ required: false, description: 'Disappear at this time (ISO 8601), instead of `expire_after_seconds`.' })
    @IsOptional()
    @IsDateString()
    expires_at?: string;

    @ApiProperty({ required: false, description: '`true` removes the timer: the message no longer disappears.' })
    @IsOptional()
    @IsBoolean()
    off?: boolean;
}

/** 12 §11 — forward a message into other conversations. */
export class ForwardMessageDto {
    @ApiProperty({ type: [String], description: 'IDs of the conversations to forward to (1–10). You must be able to post in each; encrypted conversations cannot receive forwarded messages.' })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(10)
    @IsUUID('all', { each: true })
    channel_ids: string[];

    @ApiProperty({ required: false, description: 'Optional note, posted as a separate message right after the forwarded copy in each conversation.' })
    @IsOptional()
    @IsString()
    @MaxLength(MESSAGE_MAX_LENGTH)
    comment?: string;
}

/** 12 §22 — an edited file of the message (a snippet changed in place): the new file was uploaded to the channel first. */
export class ReplaceAttachmentDto {
    @ApiProperty({ description: 'ID of the message attachment to replace (UUID).' })
    @IsUUID()
    attachment_id: string;

    @ApiProperty({ description: 'Document ID of the new file (UUID), uploaded by you to this channel and not attached to any message yet.' })
    @IsUUID()
    document_id: string;

    @ApiProperty({ description: 'File name of the new version. Not stored for encrypted messages.' })
    @IsString()
    @MaxLength(255)
    file_name: string;

    @ApiProperty({ required: false, description: 'MIME type of the new version. Not stored for encrypted messages.' })
    @IsOptional()
    @IsString()
    @MaxLength(150)
    mime_type?: string;

    @ApiProperty({ required: false, description: 'Size of the new version in bytes.' })
    @IsOptional()
    @IsInt()
    @Min(0)
    size_bytes?: number;
}

export class EditMessageDto {
    @ApiProperty({ description: 'New text in Markdown. Empty for an encrypted message (the new text is in `encrypted`), or for a message that keeps only its files.' })
    @IsString()
    @MaxLength(MESSAGE_MAX_LENGTH)
    body: string;

    @ApiProperty({ required: false, type: [ReplaceAttachmentDto], description: 'Files of the message replaced by new versions, for example an edited snippet (up to 10). In an encrypted message the new file is encrypted and its key is in `encrypted`.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @ValidateNested({ each: true })
    @Type(() => ReplaceAttachmentDto)
    replace_attachments?: ReplaceAttachmentDto[];

    @ApiProperty({ required: false, type: EncryptedPayloadDto, description: 'Encrypted messages only: the new ciphertext, encrypted with the current conversation key.' })
    @IsOptional()
    @ValidateNested()
    @Type(() => EncryptedPayloadDto)
    encrypted?: EncryptedPayloadDto;

    @ApiProperty({ required: false, type: [String], description: 'Encrypted messages only: membership IDs of the people mentioned in the new text.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(200)
    @IsUUID('all', { each: true })
    mentioned_membership_ids?: string[];

    @ApiProperty({ required: false, description: 'Encrypted messages only: `true` when the new text notifies everyone.' })
    @IsOptional()
    @IsBoolean()
    mentions_channel?: boolean;
}

export class ReactionDto {
    @ApiProperty({ example: '👍', description: 'The emoji to add or remove, as a Unicode emoji or shortcode (up to 64 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(64)
    emoji: string;
}

export class MarkReadDto {
    @ApiProperty({ required: false, description: 'Last message you have read (UUID). Defaults to the newest top-level message of the channel.' })
    @IsOptional()
    @IsUUID()
    message_id?: string;
}

export class SaveDraftDto {
    @ApiProperty({ description: 'Draft text. An empty string (without `encrypted`) deletes the draft. Must be empty in encrypted conversations.' })
    @IsString()
    @MaxLength(MESSAGE_MAX_LENGTH)
    body: string;

    @ApiProperty({ required: false, description: 'Root message of the thread the draft belongs to (UUID). Omit for the channel top level.' })
    @IsOptional()
    @IsUUID()
    thread_root_message_id?: string;

    @ApiProperty({ required: false, type: EncryptedDraftDto, description: 'Draft of an encrypted message; `body` must then be empty.' })
    @IsOptional()
    @ValidateNested()
    @Type(() => EncryptedDraftDto)
    encrypted?: EncryptedDraftDto;
}

export class SaveMessageDto {
    @ApiProperty({ required: false, description: 'Private note for yourself, up to 500 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    note?: string;
}

export const PRESENCE_MANUAL_STATES = ['ACTIVE', 'AWAY', 'DO_NOT_DISTURB'] as const;

export class UpdatePresenceDto {
    @ApiProperty({ enum: PRESENCE_MANUAL_STATES, required: false, nullable: true, description: 'Manual presence state; `null` returns to automatic. Others see `OFFLINE` while you have no live connection.' })
    @IsOptional()
    @IsIn([...PRESENCE_MANUAL_STATES, null])
    manual_state?: Exclude<MessagingPresenceState, 'OFFLINE'> | null;

    @ApiProperty({ required: false, nullable: true, description: 'Custom status text, up to 100 characters; `null` or empty clears it.', example: 'In a workshop' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    status_text?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Emoji shown with the custom status; `null` or empty clears it.', example: '🎓' })
    @IsOptional()
    @IsString()
    @MaxLength(16)
    status_emoji?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'When the custom status text and emoji are cleared automatically (ISO 8601); `null` keeps them until changed.' })
    @IsOptional()
    @IsDateString()
    status_expires_at?: string | null;
}

/** Zod twin of PostMessageDto for MCP. */
export const PostMessageSchema = z.object({
    channel_id: z.string().uuid(),
    body: z.string().max(MESSAGE_MAX_LENGTH).describe('Message text. May be empty when record_shares are given.'),
    parent_message_id: z.string().uuid().optional(),
    client_message_id: z.string().max(100).optional(),
    record_shares: z.array(z.object({ entity_type: z.enum(SHAREABLE_RECORD_TYPE_VALUES), entity_id: z.string().uuid() })).max(10).optional()
        .describe(`Share records as cards (${SHAREABLE_HELP}). The sender must be able to read each one; readers open it with their own access. Find ids with the module's list/search tools.`),
    scheduled_for: z.string().datetime({ offset: true }).optional().describe('Send later (ISO time, at least a minute ahead). Needs messaging.messages.schedule.'),
    expire_after_seconds: z.number().int().min(MIN_EXPIRE_SECONDS).max(MAX_EXPIRE_SECONDS).optional().describe('Self-destruct this many seconds after sending. Needs messaging.messages.self_destruct.'),
    expires_at: z.string().datetime({ offset: true }).optional().describe('Self-destruct at this time (instead of expire_after_seconds).'),
});

/** Zod twins for MCP: forward and reschedule. */
export const ForwardMessageSchema = z.object({
    id: z.string().uuid(),
    channel_ids: z.array(z.string().uuid()).min(1).max(10),
    comment: z.string().max(MESSAGE_MAX_LENGTH).optional(),
});
/** 12 §22 — edit my message for MCP: new text and / or new content for its snippets (text file attachments). */
export const EditMessageSchema = z.object({
    id: z.string().uuid(),
    body: z.string().max(MESSAGE_MAX_LENGTH).optional().describe('New text (Markdown, mentions as @[Name](membership_id)). Leave out to keep the text.'),
    snippets: z
        .array(z.object({
            attachment_id: z.string().uuid().describe('Attachment id of the snippet (from the message attachments).'),
            content: z.string().max(512 * 1024).describe('Full new content of the snippet.'),
            file_name: z.string().max(255).optional().describe('New file name, e.g. "query.sql" (the extension sets the language). Leave out to keep it.'),
        }))
        .max(10)
        .optional(),
}).refine((v) => v.body !== undefined || !!v.snippets?.length, { message: 'Give a new body or snippets' });
export const RescheduleMessageSchema = z.object({ id: z.string().uuid(), scheduled_for: z.string().datetime({ offset: true }) });
/** Zod twin of MarkReadDto. */
export const MarkReadSchema = z.object({ message_id: z.string().uuid().optional().describe('Last message read. Default: the newest top-level message of the channel.') });
/** Zod twin of SaveDraftDto, plain text only (encrypted drafts are written by the members' clients). */
export const SaveDraftSchema = z.object({
    body: z.string().max(MESSAGE_MAX_LENGTH).describe('Draft text. An empty string deletes the draft. Not in end-to-end encrypted conversations.'),
    thread_root_message_id: z.string().uuid().optional().describe('Root message of the thread the draft belongs to. Omit for the channel top level.'),
});
/** Zod twin of SaveMessageDto. */
export const SaveMessageSchema = z.object({ note: z.string().max(500).optional().describe('Private note for myself (up to 500 characters).') });
/** Zod twin of UpdatePresenceDto. */
export const UpdatePresenceSchema = z.object({
    manual_state: z.enum(PRESENCE_MANUAL_STATES).nullable().optional().describe('ACTIVE, AWAY or DO_NOT_DISTURB; null returns to automatic.'),
    status_text: z.string().max(100).nullable().optional().describe('Custom status text; null or empty clears it.'),
    status_emoji: z.string().max(16).nullable().optional().describe('Emoji shown with the status; null or empty clears it.'),
    status_expires_at: z.string().datetime({ offset: true }).nullable().optional().describe('When the status text and emoji clear automatically; null keeps them.'),
});
export const SetMessageExpirySchema = z.object({
    id: z.string().uuid(),
    expire_after_seconds: z.number().int().min(MIN_EXPIRE_SECONDS).max(MAX_EXPIRE_SECONDS).optional().describe('Disappear this many seconds from now (scheduled: after it is sent).'),
    expires_at: z.string().datetime({ offset: true }).optional().describe('Disappear at this time instead.'),
    off: z.boolean().optional().describe('true: stop it from disappearing.'),
});
