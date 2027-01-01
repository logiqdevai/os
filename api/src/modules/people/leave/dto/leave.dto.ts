import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
    IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength,
} from 'class-validator';
import { CompanyHolidayKind, EmploymentType, LeaveAccrualMethod, LeaveCategory, LeaveDayPart, LeaveRequestStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

export class LeaveTypeDto {
    @ApiProperty({ example: 'Vacation', description: 'Display name.' }) @IsString() @MinLength(1) @MaxLength(80) name: string;
    @ApiProperty({ example: 'VAC', description: 'Short code, unique in the organization: an uppercase letter followed by 1–15 uppercase letters, digits or underscores.' }) @Matches(/^[A-Z][A-Z0-9_]{1,15}$/) code: string;
    @ApiProperty({ enum: LeaveCategory, description: 'Category. `VACATION`, `SICK` and `PUBLIC_HOLIDAY` set the matching availability status while the leave runs (others set `ON_LEAVE`); `SICK` skips the minimum-notice warning.' }) @IsEnum(LeaveCategory) category: LeaveCategory;
    @ApiPropertyOptional({ example: 'info', description: 'Semantic color token used in calendars: `info`, `success`, `warning`, `danger`, `violet` or `neutral`.' }) @IsOptional() @IsString() @MaxLength(20) color?: string;
    @ApiPropertyOptional({ description: 'Whether the leave is paid.' }) @IsOptional() @IsBoolean() is_paid?: boolean;
    @ApiPropertyOptional({ description: 'When `false`, submitted requests are approved immediately.' }) @IsOptional() @IsBoolean() requires_approval?: boolean;
    @ApiPropertyOptional({ description: 'Requests longer than `attachment_after_days` must include `attachment_document_id` when submitted.' }) @IsOptional() @IsBoolean() requires_attachment?: boolean;
    @ApiPropertyOptional({ description: 'With `requires_attachment`: number of days a request may last without an attachment (0 = always required).', example: 2 }) @IsOptional() @IsInt() @Min(0) attachment_after_days?: number;
    @ApiPropertyOptional({ description: 'Whether requests may start or end with a half day.' }) @IsOptional() @IsBoolean() allows_half_day?: boolean;
    @ApiPropertyOptional({ description: 'Whether approved days are taken from a leave balance. Types that do not deduct have no balances.' }) @IsOptional() @IsBoolean() deducts_balance?: boolean;
    @ApiPropertyOptional({ description: 'Minimum days of notice (0–365). Shorter notice adds a `leave_notice_too_short` warning but does not block.', example: 7 }) @IsOptional() @IsInt() @Min(0) @Max(365) min_notice_days?: number;
    @ApiPropertyOptional({ description: 'Maximum working days in one request (1–730). Longer requests get a `leave_too_long` warning but are not blocked.' }) @IsOptional() @IsInt() @Min(1) @Max(730) max_consecutive_days?: number;
    @ApiPropertyOptional({ enum: EmploymentType, isArray: true, description: 'Employment types that may use this leave type. Empty means all.' }) @IsOptional() @IsArray() @IsEnum(EmploymentType, { each: true }) applies_to_types?: EmploymentType[];
    @ApiPropertyOptional({ description: 'Position in lists; lower comes first.' }) @IsOptional() @IsInt() sort_order?: number;
}
export class UpdateLeaveTypeDto extends PartialType(LeaveTypeDto) { }

export class LeavePolicyDto {
    @ApiProperty({ description: 'Leave type the policy is for.' }) @IsUUID() leave_type_id: string;
    @ApiPropertyOptional({ description: 'Branch the policy is for. Omit for an organization-wide policy.' }) @IsOptional() @IsUUID() branch_id?: string;
    @ApiProperty({ example: 'Vacation — Portugal', description: 'Display name.' }) @IsString() @MinLength(1) @MaxLength(120) name: string;
    @ApiPropertyOptional({ enum: LeaveAccrualMethod, description: 'How days are granted (default `ANNUAL_UPFRONT`): `ANNUAL_UPFRONT` gives the full entitlement at the start of the period, `MONTHLY` accrues 1/12 per month started, `NONE` and `PER_HOURS_WORKED` grant nothing automatically; use adjustments instead.' }) @IsOptional() @IsEnum(LeaveAccrualMethod) accrual_method?: LeaveAccrualMethod;
    @ApiProperty({ example: 22, description: 'Days granted per leave year (0–366).' }) @IsNumber() @Min(0) @Max(366) annual_entitlement_days: number;
    @ApiPropertyOptional({ description: 'Prorate the entitlement for employees hired during the period.' }) @IsOptional() @IsBoolean() prorate_first_year?: boolean;
    @ApiPropertyOptional({ description: 'Extra days per full year of service since the hire date.', example: 1 }) @IsOptional() @IsNumber() @Min(0) seniority_bonus_days_per_year?: number;
    @ApiPropertyOptional({ description: 'Cap on the yearly entitlement including the seniority bonus.', example: 25 }) @IsOptional() @IsNumber() @Min(0) max_entitlement_days?: number;
    @ApiPropertyOptional({ description: 'Maximum unused days that may be carried over to the next period.', example: 5 }) @IsOptional() @IsNumber() @Min(0) carry_over_max_days?: number;
    @ApiPropertyOptional({ description: 'Months after the start of the new period when carried-over days expire.', example: 3 }) @IsOptional() @IsInt() @Min(0) carry_over_expiry_months?: number;
    @ApiPropertyOptional({ description: 'Allow the balance to go below zero without an insufficient-balance warning.' }) @IsOptional() @IsBoolean() allow_negative_balance?: boolean;
    @ApiPropertyOptional({ description: 'With `allow_negative_balance`: how far below zero the balance may go.', example: 3 }) @IsOptional() @IsNumber() @Min(0) max_negative_days?: number;
    @ApiPropertyOptional({ description: 'Month the leave year starts (1–12). Defaults to 1 (January).', example: 1 }) @IsOptional() @IsInt() @Min(1) @Max(12) period_start_month?: number;
    @ApiPropertyOptional({ description: 'Day of the month the leave year starts (1–31). Defaults to 1.', example: 1 }) @IsOptional() @IsInt() @Min(1) @Max(31) period_start_day?: number;
    @ApiPropertyOptional({ enum: EmploymentType, isArray: true, description: 'Employment types the default policy applies to. Empty means all.' }) @IsOptional() @IsArray() @IsEnum(EmploymentType, { each: true }) applies_to_types?: EmploymentType[];
    @ApiPropertyOptional({ description: 'Make this the default policy of the leave type (for its branch, or organization-wide). Clears the flag on the others.' }) @IsOptional() @IsBoolean() is_default?: boolean;
}
export class UpdateLeavePolicyDto extends PartialType(LeavePolicyDto) { }

export class AssignPolicyDto {
    @ApiProperty({ description: 'Employee to assign the policy to.' }) @IsUUID() employee_id: string;
    @ApiProperty({ description: 'Date the assignment starts, `YYYY-MM-DD`.', example: '2026-01-01' }) @IsDateString() effective_from: string;
}

export class HolidayDto {
    @ApiProperty({ description: 'Name of the holiday.', example: 'Christmas Day' }) @IsString() @MinLength(1) @MaxLength(120) name: string;
    @ApiProperty({ description: 'Date, `YYYY-MM-DD`. For recurring holidays the month and day repeat every year.', example: '2026-12-25' }) @IsDateString() date: string;
    @ApiPropertyOptional({ enum: CompanyHolidayKind, description: '`PUBLIC` for a public holiday, `COMPANY` for a company-specific day off.' }) @IsOptional() @IsEnum(CompanyHolidayKind) kind?: CompanyHolidayKind;
    @ApiPropertyOptional({ description: 'Counts as half a working day.' }) @IsOptional() @IsBoolean() is_half_day?: boolean;
    @ApiPropertyOptional({ description: 'Repeats every year on the same month and day.' }) @IsOptional() @IsBoolean() recurring?: boolean;
    @ApiPropertyOptional({ description: 'ISO 3166-1 alpha-2 country code.', example: 'PT' }) @IsOptional() @IsString() @MaxLength(2) country_code?: string;
    @ApiPropertyOptional({ type: [String], description: 'Branch IDs the holiday applies to. Empty or omitted means all branches.' }) @IsOptional() @IsArray() @IsUUID('all', { each: true }) applies_to_branch_ids?: string[];
}

export class UpdateHolidayDto extends PartialType(HolidayDto) { }

/** A branch-specific holiday (BranchHoliday); reduces capacity and leave days of that branch only. */
export class BranchHolidayDto {
    @ApiProperty({ description: 'Branch the holiday applies to.' }) @IsUUID() branch_id: string;
    @ApiProperty({ description: 'Name of the holiday.', example: 'Lisbon City Day' }) @IsString() @MinLength(1) @MaxLength(120) name: string;
    @ApiProperty({ description: 'Date, `YYYY-MM-DD`.', example: '2026-06-13' }) @IsDateString() date: string;
    @ApiPropertyOptional({ description: 'Repeats every year on the same month and day. Defaults to `false`.' }) @IsOptional() @IsBoolean() recurring?: boolean;
}

export class LeaveRequestDto {
    @ApiPropertyOptional({ description: 'Employee to request leave for, when acting on someone else\'s behalf (needs `employees.leave.manage_balances` over them). Omit for yourself.' }) @IsOptional() @IsUUID() employee_id?: string;
    @ApiProperty({ description: 'Leave type to request. Must be active and apply to the employee\'s employment type.' }) @IsUUID() leave_type_id: string;
    @ApiProperty({ example: '2026-12-21', description: 'First day of leave, `YYYY-MM-DD`.' }) @IsDateString() start_date: string;
    @ApiProperty({ example: '2026-12-24', description: 'Last day of leave, inclusive, `YYYY-MM-DD`. At most one year after `start_date`.' }) @IsDateString() end_date: string;
    @ApiPropertyOptional({ enum: LeaveDayPart, description: 'Part of the first day taken. Defaults to `FULL_DAY`; half days need a leave type that allows them.' }) @IsOptional() @IsEnum(LeaveDayPart) start_day_part?: LeaveDayPart;
    @ApiPropertyOptional({ enum: LeaveDayPart, description: 'Part of the last day taken. Defaults to `FULL_DAY`.' }) @IsOptional() @IsEnum(LeaveDayPart) end_day_part?: LeaveDayPart;
    @ApiPropertyOptional({ description: 'Reason shown to approvers.' }) @IsOptional() @IsString() @MaxLength(2000) reason?: string;
    @ApiPropertyOptional({ description: 'Colleague (employee ID) covering the work during the leave.' }) @IsOptional() @IsUUID() covering_employee_id?: string;
    @ApiPropertyOptional({ description: 'Supporting file in Documents, for example a medical certificate. Required by some leave types.' }) @IsOptional() @IsUUID() attachment_document_id?: string;
    @ApiPropertyOptional({ description: 'Send `false` to save the request as a `DRAFT` without submitting it. Defaults to `true`.' }) @IsOptional() @IsBoolean() submit?: boolean;
}

export class DecideLeaveDto {
    @ApiPropertyOptional({ description: 'Comment on the decision, stored on the approval step and shown to the employee.' }) @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class CancelLeaveDto {
    @ApiPropertyOptional({ description: 'Why the leave is cancelled. Also used as the reason of the balance reversal for approved leave.' }) @IsOptional() @IsString() @MaxLength(1000) cancellation_reason?: string;
}

export class AdjustBalanceDto {
    @ApiProperty({ example: 1.5, description: 'Days to add (positive) or remove (negative), between -366 and 366, not 0.' }) @IsNumber() @Min(-366) @Max(366) days: number;
    @ApiProperty({ description: 'Why the balance is adjusted (3–500 characters). Stored on the transaction and in the audit log.' }) @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export const LeaveRequestQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.nativeEnum(LeaveRequestStatus)).meta({ description: 'Only requests in these statuses. Comma-separated list.', example: 'PENDING,APPROVED' }),
    employee_id: z.string().uuid().optional().describe('Only requests of this employee.'),
    leave_type_id: z.string().uuid().optional().describe('Only requests of this leave type.'),
    from: z.string().date().optional().meta({ description: 'Only requests ending on or after this date (`YYYY-MM-DD`).', example: '2026-07-01' }),
    to: z.string().date().optional().meta({ description: 'Only requests starting on or before this date (`YYYY-MM-DD`).', example: '2026-07-31' }),
    mine: boolish.describe('`true` returns only your own requests.'),
    to_approve: boolish.describe('`true` returns only pending requests waiting for your decision (your approval queue).'),
});
export type LeaveRequestQuery = z.infer<typeof LeaveRequestQuerySchema>;

