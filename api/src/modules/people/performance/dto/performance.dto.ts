import { ApiProperty, ApiPropertyOptional, PartialType, ApiSchema } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsDateString, IsEnum, IsNumber, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import {
    PerformanceFeedbackKind, PerformanceFeedbackVisibility, PerformanceGoalKind, PerformanceGoalStatus, PerformanceReviewCycleStatus, PerformanceReviewStatus, PerformanceReviewType,
} from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, csv } from '@/shared/utils/pagination/pagination.utils';

export class CycleDto {
    @ApiProperty({ example: 'H2 2026', description: 'Name of the cycle; also the title of the reviews it creates.' }) @IsString() @MinLength(1) @MaxLength(120) name: string;
    @ApiPropertyOptional({ enum: PerformanceReviewType, description: 'Review type copied to the reviews of the cycle.' }) @IsOptional() @IsEnum(PerformanceReviewType) type?: PerformanceReviewType;
    @ApiProperty({ description: 'Start of the period under review, `YYYY-MM-DD`.', example: '2026-07-01' }) @IsDateString() period_start: string;
    @ApiProperty({ description: 'End of the period under review, `YYYY-MM-DD`. Not before `period_start`.', example: '2026-12-31' }) @IsDateString() period_end: string;
    @ApiPropertyOptional({ description: 'Date reviews should be finished, `YYYY-MM-DD`.', example: '2027-01-31' }) @IsOptional() @IsDateString() due_date?: string;
    @ApiPropertyOptional({ description: 'Rating template: `criteria` (list of `{ key, label }`) and `rating_scale_max`. Defaults to four standard criteria on a 1–5 scale.', example: { rating_scale_max: 5, criteria: [{ key: 'delivery', label: 'Delivery & quality' }, { key: 'collaboration', label: 'Collaboration' }] } }) @IsOptional() @IsObject() template?: Record<string, unknown>;
}
@ApiSchema({ name: 'PerformanceUpdateCycleDto' })
export class UpdateCycleDto extends PartialType(CycleDto) {
    @ApiPropertyOptional({ enum: PerformanceReviewCycleStatus, description: 'New status of the cycle. `COMPLETED` publishes a cycle-completed event.' }) @IsOptional() @IsEnum(PerformanceReviewCycleStatus) status?: PerformanceReviewCycleStatus;
}

export class LaunchCycleDto {
    @ApiPropertyOptional({ type: [String], description: 'Employees to create reviews for. Omit to include every active or on-leave employee in your manage scope.' }) @IsOptional() @IsArray() @IsUUID('all', { each: true }) employee_ids?: string[];
}

