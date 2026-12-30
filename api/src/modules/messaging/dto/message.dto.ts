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
    @ApiProperty({ description: '17 Document id of the uploaded file.' })
    @IsUUID()
    document_id: string;

    @ApiProperty()
    @IsString()
    @MaxLength(255)
    file_name: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(150)
    mime_type?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsInt()
    @Min(0)
    size_bytes?: number;

    @ApiProperty({ enum: MessageAttachmentKind, required: false })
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
    @ApiProperty({ enum: SHAREABLE_RECORD_TYPE_VALUES, description: SHAREABLE_HELP })
    @IsIn(SHAREABLE_RECORD_TYPE_VALUES)
    entity_type: RecordEntityType;

    @ApiProperty()
    @IsUUID()
    entity_id: string;
}

/**
 * Message body is Markdown. Mentions use the token `@[Display name](<membership uuid>)`; `@channel`, `@here` and `@everyone`
 * notify every member of the channel (subject to MessagingSettings.broadcast_mention_policy).
 */
@ApiSchema({ name: 'MessagingPostMessageDto' })
export class PostMessageDto {
    @ApiProperty({ example: 'Hi @[Anna Meyer](2b1d…) — the new homepage is up for review.', description: 'May be empty when the message carries attachments.' })
    @IsString()
    @MaxLength(MESSAGE_MAX_LENGTH)
    body: string;

    @ApiProperty({ required: false, description: 'Reply in the thread of this root message.' })
    @IsOptional()
    @IsUUID()
    parent_message_id?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    quoted_message_id?: string;

