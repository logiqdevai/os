import { ApiProperty, PartialType } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsBoolean, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { CrmLossReasonScope } from 'generated/prisma';

export const SETTING_KINDS = ['lead-sources', 'lead-statuses', 'lifecycle-stages', 'loss-reasons'] as const;
export type SettingKind = (typeof SETTING_KINDS)[number];

/** One option of a CRM configuration list. Flags only apply to their own kind (ignored elsewhere). */
export class CreateSettingItemDto {
    @ApiProperty({ description: 'Option name (1–80 characters). A unique slug is derived from it on creation.', example: 'Trade show' }) @IsString() @MinLength(1) @MaxLength(80) name: string;
    @ApiProperty({ required: false, description: 'Lead statuses only. Color tone: `neutral`, `info`, `success`, `warning`, `danger` or `violet`.' }) @IsOptional() @IsString() @MaxLength(20) color?: string;
    @ApiProperty({ required: false, description: 'Lead sources, lead statuses and lifecycle stages. Makes this the option preselected on new records; the previous default loses the flag.' }) @IsOptional() @IsBoolean() is_default?: boolean;
    @ApiProperty({ required: false, description: 'Lead statuses only. Marks the status a lead gets when converted. Cannot be combined with `is_lost`.' }) @IsOptional() @IsBoolean() is_converted?: boolean;
    @ApiProperty({ required: false, description: 'Lead statuses only. Marks a lost status; setting it on a lead requires a loss reason.' }) @IsOptional() @IsBoolean() is_lost?: boolean;
    @ApiProperty({ required: false, description: 'Lifecycle stages only. Marks stages that count as customers.' }) @IsOptional() @IsBoolean() is_customer?: boolean;
    @ApiProperty({ required: false, enum: CrmLossReasonScope, description: 'Loss reasons only. Whether the reason can be chosen on `DEAL`s, `LEAD`s or `BOTH`.' }) @IsOptional() @IsEnum(CrmLossReasonScope) applies_to?: CrmLossReasonScope;
}

export class UpdateSettingItemDto extends PartialType(CreateSettingItemDto) { }

export class ReorderSettingDto {
    @ApiProperty({ type: [String], description: 'Option IDs in the new order; the first gets position 0. Every ID must belong to the list.' }) @IsArray() @ArrayMinSize(1) @IsUUID('4', { each: true }) ids: string[];
}