export const LeaveBalanceQuerySchema = BaseListQuerySchema.extend({
    employee_id: z.string().uuid().optional().describe('Only this employee.'),
    year: z.coerce.number().int().min(2000).max(2100).optional().meta({ description: 'Show the leave period that contains 1 July of this year. Defaults to the period containing today.', example: 2026 }),
    department_team_id: z.string().uuid().optional().describe('Only employees in this department (team ID).'),
});
export type LeaveBalanceQuery = z.infer<typeof LeaveBalanceQuerySchema>;

export const LeaveCalendarQuerySchema = z.object({
    from: z.string().date().meta({ description: 'First day of the calendar, inclusive (`YYYY-MM-DD`).', example: '2026-07-01' }),
    to: z.string().date().meta({ description: 'Last day of the calendar, inclusive (`YYYY-MM-DD`). At most 92 days after `from`.', example: '2026-09-30' }),
    team_id: z.string().uuid().optional().describe('Only employees in this department or team.'),
    branch_id: z.string().uuid().optional().describe('Only employees whose primary branch is this branch; also adds that branch\'s holidays.'),
});
export type LeaveCalendarQuery = z.infer<typeof LeaveCalendarQuerySchema>;

export const HolidayQuerySchema = z.object({
    year: z.coerce.number().int().min(2000).max(2100).optional().meta({ description: 'Only holidays in this year, plus all recurring holidays.', example: 2026 }),
    branch_id: z.string().uuid().optional().describe('Branch holidays only: only holidays of this branch. Ignored by the company holiday list.'),
});