    @ApiProperty({ required: false, description: 'Client-generated idempotency key; a retry with the same key returns the first message.' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    client_message_id?: string;

    @ApiProperty({ enum: MessageVisibility, required: false })
    @IsOptional()
    @IsEnum(MessageVisibility)
    visibility?: MessageVisibility;

    @ApiProperty({ required: false, type: [MessageAttachmentInputDto] })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @ValidateNested({ each: true })
    @Type(() => MessageAttachmentInputDto)
    attachments?: MessageAttachmentInputDto[];

    @ApiProperty({ required: false, type: [RecordShareInputDto], description: '12 §24 — share Docs pages, checklists or forms. Readers open them with their own permissions. Not for encrypted messages: there the references travel inside the ciphertext.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @ValidateNested({ each: true })
    @Type(() => RecordShareInputDto)
    record_shares?: RecordShareInputDto[];

    @ApiProperty({ required: false, type: EncryptedPayloadDto, description: '12 §56 — end-to-end encrypted message: `body` must be empty and the content (text, file names and keys) is in this ciphertext.' })
    @IsOptional()
    @ValidateNested()
    @Type(() => EncryptedPayloadDto)
    encrypted?: EncryptedPayloadDto;

    @ApiProperty({ required: false, type: [String], description: 'Encrypted messages only: people mentioned (the server cannot read the text, so the browser names them for notifications).' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(200)
    @IsUUID('all', { each: true })
    mentioned_membership_ids?: string[];

    @ApiProperty({ required: false, description: 'Encrypted messages only: the text notifies everyone (@channel / @here / @everyone).' })
    @IsOptional()
    @IsBoolean()
    mentions_channel?: boolean;

    @ApiProperty({ required: false, description: '12 §11 — send later (ISO time, at least a minute ahead, at most a year). Needs messaging.messages.schedule.' })
    @IsOptional()
    @IsDateString()
    scheduled_for?: string;

    @ApiProperty({ required: false, description: '12 §11 — self-destruct this many seconds after it is sent (60 s to 1 year). Needs messaging.messages.self_destruct.' })
    @IsOptional()
    @IsInt()
    @Min(MIN_EXPIRE_SECONDS)
    @Max(MAX_EXPIRE_SECONDS)
    expire_after_seconds?: number;

    @ApiProperty({ required: false, description: '12 §11 — self-destruct at this time (ISO), instead of expire_after_seconds.' })
    @IsOptional()
    @IsDateString()
    expires_at?: string;
}

/** 12 §11 — move a scheduled message to another time (or now). */
export class RescheduleMessageDto {
    @ApiProperty({ description: 'New delivery time (ISO). A time in the past sends it now.' })
    @IsDateString()
    scheduled_for: string;
}

/** 12 §11 — change when my message self-destructs: a new timer (from now), a date and time, or `off`. */
export class SetMessageExpiryDto {
    @ApiProperty({ required: false, description: 'Disappear this many seconds from now (1 minute to 1 year). For a scheduled message: after it is sent.' })
    @IsOptional()
    @IsInt()
    @Min(MIN_EXPIRE_SECONDS)
    @Max(MAX_EXPIRE_SECONDS)
    expire_after_seconds?: number;

    @ApiProperty({ required: false, description: 'Disappear at this time (ISO), instead of expire_after_seconds.' })
    @IsOptional()
    @IsDateString()
    expires_at?: string;

    @ApiProperty({ required: false, description: 'true: the message no longer disappears.' })
    @IsOptional()
    @IsBoolean()
    off?: boolean;
}

/** 12 §11 — forward a message into other conversations. */
export class ForwardMessageDto {
    @ApiProperty({ type: [String], description: 'Conversations to forward to (1–10). Encrypted conversations cannot receive forwarded messages.' })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(10)
    @IsUUID('all', { each: true })
    channel_ids: string[];

    @ApiProperty({ required: false, description: 'Optional note, posted right after the forwarded message.' })
    @IsOptional()
    @IsString()
    @MaxLength(MESSAGE_MAX_LENGTH)
    comment?: string;
}

/** 12 §22 — an edited file of the message (a snippet changed in place): the new file was uploaded to the channel first. */
export class ReplaceAttachmentDto {
    @ApiProperty({ description: 'Attachment of this message to replace.' })
    @IsUUID()
    attachment_id: string;

    @ApiProperty({ description: '17 Document id of the new file (POST /messaging/channels/:id/attachments).' })
    @IsUUID()
    document_id: string;

    @ApiProperty()
    @IsString()
    @MaxLength(255)
    file_name: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(150)
    mime_type?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsInt()
    @Min(0)
    size_bytes?: number;
}

export class EditMessageDto {
    @ApiProperty({ description: 'New text; empty for an encrypted message (the new text is in `encrypted`), or for a message that keeps only its files.' })
    @IsString()
    @MaxLength(MESSAGE_MAX_LENGTH)
    body: string;

    @ApiProperty({ required: false, type: [ReplaceAttachmentDto], description: 'Files of the message replaced by new versions (an edited snippet). In an encrypted message the new file is encrypted and its key is in `encrypted`.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @ValidateNested({ each: true })
    @Type(() => ReplaceAttachmentDto)
    replace_attachments?: ReplaceAttachmentDto[];

    @ApiProperty({ required: false, type: EncryptedPayloadDto })
    @IsOptional()
    @ValidateNested()
    @Type(() => EncryptedPayloadDto)
    encrypted?: EncryptedPayloadDto;

    @ApiProperty({ required: false, type: [String] })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(200)
    @IsUUID('all', { each: true })
    mentioned_membership_ids?: string[];

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    mentions_channel?: boolean;
}

export class ReactionDto {
    @ApiProperty({ example: '👍' })
    @IsString()
    @MinLength(1)
    @MaxLength(64)
    emoji: string;
}

export class MarkReadDto {
    @ApiProperty({ required: false, description: 'Last message read; defaults to the newest message of the channel.' })
    @IsOptional()
    @IsUUID()
    message_id?: string;
}

export class SaveDraftDto {
    @ApiProperty()
    @IsString()
    @MaxLength(MESSAGE_MAX_LENGTH)
    body: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    thread_root_message_id?: string;

    @ApiProperty({ required: false, type: EncryptedDraftDto, description: '12 §56 — draft of an encrypted message (body empty).' })
    @IsOptional()
    @ValidateNested()
    @Type(() => EncryptedDraftDto)
    encrypted?: EncryptedDraftDto;
}

export class SaveMessageDto {
    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    note?: string;
}

export const PRESENCE_MANUAL_STATES = ['ACTIVE', 'AWAY', 'DO_NOT_DISTURB'] as const;

export class UpdatePresenceDto {
    @ApiProperty({ enum: PRESENCE_MANUAL_STATES, required: false, nullable: true, description: 'Manual override; null returns to automatic.' })
    @IsOptional()
    @IsIn([...PRESENCE_MANUAL_STATES, null])
    manual_state?: Exclude<MessagingPresenceState, 'OFFLINE'> | null;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    status_text?: string | null;

    @ApiProperty({ required: false, nullable: true })
    @IsOptional()
    @IsString()
    @MaxLength(16)
    status_emoji?: string | null;

    @ApiProperty({ required: false, nullable: true })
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
export const SetMessageExpirySchema = z.object({
    id: z.string().uuid(),
    expire_after_seconds: z.number().int().min(MIN_EXPIRE_SECONDS).max(MAX_EXPIRE_SECONDS).optional().describe('Disappear this many seconds from now (scheduled: after it is sent).'),
    expires_at: z.string().datetime({ offset: true }).optional().describe('Disappear at this time instead.'),
    off: z.boolean().optional().describe('true: stop it from disappearing.'),
});
