import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { BillingRateScope, TimeRateKind } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateBillingRateDto {
    @ApiProperty({ enum: TimeRateKind, required: false, description: '`BILLING` (default): the price charged to the customer per hour. `COST`: what an hour costs you, used for margins.' }) @IsOptional() @IsEnum(TimeRateKind) kind?: TimeRateKind;
    @ApiProperty({ enum: BillingRateScope, description: 'What the rate applies to: `ORGANIZATION` (everyone), `PROJECT`, `MEMBER`, `PROJECT_MEMBER` (one member on one project) or `PRODUCT`. Cost rates allow only `ORGANIZATION` and `MEMBER`.' }) @IsEnum(BillingRateScope) scope: BillingRateScope;
    @ApiProperty({ required: false, description: 'Product the rate is for. Required for `PRODUCT` scope.' }) @IsOptional() @IsUUID() product_id?: string;
    @ApiProperty({ required: false, description: 'Project the rate is for. Required for `PROJECT` and `PROJECT_MEMBER` scope.' }) @IsOptional() @IsUUID() project_id?: string;
    @ApiProperty({ required: false, description: 'Membership ID the rate is for. Required for `MEMBER` and `PROJECT_MEMBER` scope.' }) @IsOptional() @IsUUID() membership_id?: string;
    @ApiProperty({ required: false, description: 'Limit the rate to time logged with this activity type. Omit for a rate that applies to every activity.' }) @IsOptional() @IsUUID() activity_type_id?: string;
    @ApiProperty({ required: false, description: 'Display name, for example "Senior developer 2026".' }) @IsOptional() @IsString() @MaxLength(120) name?: string;
    @ApiProperty({ example: 'EUR', description: 'Currency of the rate (ISO 4217, three uppercase letters).' }) @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter ISO code' }) currency: string;
    @ApiProperty({ example: 95, description: 'Amount per hour in `currency`, 0 to 100,000 with at most 2 decimals.' }) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000) hourly_rate: number;
    @ApiProperty({ example: '2026-01-01', description: 'First day the rate applies (`YYYY-MM-DD`, inclusive).' }) @Matches(DATE) effective_from: string;
    @ApiProperty({ required: false, example: '2026-12-31', description: 'Last day the rate applies (`YYYY-MM-DD`, inclusive). `null` or omitted for open-ended. Must not be before `effective_from`.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(DATE) effective_to?: string | null;
    @ApiProperty({ required: false, description: 'Internal notes, up to 1,000 characters.' }) @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

/** Once a rate has been snapshotted on entries only these fields may change (end-date it and create a new rate). */
export class UpdateBillingRateDto {
    @ApiProperty({ required: false, description: 'New display name.' }) @IsOptional() @IsString() @MaxLength(120) name?: string;
    @ApiProperty({ required: false, description: 'New internal notes.' }) @IsOptional() @IsString() @MaxLength(1000) notes?: string;
    @ApiProperty({ required: false, example: '2026-12-31', description: 'New last day (`YYYY-MM-DD`), or `null` to make the rate open-ended. Allowed on rates in use.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(DATE) effective_to?: string | null;
    @ApiProperty({ required: false, description: 'New hourly amount. Refused with `409` `rate_in_use` once entries use the rate.' }) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000) hourly_rate?: number;
    @ApiProperty({ required: false, description: 'New currency (ISO 4217). Refused once entries use the rate.' }) @IsOptional() @Matches(/^[A-Z]{3}$/) currency?: string;
    @ApiProperty({ required: false, description: 'New first day (`YYYY-MM-DD`). Refused once entries use the rate.' }) @IsOptional() @Matches(DATE) effective_from?: string;
}

export const BillingRateQuerySchema = BaseListQuerySchema.extend({
    kind: z.nativeEnum(TimeRateKind).optional().describe('Only `BILLING` or only `COST` rates.'),
    scope: z.nativeEnum(BillingRateScope).optional().describe('Only rates with this scope.'),
    project_id: z.string().uuid().optional().describe('Only rates for this project.'),
    membership_id: z.string().uuid().optional().describe('Only rates for this member (membership ID).'),
    activity_type_id: z.string().uuid().optional().describe('Only rates limited to this activity type.'),
    status: z.enum(['active', 'expired', 'archived', 'scheduled', 'all']).optional().describe('`active` (default): valid today. `scheduled`: starts after today. `expired`: ended before today. `archived`: archived rates. `all`: everything.'),
});
export type BillingRateQuery = z.infer<typeof BillingRateQuerySchema>;

export const ResolveRateQuerySchema = z.object({
    membership_id: z.string().uuid().describe('Member who would log the time (membership ID).'),
    project_id: z.string().uuid().optional().describe('Project the time would be on. Omit for internal time.'),
    activity_type_id: z.string().uuid().optional().describe('Activity type of the time; activity-specific rates are only considered when set.'),
    date: z.string().regex(DATE).optional().meta({ description: 'Day to resolve the rates for (`YYYY-MM-DD`). Defaults to today (UTC).', example: '2026-11-11' }),
});
export type ResolveRateQuery = z.infer<typeof ResolveRateQuerySchema>;

/** Zod twins of CreateBillingRateDto / UpdateBillingRateDto for MCP tools. */
const amount = z.number().min(0).max(100000).refine((v) => /^\d+(\.\d{1,2})?$/.test(String(v)), 'At most 2 decimals');
export const CreateBillingRateSchema = z.object({
    kind: z.nativeEnum(TimeRateKind).optional().describe('BILLING (default, charged to the customer) or COST (what an hour costs you).'),
    scope: z.nativeEnum(BillingRateScope).describe('ORGANIZATION, PROJECT, MEMBER, PROJECT_MEMBER or PRODUCT. Cost rates allow only ORGANIZATION and MEMBER.'),
    product_id: z.string().uuid().optional().describe('Required for PRODUCT.'),
    project_id: z.string().uuid().optional().describe('Required for PROJECT and PROJECT_MEMBER.'),
    membership_id: z.string().uuid().optional().describe('Required for MEMBER and PROJECT_MEMBER.'),
    activity_type_id: z.string().uuid().optional().describe('Limit the rate to this activity type.'),
    name: z.string().max(120).optional(),
    currency: z.string().regex(/^[A-Z]{3}$/).describe('ISO 4217, e.g. EUR.'),
    hourly_rate: amount,
    effective_from: z.string().regex(DATE).describe('First day (YYYY-MM-DD, inclusive).'),
    effective_to: z.string().regex(DATE).nullable().optional().describe('Last day (inclusive); null or omitted for open-ended.'),
    notes: z.string().max(1000).optional(),
});
export const UpdateBillingRateSchema = z.object({
    id: z.string().uuid(),
    name: z.string().max(120).optional(),
    notes: z.string().max(1000).optional(),
    effective_to: z.string().regex(DATE).nullable().optional().describe('New last day, or null for open-ended. Allowed on rates in use.'),
    hourly_rate: amount.optional().describe('Refused with rate_in_use once entries use the rate.'),
    currency: z.string().regex(/^[A-Z]{3}$/).optional().describe('Refused once entries use the rate.'),
    effective_from: z.string().regex(DATE).optional().describe('Refused once entries use the rate.'),
});
