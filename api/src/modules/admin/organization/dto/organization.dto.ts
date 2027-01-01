import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsInt, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';

/** Postal address of the organization (the country is the separate `country` field). Empty strings clear a line. */
export class OrganizationAddressDto {
    @ApiProperty({ required: false, description: 'First address line (street and number).' }) @IsOptional() @IsString() @MaxLength(200) line1?: string;
    @ApiProperty({ required: false, description: 'Second address line (floor, suite, building).' }) @IsOptional() @IsString() @MaxLength(200) line2?: string;
    @ApiProperty({ required: false, description: 'Postal or ZIP code.' }) @IsOptional() @IsString() @MaxLength(40) postal_code?: string;
    @ApiProperty({ required: false, description: 'City.' }) @IsOptional() @IsString() @MaxLength(120) city?: string;
    @ApiProperty({ required: false, description: 'State, province or region.' }) @IsOptional() @IsString() @MaxLength(120) region?: string;
}

/** Tax and company registration numbers shown on documents and in the client portal. */
export class OrganizationTaxIdentifiersDto {
    @ApiProperty({ required: false, description: 'VAT or tax number shown on documents.', example: 'EL123456789' }) @IsOptional() @IsString() @MaxLength(40) vat_number?: string;
    @ApiProperty({ required: false, description: 'Company registration number.' }) @IsOptional() @IsString() @MaxLength(60) registration_number?: string;
}

class OrganizationFieldsDto {
    @ApiProperty({ description: 'Registered legal name, used on invoices, contracts and other documents.', example: 'Acme Digital Ltd' }) @IsString() @MinLength(2) @MaxLength(200) legal_name: string;
    @ApiProperty({ description: 'Name shown in the app, emails and the customer portal.', example: 'Acme' }) @IsString() @MinLength(2) @MaxLength(120) display_name: string;
    @ApiProperty({ description: 'Short name or abbreviation, up to 40 characters.', example: 'ACME' }) @IsString() @MaxLength(40) short_name: string;

    @ApiProperty({ description: 'Company website as a full URL including the protocol. An empty string clears it.', example: 'https://acme.example' })
    @ValidateIf((_, v) => v !== '')
    @IsUrl({ require_protocol: true }, { message: 'website must be a full URL (https://…)' })
    website: string;

    @ApiProperty({ description: 'Country as an ISO 3166-1 alpha-2 code. Setting it for the first time creates country-dependent starter data such as tax rates.', example: 'GR' }) @IsString() @MaxLength(2) country: string;

    @ApiProperty({ description: 'General contact email of the organization. An empty string clears it.', example: 'hello@acme.example' })
    @ValidateIf((_, v) => v !== '')
    @IsEmail()
    contact_email: string;

    @ApiProperty({ description: 'General contact phone number.', example: '+30 210 000 0000' }) @IsString() @MaxLength(40) contact_phone: string;
    @ApiProperty({ type: OrganizationAddressDto, nullable: true, description: 'Postal address. Replaces the stored address; blank lines are dropped and `null` clears it.' }) @ValidateIf((_, v) => v !== null) @ValidateNested() @Type(() => OrganizationAddressDto) address: OrganizationAddressDto | null;
    @ApiProperty({ type: OrganizationTaxIdentifiersDto, nullable: true, description: 'Tax and registration numbers. Replaces the stored object; blank values are dropped and `null` clears it.' }) @ValidateIf((_, v) => v !== null) @ValidateNested() @Type(() => OrganizationTaxIdentifiersDto) tax_identifiers: OrganizationTaxIdentifiersDto | null;
    @ApiProperty({ example: 'EUR', description: 'Default currency for new records, as a 3-letter ISO 4217 code in upper case.' }) @Matches(/^[A-Z]{3}$/, { message: 'default_currency must be a 3-letter ISO code' }) default_currency: string;
    @ApiProperty({ example: 'Europe/Athens', description: 'Default IANA time zone of the organization.' }) @IsString() @MaxLength(64) default_timezone: string;
    @ApiProperty({ example: 'en', description: 'Default language code for the organization.' }) @IsString() @MaxLength(16) default_language: string;
    @ApiProperty({ example: 'dd/MM/yyyy', description: 'Default date display format.' }) @IsString() @MaxLength(32) date_format: string;
    @ApiProperty({ description: 'First day of the week: `1` = Monday through `7` = Sunday.', example: 1 }) @IsInt() @Min(1) @Max(7) week_start: number;
}

export class UpdateOrganizationDto extends PartialType(OrganizationFieldsDto) { }

export class UpdateBrandingDto {
    @ApiProperty({ required: false, example: '#2563eb', description: 'Primary brand color as a 6-digit hex value. An empty string removes it.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== '')
    @Matches(/^#[0-9a-fA-F]{6}$/, { message: 'primary_color must be a hex color like #2563eb' })
    primary_color?: string;

    @ApiProperty({ required: false, example: '#0ea5e9', description: 'Accent brand color as a 6-digit hex value. An empty string removes it.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== '')
    @Matches(/^#[0-9a-fA-F]{6}$/, { message: 'accent_color must be a hex color like #0ea5e9' })
    accent_color?: string;

    @ApiProperty({ required: false, description: 'Footer text on customer-facing documents and emails, up to 300 characters. An empty string removes it.' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    email_footer?: string;

    @ApiProperty({ required: false, description: 'When `true`, the logo and colors are also used in the customer portal and on documents.' })
    @IsOptional()
    @IsBoolean()
    apply_to_portal?: boolean;
}

export class ModuleToggleDto {
    @ApiProperty({ description: '`true` to enable the module for the organization, `false` to disable it.' })
    @IsBoolean()
    enabled: boolean;
}

export const UpdateOrganizationSchema = z.object({
    display_name: z.string().min(2).max(120).optional(),
    legal_name: z.string().min(2).max(200).optional(),
    website: z.string().url().optional(),
    contact_email: z.string().email().optional(),
    contact_phone: z.string().max(40).optional(),
    address: z.object({ line1: z.string().max(200), line2: z.string().max(200), postal_code: z.string().max(40), city: z.string().max(120), region: z.string().max(120) }).partial().nullable().optional(),
    tax_identifiers: z.object({ vat_number: z.string().max(40), registration_number: z.string().max(60) }).partial().nullable().optional(),
    default_currency: z.string().regex(/^[A-Z]{3}$/).optional(),
    default_timezone: z.string().max(64).optional(),
});

/** Same fields as `UpdateBrandingDto` (MCP tool). */
export const UpdateBrandingSchema = z.object({
    primary_color: z.union([z.string().regex(/^#[0-9a-fA-F]{6}$/), z.literal('')]).optional().describe('6-digit hex like #2563eb; empty string removes it.'),
    accent_color: z.union([z.string().regex(/^#[0-9a-fA-F]{6}$/), z.literal('')]).optional().describe('6-digit hex like #0ea5e9; empty string removes it.'),
    email_footer: z.string().max(300).optional().describe('Footer text on customer-facing documents and emails; empty string removes it.'),
    apply_to_portal: z.boolean().optional().describe('Also use the logo and colors in the customer portal and on documents.'),
});

/** Same fields as `ModuleToggleDto` (MCP tool). */
export const ModuleToggleSchema = z.object({ enabled: z.boolean().describe('true enables the module for the organization, false disables it.') });

/** Path parameters. */
export const LogoVariantSchema = z.enum(['light', 'dark']);
export const ModuleKeySchema = z.nativeEnum(ModuleKey);
