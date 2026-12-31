import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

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