export class ReviewDto {
    @ApiProperty({ description: 'Employee being reviewed.' }) @IsUUID() employee_id: string;
    @ApiPropertyOptional({ description: 'Cycle to attach the review to.' }) @IsOptional() @IsUUID() cycle_id?: string;
    @ApiPropertyOptional({ description: 'Member who writes the review. Defaults to the employee\'s manager, otherwise you.' }) @IsOptional() @IsUUID() reviewer_membership_id?: string;
    @ApiPropertyOptional({ enum: PerformanceReviewType, description: 'Kind of review.' }) @IsOptional() @IsEnum(PerformanceReviewType) type?: PerformanceReviewType;
    @ApiPropertyOptional({ description: 'Title of the review.', example: 'Probation review' }) @IsOptional() @IsString() @MaxLength(160) title?: string;
    @ApiProperty({ description: 'Start of the period under review, `YYYY-MM-DD`.' }) @IsDateString() period_start: string;
    @ApiProperty({ description: 'End of the period under review, `YYYY-MM-DD`.' }) @IsDateString() period_end: string;
    @ApiPropertyOptional({ description: 'Date the review should be finished, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() due_date?: string;
}

export class UpdateReviewDto {
    @ApiPropertyOptional({ description: 'Employee only: the self assessment, editable while the review is `DRAFT` or `SELF_ASSESSMENT`.' }) @IsOptional() @IsString() @MaxLength(20000) self_assessment?: string;
    @ApiPropertyOptional({ description: 'Reviewer only: the manager\'s written assessment.' }) @IsOptional() @IsString() @MaxLength(20000) manager_assessment?: string;
    @ApiPropertyOptional({ description: 'Reviewer only: rating per criterion key of the cycle template. Sets `overall_rating` to their average when that is not sent.', example: { delivery: 4, collaboration: 5 } }) @IsOptional() @IsObject() ratings?: Record<string, number>;
    @ApiPropertyOptional({ description: 'Reviewer only: overall rating (0–10) on the review\'s rating scale.', example: 4 }) @IsOptional() @IsNumber() @Min(0) @Max(10) overall_rating?: number;
    @ApiPropertyOptional({ description: 'Reviewer only: strengths.' }) @IsOptional() @IsString() @MaxLength(5000) strengths?: string;
    @ApiPropertyOptional({ description: 'Reviewer only: areas to improve.' }) @IsOptional() @IsString() @MaxLength(5000) improvement_areas?: string;
    @ApiPropertyOptional({ description: 'Reviewer only: summary of the review.' }) @IsOptional() @IsString() @MaxLength(5000) summary?: string;
    @ApiPropertyOptional({ description: 'Employee only: comment on the review.' }) @IsOptional() @IsString() @MaxLength(5000) employee_comment?: string;
    @ApiPropertyOptional({ description: 'Reviewer only: due date, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() due_date?: string;
    @ApiPropertyOptional({ description: 'Reviewer only: date of the next review, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() next_review_date?: string;
    @ApiPropertyOptional({ description: 'Reviewer only: hand the review to another member.' }) @IsOptional() @IsUUID() reviewer_membership_id?: string;
}

export class GoalDto {
    @ApiProperty({ description: 'Employee who owns the goal. Cannot be changed later.' }) @IsUUID() employee_id: string;
    @ApiPropertyOptional({ enum: PerformanceGoalKind, description: 'Defaults to `KEY_RESULT` when `parent_goal_id` is set, otherwise `GOAL`.' }) @IsOptional() @IsEnum(PerformanceGoalKind) kind?: PerformanceGoalKind;
    @ApiProperty({ description: 'Title of the goal.', example: 'Reduce average ticket resolution time' }) @IsString() @MinLength(1) @MaxLength(200) title: string;
    @ApiPropertyOptional({ description: 'Longer description.' }) @IsOptional() @IsString() @MaxLength(5000) description?: string;
    @ApiPropertyOptional({ description: 'Parent objective (a goal of the same employee). Its progress is rolled up from its children.' }) @IsOptional() @IsUUID() parent_goal_id?: string;
    @ApiPropertyOptional({ description: 'Review the goal belongs to.' }) @IsOptional() @IsUUID() review_id?: string;
    @ApiPropertyOptional({ description: 'Project the goal relates to.' }) @IsOptional() @IsUUID() project_id?: string;
    @ApiPropertyOptional({ description: 'Weight in the parent\'s progress (0–100). Children without a weight count equally.', example: 50 }) @IsOptional() @IsNumber() @Min(0) @Max(100) weight_percent?: number;
    @ApiPropertyOptional({ description: 'Target value for measurable goals; check-ins with `current_value` derive progress from it.', example: 24 }) @IsOptional() @IsNumber() target_value?: number;
    @ApiPropertyOptional({ description: 'Unit of `target_value`.', example: 'hours' }) @IsOptional() @IsString() @MaxLength(30) unit?: string;
    @ApiPropertyOptional({ description: 'Start date, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() start_date?: string;
    @ApiPropertyOptional({ description: 'Due date, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() due_date?: string;
    @ApiPropertyOptional({ description: 'Whether the employee can see the goal with `employees.performance.read_own`.' }) @IsOptional() @IsBoolean() employee_visible?: boolean;
}
export class UpdateGoalDto extends PartialType(GoalDto) {
    @ApiPropertyOptional({ enum: PerformanceGoalStatus, description: 'Status of the goal. `ACHIEVED` sets progress to 100 the first time.' }) @IsOptional() @IsEnum(PerformanceGoalStatus) status?: PerformanceGoalStatus;
}

export class GoalUpdateDto {
    @ApiPropertyOptional({ description: 'Progress in percent (0–100). Derived from `current_value` and the goal\'s target when omitted.', example: 60 }) @IsOptional() @IsNumber() @Min(0) @Max(100) progress_percent?: number;
    @ApiPropertyOptional({ description: 'Current value of a measurable goal, in the goal\'s unit.', example: 14.5 }) @IsOptional() @IsNumber() current_value?: number;
    @ApiPropertyOptional({ enum: PerformanceGoalStatus, description: 'New status. When omitted it becomes `ACHIEVED` at 100% or `IN_PROGRESS` once a not-started goal has progress.' }) @IsOptional() @IsEnum(PerformanceGoalStatus) status?: PerformanceGoalStatus;
    @ApiPropertyOptional({ description: 'Check-in note.' }) @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class FeedbackDto {
    @ApiProperty({ description: 'Employee the feedback is about.' }) @IsUUID() employee_id: string;
    @ApiProperty({ enum: PerformanceFeedbackKind, description: 'Kind of feedback. `MANAGER_FEEDBACK` and `PERFORMANCE_NOTE` need manage rights over the employee; about yourself only `EMPLOYEE_FEEDBACK` is allowed.' }) @IsEnum(PerformanceFeedbackKind) kind: PerformanceFeedbackKind;
    @ApiPropertyOptional({ enum: PerformanceFeedbackVisibility, description: 'Who can read it. Defaults to `PUBLIC` for recognition, `MANAGERS_ONLY` for manager feedback and performance notes, otherwise `EMPLOYEE_VISIBLE`.' }) @IsOptional() @IsEnum(PerformanceFeedbackVisibility) visibility?: PerformanceFeedbackVisibility;
    @ApiPropertyOptional({ description: 'Short title.' }) @IsOptional() @IsString() @MaxLength(200) title?: string;
    @ApiProperty({ description: 'The feedback text.' }) @IsString() @MinLength(1) @MaxLength(10000) body: string;
    @ApiPropertyOptional({ description: 'Optional rating (0–10).' }) @IsOptional() @IsNumber() @Min(0) @Max(10) rating?: number;
    @ApiPropertyOptional({ description: 'Review the feedback belongs to.' }) @IsOptional() @IsUUID() review_id?: string;
    @ApiPropertyOptional({ description: 'Goal the feedback relates to.' }) @IsOptional() @IsUUID() goal_id?: string;
    @ApiPropertyOptional({ description: 'Hide your name from everyone but yourself.' }) @IsOptional() @IsBoolean() is_anonymous?: boolean;
    @ApiPropertyOptional({ description: 'Date the situation happened, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() occurred_on?: string;
}

export const ReviewQuerySchema = BaseListQuerySchema.extend({
    cycle_id: z.string().uuid().optional().describe('Only reviews of this cycle.'),
    employee_id: z.string().uuid().optional().describe('Only reviews of this employee.'),
    status: csv(z.nativeEnum(PerformanceReviewStatus)).meta({ description: 'Only reviews in these statuses. Comma-separated list.', example: 'SELF_ASSESSMENT,MANAGER_ASSESSMENT' }),
    mine: z.enum(['employee', 'reviewer']).optional().describe('`employee`: only reviews about you; `reviewer`: only reviews you write.'),
});
export type ReviewQuery = z.infer<typeof ReviewQuerySchema>;

export const GoalQuerySchema = BaseListQuerySchema.extend({
    employee_id: z.string().uuid().optional().describe('Only goals of this employee.'),
    status: csv(z.nativeEnum(PerformanceGoalStatus)).meta({ description: 'Only goals in these statuses. Comma-separated list.', example: 'IN_PROGRESS,AT_RISK' }),
    kind: z.nativeEnum(PerformanceGoalKind).optional().describe('Only goals of this kind.'),
    review_id: z.string().uuid().optional().describe('Only goals linked to this review.'),
});
export type GoalQuery = z.infer<typeof GoalQuerySchema>;

export const FeedbackQuerySchema = BaseListQuerySchema.extend({
    employee_id: z.string().uuid().optional().describe('Only feedback about this employee.'),
    kind: z.nativeEnum(PerformanceFeedbackKind).optional().describe('Only feedback of this kind.'),
});
export type FeedbackQuery = z.infer<typeof FeedbackQuerySchema>;

/** Zod twins for MCP tools (same rules as the class DTOs). */
export const CycleSchema = z.object({
    name: z.string().min(1).max(120),
    type: z.nativeEnum(PerformanceReviewType).optional(),
    period_start: z.string().date(),
    period_end: z.string().date(),
    due_date: z.string().date().optional(),
    template: z.record(z.string(), z.unknown()).optional().describe('`criteria` (list of `{ key, label }`) and `rating_scale_max`. Defaults to four criteria on a 1–5 scale.'),
});
export const UpdateCycleSchema = CycleSchema.partial().extend({ status: z.nativeEnum(PerformanceReviewCycleStatus).optional() });

export const LaunchCycleSchema = z.object({
    employee_ids: z.array(z.string().uuid()).optional().describe('Omit to include every active or on-leave employee in your manage scope.'),
});

export const ReviewSchema = z.object({
    employee_id: z.string().uuid(),
    cycle_id: z.string().uuid().optional(),
    reviewer_membership_id: z.string().uuid().optional(),
    type: z.nativeEnum(PerformanceReviewType).optional(),
    title: z.string().max(160).optional(),
    period_start: z.string().date(),
    period_end: z.string().date(),
    due_date: z.string().date().optional(),
});

export const UpdateReviewSchema = z.object({
    self_assessment: z.string().max(20000).optional().describe('Employee only, while DRAFT or SELF_ASSESSMENT.'),
    manager_assessment: z.string().max(20000).optional().describe('Reviewer only.'),
    ratings: z.record(z.string(), z.number()).optional().describe('Reviewer only: rating per criterion key; sets overall_rating to the average when that is not sent.'),
    overall_rating: z.number().min(0).max(10).optional(),
    strengths: z.string().max(5000).optional(),
    improvement_areas: z.string().max(5000).optional(),
    summary: z.string().max(5000).optional(),
    employee_comment: z.string().max(5000).optional().describe('Employee only.'),
    due_date: z.string().date().optional(),
    next_review_date: z.string().date().optional(),
    reviewer_membership_id: z.string().uuid().optional(),
});

export const GoalSchema = z.object({
    employee_id: z.string().uuid(),
    kind: z.nativeEnum(PerformanceGoalKind).optional().describe('Defaults to KEY_RESULT with parent_goal_id, otherwise GOAL.'),
    title: z.string().min(1).max(200),
    description: z.string().max(5000).optional(),
    parent_goal_id: z.string().uuid().optional(),
    review_id: z.string().uuid().optional(),
    project_id: z.string().uuid().optional(),
    weight_percent: z.number().min(0).max(100).optional(),
    target_value: z.number().optional(),
    unit: z.string().max(30).optional(),
    start_date: z.string().date().optional(),
    due_date: z.string().date().optional(),
    employee_visible: z.boolean().optional(),
});
export const UpdateGoalSchema = GoalSchema.partial().extend({ status: z.nativeEnum(PerformanceGoalStatus).optional() });

export const GoalUpdateSchema = z.object({
    progress_percent: z.number().min(0).max(100).optional().describe('Derived from current_value and the target when omitted.'),
    current_value: z.number().optional(),
    status: z.nativeEnum(PerformanceGoalStatus).optional(),
    note: z.string().max(2000).optional(),
});

export const FeedbackSchema = z.object({
    employee_id: z.string().uuid(),
    kind: z.nativeEnum(PerformanceFeedbackKind).describe('MANAGER_FEEDBACK and PERFORMANCE_NOTE need manage rights; about yourself only EMPLOYEE_FEEDBACK.'),
    visibility: z.nativeEnum(PerformanceFeedbackVisibility).optional(),
    title: z.string().max(200).optional(),
    body: z.string().min(1).max(10000),
    rating: z.number().min(0).max(10).optional(),
    review_id: z.string().uuid().optional(),
    goal_id: z.string().uuid().optional(),
    is_anonymous: z.boolean().optional(),
    occurred_on: z.string().date().optional(),
});
