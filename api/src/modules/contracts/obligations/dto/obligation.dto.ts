import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { ContractObligationStatus, ContractObligationType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';
import { dateString } from '@/shared/utils/zod/zod-fields.utils';

export const OBLIGATION_FREQUENCIES = ['none', 'weekly', 'monthly', 'quarterly', 'annual'] as const;

export class CreateObligationDto {
    @ApiProperty({ description: 'Contract the obligation belongs to.' }) @IsUUID() contract_id: string;
    @ApiProperty({ required: false, description: 'Contract section the obligation comes from. Must belong to a version of this contract.' }) @IsOptional() @IsUUID() section_id?: string;
    @ApiProperty({ enum: ContractObligationType, required: false, description: 'Kind of obligation, e.g. `DELIVERABLE`, `PAYMENT`, `REPORTING`, `RENEWAL_NOTICE`, `SLA`.' }) @IsOptional() @IsEnum(ContractObligationType) type?: ContractObligationType;
    @ApiProperty({ description: 'Short description of what must be done.', example: 'Deliver monthly SEO report' }) @IsString() @MinLength(1) @MaxLength(200) title: string;
    @ApiProperty({ required: false, description: 'Details.' }) @IsOptional() @IsString() @MaxLength(4000) description?: string;
    @ApiProperty({ required: false, description: 'Contract party that must fulfil the obligation. Must be a party of this contract.' }) @IsOptional() @IsUUID() responsible_party_id?: string;
    @ApiProperty({ required: false, description: 'Team member who tracks the obligation.' }) @IsOptional() @IsUUID() responsible_membership_id?: string;
    @ApiProperty({ required: false, example: '2027-03-31', description: 'Due date (ISO 8601). Open obligations past this date count as overdue.' }) @IsOptional() @IsDateString() due_date?: string;
    @ApiProperty({ required: false, enum: OBLIGATION_FREQUENCIES, description: 'How often the obligation repeats (`none` for one-off).' }) @IsOptional() @IsIn(OBLIGATION_FREQUENCIES as unknown as string[]) frequency?: string;
    @ApiProperty({ required: false, example: 7, description: 'How many days before the due date to remind (0–365; 0 = on the due date). The daily contract job notifies the responsible member, or the contract owner when there is none, once per due date (event `contracts.obligation.due_soon`). Leave empty for no reminder.' }) @IsOptional() @IsInt() @Min(0) @Max(365) reminder_days_before?: number;
    @ApiProperty({ required: false, description: 'Project the obligation relates to.' }) @IsOptional() @IsUUID() project_id?: string;
}

export class UpdateObligationDto extends PartialType(OmitType(CreateObligationDto, ['contract_id'] as const)) {
    @ApiProperty({ enum: ContractObligationStatus, required: false, description: 'New status: `OPEN`, `IN_PROGRESS`, `FULFILLED`, `OVERDUE`, `WAIVED` or `CANCELLED`.' }) @IsOptional() @IsEnum(ContractObligationStatus) status?: ContractObligationStatus;
}

export const ObligationQuerySchema = BaseListQuerySchema.extend({
    contract_id: z.string().uuid().optional().describe('Only obligations of this contract.'),
    status: csv(z.nativeEnum(ContractObligationStatus)).meta({ description: 'Only obligations in these statuses, comma-separated.', example: 'OPEN,IN_PROGRESS' }),
    type: z.nativeEnum(ContractObligationType).optional().describe('Only obligations of this type.'),
    responsible_membership_id: z.string().uuid().optional().describe('Only obligations assigned to this member.'),
    mine: boolish.describe('`true` returns only obligations assigned to you.'),
    overdue: boolish.describe('`true` returns only open obligations (`OPEN`, `IN_PROGRESS`, `OVERDUE`) whose due date has passed.'),
    due_within_days: z.coerce.number().int().min(1).max(3650).optional().meta({ description: 'Only open obligations due between today and this many days from now.', example: 30 }),
});
export type ObligationQuery = z.infer<typeof ObligationQuerySchema>;

export const CreateObligationSchema = z.object({
    contract_id: z.string().uuid(),
    section_id: z.string().uuid().optional().describe('Contract section the obligation comes from (must belong to a version of this contract).'),
    type: z.nativeEnum(ContractObligationType).optional(),
    title: z.string().min(1).max(200),
    description: z.string().max(4000).optional(),
    responsible_party_id: z.string().uuid().optional().describe('Contract party that must fulfil the obligation.'),
    responsible_membership_id: z.string().uuid().optional(),
    due_date: dateString.optional().describe('Due date (YYYY-MM-DD).'),
    frequency: z.enum(OBLIGATION_FREQUENCIES).optional(),
    reminder_days_before: z.number().int().min(0).max(365).optional(),
    project_id: z.string().uuid().optional().describe('Project the obligation relates to.'),
});

export const UpdateObligationSchema = CreateObligationSchema.omit({ contract_id: true }).partial().extend({
    status: z.nativeEnum(ContractObligationStatus).optional().describe('`OPEN`, `IN_PROGRESS`, `FULFILLED`, `OVERDUE`, `WAIVED` or `CANCELLED`. `FULFILLED` stamps `fulfilled_at`.'),
});
