import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { AttendanceBreakKind, AttendanceSource, AttendanceStatus, EmployeeWorkLocation } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';
import { zDateOrDateTime } from '../../common/people.params';

export class ClockInDto {
    @ApiPropertyOptional({ enum: EmployeeWorkLocation, description: 'Where you work today. Defaults to your usual work location.' }) @IsOptional() @IsEnum(EmployeeWorkLocation) work_location?: EmployeeWorkLocation;
    @ApiPropertyOptional({ enum: AttendanceSource, description: 'Device or channel used. Defaults to `WEB`; must be one of the clock sources allowed in HR settings.' }) @IsOptional() @IsEnum(AttendanceSource) source?: AttendanceSource;
    @ApiPropertyOptional({ description: 'Note stored on the session.' }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ClockOutDto {
    @ApiPropertyOptional({ enum: AttendanceSource, description: 'Device or channel used. Defaults to `WEB`.' }) @IsOptional() @IsEnum(AttendanceSource) source?: AttendanceSource;
    @ApiPropertyOptional({ description: 'Note stored on the session; keeps the clock-in note when omitted.' }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class BreakDto {
    @ApiPropertyOptional({ enum: AttendanceBreakKind, description: 'Defaults to `UNPAID`. Unpaid breaks are subtracted from worked time; paid breaks are not.' }) @IsOptional() @IsEnum(AttendanceBreakKind) kind?: AttendanceBreakKind;
}

export class ManualAttendanceDto {
    @ApiProperty({ description: 'Employee the entry is for.' }) @IsUUID() employee_id: string;
    @ApiProperty({ description: 'Clock-in time (ISO 8601). Its date picks the attendance day.', example: '2026-03-02T08:58:00Z' }) @IsDateString() clock_in_at: string;
    @ApiProperty({ description: 'Clock-out time (ISO 8601). Must be after `clock_in_at`.', example: '2026-03-02T17:30:00Z' }) @IsDateString() clock_out_at: string;
    @ApiPropertyOptional({ enum: EmployeeWorkLocation, description: 'Work location of the session. Defaults to the record\'s or the employee\'s usual location.' }) @IsOptional() @IsEnum(EmployeeWorkLocation) work_location?: EmployeeWorkLocation;
    @ApiProperty({ description: 'Why the entry is made by hand (3–500 characters). Stored as the session note and in the audit log.' }) @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export class EditSessionDto {
    @ApiPropertyOptional({ description: 'Corrected clock-in time (ISO 8601). Keeps the current time when omitted.' }) @IsOptional() @IsDateString() clock_in_at?: string;
    @ApiPropertyOptional({ description: 'Corrected clock-out time (ISO 8601). Must be after the clock-in time.' }) @IsOptional() @IsDateString() clock_out_at?: string;
    @ApiProperty({ description: 'Why the times are corrected (3–500 characters). Stored in the audit log.' }) @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export class EditRecordDto {
    @ApiPropertyOptional({ enum: AttendanceStatus, description: 'New status of the day.' }) @IsOptional() @IsEnum(AttendanceStatus) status?: AttendanceStatus;
    @ApiPropertyOptional({ enum: EmployeeWorkLocation, description: 'Work location of the day.' }) @IsOptional() @IsEnum(EmployeeWorkLocation) work_location?: EmployeeWorkLocation;
    @ApiPropertyOptional({ description: 'Note on the record.' }) @IsOptional() @IsString() @MaxLength(1000) note?: string;
    @ApiProperty({ description: 'Why the record is changed (3–500 characters). Stored in the audit log.' }) @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export const AttendanceQuerySchema = BaseListQuerySchema.extend({
    from: z.string().date().optional().meta({ description: 'First day, inclusive (`YYYY-MM-DD`). Defaults to 13 days before `to`.', example: '2026-03-01' }),
    to: z.string().date().optional().meta({ description: 'Last day, inclusive (`YYYY-MM-DD`). Defaults to today.', example: '2026-03-14' }),
    employee_id: z.string().uuid().optional().describe('Only records of this employee.'),
    status: z.nativeEnum(AttendanceStatus).optional().describe('Only records in this status.'),
    team_id: z.string().uuid().optional().describe('Only employees in this department (team ID).'),
});
export type AttendanceQuery = z.infer<typeof AttendanceQuerySchema>;

export const AttendanceBoardQuerySchema = z.object({
    date: z.string().date().optional().meta({ description: 'Day to show (`YYYY-MM-DD`). Defaults to today.', example: '2026-03-02' }),
    team_id: z.string().uuid().optional().describe('Only employees in this department (team ID).'),
});
export type AttendanceBoardQuery = z.infer<typeof AttendanceBoardQuerySchema>;

/** Zod twins for MCP tools (same rules as the class DTOs). */
export const BreakSchema = z.object({
    kind: z.nativeEnum(AttendanceBreakKind).optional().describe('Defaults to UNPAID. Unpaid breaks are subtracted from worked time.'),
});

export const ManualAttendanceSchema = z.object({
    employee_id: z.string().uuid(),
    clock_in_at: zDateOrDateTime.describe('ISO 8601; its date picks the attendance day.'),
    clock_out_at: zDateOrDateTime.describe('ISO 8601; must be after `clock_in_at`.'),
    work_location: z.nativeEnum(EmployeeWorkLocation).optional(),
    reason: z.string().min(3).max(500).describe('Why the entry is made by hand; stored as the session note and in the audit log.'),
});

export const EditSessionSchema = z.object({
    clock_in_at: zDateOrDateTime.optional(),
    clock_out_at: zDateOrDateTime.optional().describe('Setting it on an open session closes it.'),
    reason: z.string().min(3).max(500),
});

export const EditRecordSchema = z.object({
    status: z.nativeEnum(AttendanceStatus).optional(),
    work_location: z.nativeEnum(EmployeeWorkLocation).optional(),
    note: z.string().max(1000).optional(),
    reason: z.string().min(3).max(500),
});
