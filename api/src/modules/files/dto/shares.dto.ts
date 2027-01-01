import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsEmail, IsEnum, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';
import { DocumentSharePermission, DocumentShareStatus, DocumentShareSubjectType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export class CreateShareDto {
    @ApiProperty({ required: false, description: 'ID of the document to share. Send exactly one of `document_id` and `folder_id`.' })
    @IsOptional()
    @IsUUID()
    document_id?: string;

    @ApiProperty({ required: false, description: 'ID of the folder to share. Send exactly one of `document_id` and `folder_id`.' })
    @IsOptional()
    @IsUUID()
    folder_id?: string;

    @ApiProperty({ enum: DocumentShareSubjectType, description: 'Who receives the share: `MEMBERSHIP` (needs `membership_id`), `TEAM` (`team_id`), `PORTAL_USER` (`portal_user_id`), `EXTERNAL_EMAIL` (`external_email`, gets a link) or `PUBLIC_LINK` (anyone with the link).' })
    @IsEnum(DocumentShareSubjectType)
    subject_type: DocumentShareSubjectType;

    @ApiProperty({ required: false, description: 'Membership ID of the member to share with. Required for `MEMBERSHIP`.' })
    @IsOptional()
    @IsUUID()
    membership_id?: string;

    @ApiProperty({ required: false, description: 'ID of the team to share with. Required for `TEAM`.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: 'User ID of the client-portal user to share with. Required for `PORTAL_USER`.' })
    @IsOptional()
    @IsUUID()
    portal_user_id?: string;

    @ApiProperty({ required: false, description: 'Email address of the external recipient. Required for `EXTERNAL_EMAIL`; stored in lowercase.' })
    @IsOptional()
    @IsEmail()
    external_email?: string;

    @ApiProperty({ required: false, description: 'Name of the external recipient, shown on the share page.' })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    external_name?: string;

    @ApiProperty({ enum: DocumentSharePermission, required: false, description: 'Permission level granted by the share. Defaults to `VIEW`.' })
    @IsOptional()
    @IsEnum(DocumentSharePermission)
    permission?: DocumentSharePermission;

    @ApiProperty({ required: false, description: 'Whether the recipient may download the file, not only view it. Defaults to `true`.' })
    @IsOptional()
    @IsBoolean()
    allow_download?: boolean;

    @ApiProperty({ required: false, description: 'Stamp a watermark (organization, recipient, date) on every file opened or downloaded through this link. PDFs and PNG/JPEG images are served as watermarked PDFs; other file types cannot be opened through a watermarked link. Defaults to the organization setting `watermark_customer_documents` for portal, external and public-link shares, otherwise `false`.' })
    @IsOptional()
    @IsBoolean()
    watermark?: boolean;

    @ApiProperty({ required: false, description: 'Share this exact version instead of always the current one. Document shares only.' })
    @IsOptional()
    @IsUUID()
    pinned_version_id?: string;

    @ApiProperty({ required: false, description: 'When the share ends (ISO 8601, in the future). Public links default to, and may not exceed, the organization maximum link lifetime; other shares default to the organization default expiry, if set.', example: '2027-01-31T23:59:59Z' })
    @IsOptional()
    @IsDateString()
    expires_at?: string;

    @ApiProperty({ required: false, description: 'Maximum number of times a link can be opened.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    max_access_count?: number;

    @ApiProperty({ required: false, description: 'Maximum number of downloads through a link.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    max_download_count?: number;

    @ApiProperty({ required: false, description: 'Link password (6–200 characters). Link shares only. Stored as a bcrypt hash and never returned.' })
    @IsOptional()
    @IsString()
    @MinLength(6)
    @MaxLength(200)
    password?: string;

    @ApiProperty({ required: false, description: 'Message shown to the recipient on the share page.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    message?: string;
}

export class UpdateShareDto {
    @ApiProperty({ enum: DocumentSharePermission, required: false, description: 'New permission level.' })
    @IsOptional()
    @IsEnum(DocumentSharePermission)
    permission?: DocumentSharePermission;

    @ApiProperty({ required: false, description: 'Whether the recipient may download the file.' })
    @IsOptional()
    @IsBoolean()
    allow_download?: boolean;

    @ApiProperty({ required: false, description: 'Turn the watermark on or off for files opened or downloaded through this share from now on (PDF and PNG/JPEG only; other types are not served while it is on).' })
    @IsOptional()
    @IsBoolean()
    watermark?: boolean;

    @ApiProperty({ required: false, nullable: true, description: 'New expiry (ISO 8601, in the future), or `null` for no expiry (not allowed for public links). A future expiry reactivates an expired share.', example: '2027-02-28T23:59:59Z' })
    @IsOptional()
    @IsDateString()
    expires_at?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Maximum number of link opens, or `null` for no limit.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    max_access_count?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Maximum number of downloads through the link, or `null` for no limit.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    max_download_count?: number | null;
}

export class ShareAccessDto {
    @ApiProperty({ required: false, description: 'Link password. Required when the share link is password protected.' })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    password?: string;
}

export const ShareQuerySchema = BaseListQuerySchema.extend({
    document_id: z.string().uuid().optional().describe('Only shares of this document.'),
    folder_id: z.string().uuid().optional().describe('Only shares of this folder.'),
    subject_type: z.nativeEnum(DocumentShareSubjectType).optional().describe('Only shares to this kind of recipient.'),
    status: z.nativeEnum(DocumentShareStatus).optional().describe('Only shares with this status.'),
    /** Only links (PUBLIC_LINK + EXTERNAL_EMAIL). */
    links: boolish.describe('`true` returns only link shares (`PUBLIC_LINK` and `EXTERNAL_EMAIL`).'),
    /** Shares targeting the caller (membership or one of their teams). */
    with_me: boolish.describe('`true` returns only shares made to you or to one of your teams.'),
});
export type ShareQuery = z.infer<typeof ShareQuerySchema>;

export const CreateShareSchema = z.object({
    document_id: z.string().uuid().optional().describe('ID of the document to share (exactly one of document or folder).'),
    folder_id: z.string().uuid().optional().describe('ID of the folder to share (exactly one of document or folder).'),
    subject_type: z.nativeEnum(DocumentShareSubjectType).describe('Who receives the share.'),
    membership_id: z.string().uuid().optional().describe('Member to share with (`MEMBERSHIP`).'),
    team_id: z.string().uuid().optional().describe('Team to share with (`TEAM`).'),
    portal_user_id: z.string().uuid().optional().describe('Client-portal user to share with (`PORTAL_USER`).'),
    external_email: z.string().email().optional().describe('External recipient email (`EXTERNAL_EMAIL`).'),
    external_name: z.string().max(120).optional().describe('External recipient name.'),
    permission: z.nativeEnum(DocumentSharePermission).optional().describe('Permission level. Defaults to `VIEW`.'),
    allow_download: z.boolean().optional().describe('Whether downloads are allowed. Defaults to `true`.'),
    watermark: z.boolean().optional().describe('Watermark files opened or downloaded through the link (PDF and PNG/JPEG only; other types are not served). Defaults to the organization setting for customer-facing shares.'),
    pinned_version_id: z.string().uuid().optional().describe('Share this exact version (document shares only).'),
    expires_at: z.string().datetime().optional().describe('When the share ends (ISO 8601, in the future).'),
    max_access_count: z.number().int().min(1).optional().describe('Maximum number of link opens.'),
    max_download_count: z.number().int().min(1).optional().describe('Maximum number of link downloads.'),
    password: z.string().min(6).max(200).optional().describe('Link password (link shares only).'),
    message: z.string().max(2000).optional().describe('Message shown to the recipient.'),
});

/** MCP twin of UpdateShareDto. */
export const UpdateShareSchema = z.object({
    permission: z.nativeEnum(DocumentSharePermission).optional().describe('New permission level.'),
    allow_download: z.boolean().optional().describe('Whether the recipient may download the file.'),
    watermark: z.boolean().optional().describe('Turn the watermark on or off for files served through this share from now on.'),
    expires_at: z.string().datetime().nullable().optional().describe('New expiry (ISO 8601, in the future), or `null` for no expiry (not allowed for public links).'),
    max_access_count: z.number().int().min(1).nullable().optional().describe('Maximum number of link opens, or `null` for no limit.'),
    max_download_count: z.number().int().min(1).nullable().optional().describe('Maximum number of downloads through the link, or `null` for no limit.'),
});