/** Zod twin of LeaveRequestDto for the MCP tool. */
export const LeaveRequestSchema = z.object({
    employee_id: z.string().uuid().optional(),
    leave_type_id: z.string().uuid(),
    start_date: z.string().date(),
    end_date: z.string().date(),
    start_day_part: z.nativeEnum(LeaveDayPart).optional(),
    end_day_part: z.nativeEnum(LeaveDayPart).optional(),
    reason: z.string().max(2000).optional(),
    covering_employee_id: z.string().uuid().optional(),
    attachment_document_id: z.string().uuid().optional(),
    submit: z.boolean().optional(),
});

/** Zod twins of the remaining leave DTOs for MCP tools (same rules as the class DTOs). */
export const CancelLeaveSchema = z.object({ cancellation_reason: z.string().max(1000).optional() });

export const AdjustBalanceSchema = z.object({
    days: z.number().min(-366).max(366).describe('Days to add (positive) or remove (negative), not 0.'),
    reason: z.string().min(3).max(500),
});

export const LeaveTypeSchema = z.object({
    name: z.string().min(1).max(80),
    code: z.string().regex(/^[A-Z][A-Z0-9_]{1,15}$/).describe('Unique short code, e.g. VAC.'),
    category: z.nativeEnum(LeaveCategory),
    color: z.string().max(20).optional().describe('info, success, warning, danger, violet or neutral.'),
    is_paid: z.boolean().optional(),
    requires_approval: z.boolean().optional().describe('false approves submitted requests immediately.'),
    requires_attachment: z.boolean().optional(),
    attachment_after_days: z.number().int().min(0).optional(),
    allows_half_day: z.boolean().optional(),
    deducts_balance: z.boolean().optional(),
    min_notice_days: z.number().int().min(0).max(365).optional(),
    max_consecutive_days: z.number().int().min(1).max(730).optional(),
    applies_to_types: z.array(z.nativeEnum(EmploymentType)).optional().describe('Empty means all employment types.'),
    sort_order: z.number().int().optional(),
});
export const UpdateLeaveTypeSchema = LeaveTypeSchema.partial();

