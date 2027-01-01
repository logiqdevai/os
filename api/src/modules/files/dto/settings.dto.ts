import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { z } from 'zod';

export class UpdateDocumentSettingsDto {
    @ApiProperty({ required: false, example: 104857600, description: 'Largest single upload in bytes, from 1024 (1 KB) to 209715200 (200 MB). Defaults to 104857600 (100 MB).' })
    @IsOptional()
    @IsInt()
    @Min(1024)
    @Max(200 * 1024 * 1024)
    max_file_size_bytes?: number;

    @ApiProperty({ required: false, type: [String], example: ['application/pdf', 'image/*'], description: 'MIME types accepted for upload; wildcards such as `image/*` are allowed. An empty list accepts every type except blocked extensions.' })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    allowed_mime_types?: string[];

    @ApiProperty({ required: false, type: [String], example: ['exe', 'bat'], description: 'File extensions that are always rejected. A leading dot and upper case are accepted and stored normalized (`exe`).' })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    blocked_extensions?: string[];

    @ApiProperty({ required: false, description: 'How many levels deep folders can be nested, 1–20. Defaults to 10.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(20)
    folder_max_depth?: number;

    @ApiProperty({ required: false, description: 'Whether public (anyone with the link) share links can be created. Defaults to `false`.' })
    @IsOptional()
    @IsBoolean()
    public_links_enabled?: boolean;

    @ApiProperty({ required: false, description: 'Longest lifetime of a public link in days, 1–365. Public links always expire. Defaults to 30.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(365)
    public_link_max_days?: number;

    @ApiProperty({ required: false, description: 'Expiry in days applied to shares created without an expiry date, 1–3650. When not set, such shares do not expire.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(3650)
    default_share_expiry_days?: number;

    @ApiProperty({ required: false, description: 'Lifetime of signed download and preview URLs in seconds, 60–86400. Defaults to 900 (15 minutes).' })
    @IsOptional()
    @IsInt()
    @Min(60)
    @Max(86400)
    signed_url_ttl_seconds?: number;

    @ApiProperty({ required: false, description: 'Whether new customer-facing shares (portal users, external people, public links) are watermarked by default. Files served through a watermarked share carry the organization, the recipient and the date. Defaults to `false`.' })
    @IsOptional()
    @IsBoolean()
    watermark_customer_documents?: boolean;

    @ApiProperty({ required: false, description: 'Whether Customer Portal users can upload files where they are permitted. Defaults to `true`.' })
    @IsOptional()
    @IsBoolean()
    portal_upload_enabled?: boolean;
}

export class CreateCategoryDto {
    @ApiProperty({ example: 'Specification', description: 'Name of the category, 1–80 characters. Must be unique in the organization.' })
    @IsString()
    @MinLength(1)
    @MaxLength(80)
    name: string;

    @ApiProperty({ required: false, description: 'What the category is for, up to 500 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    description?: string;

    @ApiProperty({ required: false, description: 'Color token used to display the category, for example `info`, `success`, `warning`, `danger`, `violet` or `neutral`. Up to 30 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(30)
    color?: string;

    @ApiProperty({ required: false, description: 'Sensitive categories have their downloads audited, and new documents in them default to sensitive.' })
    @IsOptional()
    @IsBoolean()
    is_sensitive?: boolean;

    @ApiProperty({ required: false, description: 'Whether new documents in this category are visible to customers by default.' })
    @IsOptional()
    @IsBoolean()
    customer_visible_default?: boolean;
}

export class UpdateCategoryDto extends PartialType(CreateCategoryDto) { }

/** MCP twin of UpdateDocumentSettingsDto. */
export const UpdateDocumentSettingsSchema = z.object({
    max_file_size_bytes: z.number().int().min(1024).max(200 * 1024 * 1024).optional().describe('Largest single upload in bytes, 1024–209715200.'),
    allowed_mime_types: z.array(z.string()).optional().describe('MIME types accepted for upload (wildcards such as `image/*`). Empty accepts every type except blocked extensions.'),
    blocked_extensions: z.array(z.string()).optional().describe('File extensions that are always rejected.'),
    folder_max_depth: z.number().int().min(1).max(20).optional().describe('How many levels deep folders can be nested, 1–20.'),
    public_links_enabled: z.boolean().optional().describe('Whether public share links can be created.'),
    public_link_max_days: z.number().int().min(1).max(365).optional().describe('Longest lifetime of a public link in days, 1–365.'),
    default_share_expiry_days: z.number().int().min(1).max(3650).optional().describe('Expiry in days for shares created without one, 1–3650.'),
    signed_url_ttl_seconds: z.number().int().min(60).max(86400).optional().describe('Lifetime of signed download and preview URLs in seconds, 60–86400.'),
    watermark_customer_documents: z.boolean().optional().describe('Whether new customer-facing shares are watermarked by default.'),
    portal_upload_enabled: z.boolean().optional().describe('Whether Customer Portal users can upload files where permitted.'),
});

/** MCP twin of CreateCategoryDto. */
export const CreateCategorySchema = z.object({
    name: z.string().min(1).max(80).describe('Name of the category, unique in the organization.'),
    description: z.string().max(500).optional().describe('What the category is for.'),
    color: z.string().max(30).optional().describe('Color token, for example `info`, `success`, `warning`, `danger`, `violet` or `neutral`.'),
    is_sensitive: z.boolean().optional().describe('Sensitive categories have downloads audited; new documents in them default to sensitive.'),
    customer_visible_default: z.boolean().optional().describe('Whether new documents in this category are visible to customers by default.'),
});

/** MCP twin of UpdateCategoryDto. */
export const UpdateCategorySchema = CreateCategorySchema.partial();
