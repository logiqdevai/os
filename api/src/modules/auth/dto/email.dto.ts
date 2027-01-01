import { ApiProperty, PartialType } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { COPY_CATEGORY_KEYS, CopyCategoryKey } from '../../admin/organizations/copy/organization-copy.categories';
import { Type } from 'class-transformer';

export class TokenDto {
    @ApiProperty({ description: 'Invitation token from the invitation link.' }) @IsString() token: string;
}

export class CopyFromOrganizationDto {
    @ApiProperty({ description: 'ID of the existing organization to copy from (UUID). You must be an active member holding `organizations.organization.copy` there.' }) @IsUUID() organization_id: string;
    @ApiProperty({ enum: COPY_CATEGORY_KEYS, isArray: true, example: ['settings', 'structure', 'roles'], description: 'What to copy. Each category also needs its read access in the source organization; `GET /organizations` lists the categories you may copy (`copy_categories`).' })
    @IsArray() @ArrayMinSize(1) @ArrayMaxSize(COPY_CATEGORY_KEYS.length) @IsIn(COPY_CATEGORY_KEYS, { each: true }) categories: CopyCategoryKey[];
}

export class CreateOrganizationDto {
    @ApiProperty({ example: 'Logiqdev', description: 'Display name of the new organization (2–120 characters).' }) @IsString() @MinLength(2) @MaxLength(120) name: string;
    /** Browser IANA timezone; becomes the organization's default timezone. */
    @ApiProperty({ required: false, example: 'Europe/Athens', description: "IANA timezone; becomes the organization's default timezone." }) @IsOptional() @IsString() @MaxLength(64) timezone?: string;
    /** ISO 3166-1 alpha-2; seeds the organization's tax rates. */
    @ApiProperty({ required: false, example: 'GR', description: "Country as an ISO 3166-1 alpha-2 code; seeds the organization's tax rates." }) @IsOptional() @Matches(/^[A-Za-z]{2}$/, { message: 'Use a two-letter country code' }) country?: string;
    /** 01 §149 — start from an existing organization. */
    @ApiProperty({ required: false, type: CopyFromOrganizationDto, description: 'Start from an existing organization: the chosen categories are copied into the new one in the background.' })
    @IsOptional() @ValidateNested() @Type(() => CopyFromOrganizationDto) copy_from?: CopyFromOrganizationDto;
}

export class ProfileFieldsDto {
    @ApiProperty({ description: 'Given name.', example: 'Anna' }) @IsString() @MaxLength(80) first_name: string;
    @ApiProperty({ description: 'Family name.', example: 'Meyer' }) @IsString() @MaxLength(80) last_name: string;
    @ApiProperty({ description: 'Name shown to others across the app.', example: 'Anna Meyer' }) @IsString() @MaxLength(120) display_name: string;
    @ApiProperty({ description: 'IANA timezone used to show dates and times.', example: 'Europe/Athens' }) @IsString() @MaxLength(64) timezone: string;
    @ApiProperty({ description: 'Locale for number and date formatting.', example: 'en-GB' }) @IsString() @MaxLength(16) locale: string;
    @ApiProperty({ description: 'Interface language code.', example: 'en' }) @IsString() @MaxLength(16) language: string;
    /** Mobile number in E.164 (used for SMS notifications); null removes it. */
    @ApiProperty({ nullable: true, example: '+306912345678', description: 'Mobile number in E.164 format, used for SMS notifications. Send `null` to remove it. Changing it clears its verification.' }) @ValidateIf((_, v) => v !== null) @Matches(/^\+[1-9]\d{6,14}$/, { message: 'Use international format, e.g. +306912345678' }) phone: string | null;
}

export class UpdateProfileDto extends PartialType(ProfileFieldsDto) { }

export class ChangePasswordDto {
    @ApiProperty({ description: 'Your current password.' }) @IsString() current_password: string;
    @ApiProperty({ description: "New password (8–128 characters). It must also meet the password rules of your organizations' security policies." }) @IsString() @MinLength(8) @MaxLength(128) new_password: string;
}
