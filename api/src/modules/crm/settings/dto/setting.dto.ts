import { ApiProperty, PartialType } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsBoolean, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { CrmLossReasonScope } from 'generated/prisma';
import { z } from 'zod';

export const SETTING_KINDS = ['lead-sources', 'lead-statuses', 'lifecycle-stages', 'loss-reasons', 'deal-types'] as const;
export type SettingKind = (typeof SETTING_KINDS)[number];

/** One option of a CRM configuration list. Flags only apply to their own kind (ignored elsewhere). */
export class CreateSettingItemDto {
    @ApiProperty({ description: 'Option name (1–80 characters). A unique slug is derived from it on creation.', example: 'Trade show' }) @IsString() @MinLength(1) @MaxLength(80) name: string;
    @ApiProperty({ required: false, description: 'Lead statuses only. Color tone: `neutral`, `info`, `success`, `warning`, `danger` or `violet`.' }) @IsOptional() @IsString() @MaxLength(20) color?: string;
    @ApiProperty({ required: false, description: 'Lead sources, lead statuses, lifecycle stages and deal types. Makes this the option preselected on new records; the previous default loses the flag.' }) @IsOptional() @IsBoolean() is_default?: boolean;
    @ApiProperty({ required: false, description: 'Lead statuses only. Marks the status a lead gets when converted. Cannot be combined with `is_lost`.' }) @IsOptional() @IsBoolean() is_converted?: boolean;
    @ApiProperty({ required: false, description: 'Lead statuses only. Marks a lost status; setting it on a lead requires a loss reason.' }) @IsOptional() @IsBoolean() is_lost?: boolean;
    @ApiProperty({ required: false, description: 'Lifecycle stages only. Marks stages that count as customers.' }) @IsOptional() @IsBoolean() is_customer?: boolean;
    @ApiProperty({ required: false, enum: CrmLossReasonScope, description: 'Loss reasons only. Whether the reason can be chosen on `DEAL`s, `LEAD`s or `BOTH`.' }) @IsOptional() @IsEnum(CrmLossReasonScope) applies_to?: CrmLossReasonScope;
}

export class UpdateSettingItemDto extends PartialType(CreateSettingItemDto) { }

export class ReorderSettingDto {
    @ApiProperty({ type: [String], description: 'Option IDs in the new order; the first gets position 0. Every ID must belong to the list.' }) @IsArray() @ArrayMinSize(1) @IsUUID('4', { each: true }) ids: string[];
}

// ---- Zod twins (MCP) ------------------------------------------------------------

export const SettingKindSchema = z.enum(SETTING_KINDS).describe('Which list: lead-sources, lead-statuses, lifecycle-stages, loss-reasons or deal-types.');
export const CreateSettingItemSchema = z.object({
    name: z.string().min(1).max(80),
    color: z.string().max(20).optional().describe('Lead statuses only: neutral, info, success, warning, danger or violet.'),
    is_default: z.boolean().optional().describe('Lead sources, lead statuses, lifecycle stages and deal types: preselected on new records.'),
    is_converted: z.boolean().optional().describe('Lead statuses only: the status a converted lead gets.'),
    is_lost: z.boolean().optional().describe('Lead statuses only: a lost status (needs a loss reason on the lead).'),
    is_customer: z.boolean().optional().describe('Lifecycle stages only: counts as customer.'),
    applies_to: z.nativeEnum(CrmLossReasonScope).optional().describe('Loss reasons only: DEAL, LEAD or BOTH.'),
});
export const UpdateSettingItemSchema = CreateSettingItemSchema.partial();
export const ReorderSettingSchema = z.object({ ids: z.array(z.string().uuid()).min(1).describe('Option IDs in the new order; every ID must belong to the list.') });