export const LeavePolicySchema = z.object({
    leave_type_id: z.string().uuid(),
    branch_id: z.string().uuid().optional().describe('Omit for an organization-wide policy.'),
    name: z.string().min(1).max(120),
    accrual_method: z.nativeEnum(LeaveAccrualMethod).optional(),
    annual_entitlement_days: z.number().min(0).max(366),
    prorate_first_year: z.boolean().optional(),
    seniority_bonus_days_per_year: z.number().min(0).optional(),
    max_entitlement_days: z.number().min(0).optional(),
    carry_over_max_days: z.number().min(0).optional(),
    carry_over_expiry_months: z.number().int().min(0).optional(),
    allow_negative_balance: z.boolean().optional(),
    max_negative_days: z.number().min(0).optional(),
    period_start_month: z.number().int().min(1).max(12).optional(),
    period_start_day: z.number().int().min(1).max(31).optional(),
    applies_to_types: z.array(z.nativeEnum(EmploymentType)).optional(),
    is_default: z.boolean().optional().describe('Make this the default policy of the leave type (for its branch); clears the flag on the others.'),
});
export const UpdateLeavePolicySchema = LeavePolicySchema.partial();

export const AssignPolicySchema = z.object({ employee_id: z.string().uuid(), effective_from: z.string().date() });

export const HolidaySchema = z.object({
    name: z.string().min(1).max(120),
    date: z.string().date(),
    kind: z.nativeEnum(CompanyHolidayKind).optional(),
    is_half_day: z.boolean().optional(),
    recurring: z.boolean().optional().describe('Repeats every year on the same month and day.'),
    country_code: z.string().max(2).optional(),
    applies_to_branch_ids: z.array(z.string().uuid()).optional().describe('Empty or omitted means all branches.'),
});
export const UpdateHolidaySchema = HolidaySchema.partial();

export const BranchHolidaySchema = z.object({
    branch_id: z.string().uuid(),
    name: z.string().min(1).max(120),
    date: z.string().date(),
    recurring: z.boolean().optional(),
});
