import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { PerformanceImprovementItemStatus, PerformanceImprovementPlanStatus, PerformanceFeedbackRequestStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, csv } from '@/shared/utils/pagination/pagination.utils';

// ------------------------------------------------------------------ improvement plans (PIP)

export class PipItemDto {
    @ApiProperty({ description: 'What must be achieved, stated measurably.', example: 'Close 90% of assigned tickets within SLA' }) @IsString() @MinLength(1) @MaxLength(200) title: string;
    @ApiPropertyOptional({ description: 'Details and how it will be measured.' }) @IsOptional() @IsString() @MaxLength(2000) description?: string;
    @ApiPropertyOptional({ description: 'Date the item should be met, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() due_date?: string;
}

export class UpdatePipItemDto extends PartialType(PipItemDto) {
    @ApiPropertyOptional({ enum: PerformanceImprovementItemStatus, description: 'Evaluation: `MET` or `NOT_MET` stamps `evaluated_at`; `OPEN` clears it.' }) @IsOptional() @IsEnum(PerformanceImprovementItemStatus) status?: PerformanceImprovementItemStatus;
    @ApiPropertyOptional({ description: 'Evaluation or check-in note.' }) @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class PipDto {
    @ApiProperty({ description: 'Employee the plan is for. Cannot be changed later.' }) @IsUUID() employee_id: string;
    @ApiProperty({ example: 'Delivery improvement plan', description: 'Title of the plan.' }) @IsString() @MinLength(1) @MaxLength(160) title: string;
    @ApiPropertyOptional({ description: 'Why the plan is needed.' }) @IsOptional() @IsString() @MaxLength(5000) reason?: string;
    @ApiPropertyOptional({ description: 'Expected outcomes and the support offered, in Markdown.' }) @IsOptional() @IsString() @MaxLength(20000) objectives?: string;
    @ApiProperty({ description: 'First day of the plan, `YYYY-MM-DD`.', example: '2026-03-02' }) @IsDateString() start_date: string;
    @ApiProperty({ description: 'Last day of the plan, `YYYY-MM-DD`. Not before `start_date`.', example: '2026-05-29' }) @IsDateString() end_date: string;
    @ApiPropertyOptional({ description: 'Days between check-ins (1–90). Used to schedule `next_check_in_on`.', example: 14 }) @IsOptional() @IsInt() @Min(1) @Max(90) check_in_frequency_days?: number;
    @ApiPropertyOptional({ description: 'Member who runs the plan. Defaults to the employee\'s manager, otherwise you.' }) @IsOptional() @IsUUID() manager_membership_id?: string;
    @ApiPropertyOptional({ description: 'HR partner of the plan; can read and manage it.' }) @IsOptional() @IsUUID() hr_membership_id?: string;
    @ApiPropertyOptional({ description: 'Review that led to the plan.' }) @IsOptional() @IsUUID() review_id?: string;
    @ApiPropertyOptional({ type: [PipItemDto], description: 'Measurable items (up to 30), kept in the order sent. Only used when creating; ignored on update.' }) @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => PipItemDto) items?: PipItemDto[];
}

export class UpdatePipDto extends PartialType(PipDto) {
    @ApiPropertyOptional({ description: 'Override the next check-in date, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() next_check_in_on?: string;
}

export class ClosePipDto {
    @ApiProperty({ enum: ['COMPLETED_SUCCESSFUL', 'COMPLETED_UNSUCCESSFUL', 'CANCELLED'], description: 'How the plan ended. A draft plan can only be `CANCELLED`.' }) @IsIn(['COMPLETED_SUCCESSFUL', 'COMPLETED_UNSUCCESSFUL', 'CANCELLED']) outcome: 'COMPLETED_SUCCESSFUL' | 'COMPLETED_UNSUCCESSFUL' | 'CANCELLED';
    @ApiProperty({ description: 'Explanation of the outcome (3–5,000 characters).' }) @IsString() @MinLength(3) @MaxLength(5000) outcome_note: string;
}

export const PipQuerySchema = BaseListQuerySchema.extend({
    employee_id: z.string().uuid().optional().describe('Only plans of this employee.'),
    status: csv(z.nativeEnum(PerformanceImprovementPlanStatus)).meta({ description: 'Only plans in these statuses. Comma-separated list.', example: 'DRAFT,ACTIVE' }),
});
export type PipQuery = z.infer<typeof PipQuerySchema>;

// ------------------------------------------------------------------ feedback requests (360 / peer)

export class FeedbackRequestDto {
    @ApiProperty({ description: 'Employee the feedback is about: yourself, or someone you manage.' }) @IsUUID() employee_id: string;
    @ApiProperty({ type: [String], description: 'Active members to ask (1–20). The employee and members with a pending request about them are skipped.' }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @IsUUID('all', { each: true }) requested_from_membership_ids: string[];
    @ApiPropertyOptional({ description: 'Date the answers are due, `YYYY-MM-DD`; later pending requests are flagged `overdue`.' }) @IsOptional() @IsDateString() due_date?: string;
    @ApiPropertyOptional({ description: 'Message shown to the recipients.' }) @IsOptional() @IsString() @MaxLength(2000) message?: string;
    @ApiPropertyOptional({ description: 'Answers are stored as anonymous feedback.' }) @IsOptional() @IsBoolean() is_anonymous?: boolean;
    @ApiPropertyOptional({ description: 'Review of the employee the feedback is for.' }) @IsOptional() @IsUUID() review_id?: string;
    @ApiPropertyOptional({ description: 'Review cycle the feedback is for.' }) @IsOptional() @IsUUID() cycle_id?: string;
}

export class SubmitFeedbackRequestDto {
    @ApiPropertyOptional({ description: 'Short title of your feedback.' }) @IsOptional() @IsString() @MaxLength(200) title?: string;
    @ApiProperty({ description: 'Your feedback.' }) @IsString() @MinLength(1) @MaxLength(10000) body: string;
    @ApiPropertyOptional({ description: 'Optional rating (0–10).' }) @IsOptional() @IsNumber() @Min(0) @Max(10) rating?: number;
}

export class DeclineFeedbackRequestDto {
    @ApiPropertyOptional({ description: 'Why you decline; stored on the request.' }) @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}

export const FeedbackRequestQuerySchema = BaseListQuerySchema.extend({
    box: z.enum(['inbox', 'sent', 'all']).optional().default('inbox').describe('`inbox` (default): asked of you; `sent`: sent by you; `all`: both plus requests about employees in your `read_all` scope.'),
    employee_id: z.string().uuid().optional().describe('Only requests about this employee.'),
    status: csv(z.nativeEnum(PerformanceFeedbackRequestStatus)).meta({ description: 'Only requests in these statuses. Comma-separated list.', example: 'PENDING' }),
});
export type FeedbackRequestQuery = z.infer<typeof FeedbackRequestQuerySchema>;

// ------------------------------------------------------------------ calibration

export class CalibrateReviewDto {
    @ApiProperty({ description: 'New overall rating (0–10); must not exceed the review\'s rating scale.', example: 3.5 }) @IsNumber() @Min(0) @Max(10) calibrated_rating: number;
    @ApiProperty({ description: 'Why the rating changed (3–2,000 characters). Kept with the calibration record.' }) @IsString() @MinLength(3) @MaxLength(2000) reason: string;
}

/** Zod twins for MCP tools. */
export const PipSchema = z.object({
    employee_id: z.string().uuid(),
    title: z.string().min(1).max(160),
    reason: z.string().max(5000).optional(),
    objectives: z.string().max(20000).optional(),
    start_date: z.string().date(),
    end_date: z.string().date(),
    check_in_frequency_days: z.number().int().min(1).max(90).optional(),
    manager_membership_id: z.string().uuid().optional().describe('Member who runs the plan. Defaults to the employee\'s manager, otherwise you.'),
    hr_membership_id: z.string().uuid().optional(),
    review_id: z.string().uuid().optional(),
    items: z.array(z.object({ title: z.string().min(1).max(200), description: z.string().max(2000).optional(), due_date: z.string().date().optional() })).max(30).optional(),
});
export const FeedbackRequestSchema = z.object({
    employee_id: z.string().uuid(),
    requested_from_membership_ids: z.array(z.string().uuid()).min(1).max(20),
    due_date: z.string().date().optional(),
    message: z.string().max(2000).optional(),
    is_anonymous: z.boolean().optional(),
    review_id: z.string().uuid().optional(),
    cycle_id: z.string().uuid().optional(),
});
export const CalibrateSchema = z.object({ review_id: z.string().uuid(), calibrated_rating: z.number().min(0).max(10), reason: z.string().min(3).max(2000) });

const PipItemSchema = z.object({ title: z.string().min(1).max(200), description: z.string().max(2000).optional(), due_date: z.string().date().optional() });
export const UpdatePipSchema = PipSchema.omit({ employee_id: true, items: true }).partial().extend({
    next_check_in_on: z.string().date().optional(),
});
export const AddPipItemSchema = PipItemSchema;
export const UpdatePipItemSchema = PipItemSchema.partial().extend({
    status: z.nativeEnum(PerformanceImprovementItemStatus).optional().describe('MET or NOT_MET stamps evaluated_at; OPEN clears it.'),
    note: z.string().max(2000).optional(),
});
export const ClosePipSchema = z.object({
    outcome: z.enum(['COMPLETED_SUCCESSFUL', 'COMPLETED_UNSUCCESSFUL', 'CANCELLED']).describe('A draft plan can only be CANCELLED.'),
    outcome_note: z.string().min(3).max(5000),
});
export const SubmitFeedbackRequestSchema = z.object({
    title: z.string().max(200).optional(),
    body: z.string().min(1).max(10000),
    rating: z.number().min(0).max(10).optional(),
});
export const DeclineFeedbackRequestSchema = z.object({ reason: z.string().max(1000).optional() });
