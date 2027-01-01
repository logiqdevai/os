import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { z } from 'zod';

export const NOTE_ENTITY_TYPES = ['CRM_COMPANY', 'CRM_CONTACT', 'CRM_LEAD', 'CRM_DEAL'] as const;
export type NoteEntityType = (typeof NOTE_ENTITY_TYPES)[number];

export class CreateNoteDto {
    @ApiProperty({ enum: NOTE_ENTITY_TYPES, description: 'Type of the record the note is on.' }) @IsIn(NOTE_ENTITY_TYPES) entity_type: NoteEntityType;
    @ApiProperty({ description: 'ID of the company, contact, lead or deal.' }) @IsUUID() entity_id: string;
    @ApiProperty({ description: 'Note text in Markdown, up to 20,000 characters.' }) @IsString() @MinLength(1) @MaxLength(20000) body: string;
    @ApiProperty({ required: false, description: 'When `true`, only the author and holders of `crm.notes.private.read` can see the note. Private notes do not appear in the activity feed. Default `false`.' }) @IsOptional() @IsBoolean() is_private?: boolean;
    @ApiProperty({ required: false, description: 'Pinned notes are listed first. Default `false`.' }) @IsOptional() @IsBoolean() pinned?: boolean;
    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of teammates mentioned in the note; they are notified.' }) @IsOptional() @IsArray() @IsUUID('4', { each: true }) mentions?: string[];
}

export class UpdateNoteDto {
    @ApiProperty({ required: false, description: 'New note text in Markdown. The previous text is kept in the edit history.' }) @IsOptional() @IsString() @MinLength(1) @MaxLength(20000) body?: string;
    @ApiProperty({ required: false, description: 'Make the note private (`true`) or visible to everyone who can see the record (`false`).' }) @IsOptional() @IsBoolean() is_private?: boolean;
    @ApiProperty({ required: false, description: 'Pin or unpin the note.' }) @IsOptional() @IsBoolean() pinned?: boolean;
    @ApiProperty({ required: false, type: [String], description: 'Full list of mentioned membership IDs. Only newly added mentions are notified.' }) @IsOptional() @IsArray() @IsUUID('4', { each: true }) mentions?: string[];
}

export const NoteQuerySchema = z.object({
    entity_type: z.enum(NOTE_ENTITY_TYPES).describe('Type of the record whose notes to list.'),
    entity_id: z.string().uuid().describe('ID of the company, contact, lead or deal.'),
});
export type NoteQuery = z.infer<typeof NoteQuerySchema>;

export const CreateNoteSchema = z.object({
    entity_type: z.enum(NOTE_ENTITY_TYPES),
    entity_id: z.string().uuid(),
    body: z.string().min(1).max(20000),
    is_private: z.boolean().optional(),
    pinned: z.boolean().optional(),
    mentions: z.array(z.string().uuid()).optional(),
});
export const UpdateNoteSchema = z.object({
    body: z.string().min(1).max(20000).optional().describe('New Markdown text; the previous text is kept in the edit history.'),
    is_private: z.boolean().optional(),
    pinned: z.boolean().optional(),
    mentions: z.array(z.string().uuid()).optional().describe('Full list of mentioned membership IDs; only new mentions are notified.'),
});
