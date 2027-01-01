import { ApiProperty, ApiPropertyOptional, OmitType, PartialType, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import {
    EmployeeAvailabilityStatus, EmployeePositionChangeReason, EmployeeSeniorityLevel, EmployeeTerminationKind, EmployeeWorkLocation, EmploymentStatus, EmploymentType,
} from 'generated/prisma';
import { z } from 'zod';
import { zDateOrDateTime } from '../../common/people.params';

export class NewHireDto {
    @ApiProperty({ example: 'ana.costa@logiqdev.test', description: 'Email of the new hire. An invited user and member are created for it when they do not exist yet.' }) @IsEmail() email: string;
    @ApiProperty({ example: 'Ana', description: 'First name; also used as the legal first name unless `legal_first_name` is given.' }) @IsString() @MinLength(1) @MaxLength(80) first_name: string;
    @ApiProperty({ example: 'Costa', description: 'Last name; also used as the legal last name unless `legal_last_name` is given.' }) @IsString() @MinLength(1) @MaxLength(80) last_name: string;
}

export class CreateEmployeeDto {
    @ApiPropertyOptional({ description: 'Existing organization member to create the record for. Send either this or `new_hire`.' })
    @IsOptional() @IsUUID() membership_id?: string;

    @ApiPropertyOptional({ type: NewHireDto, description: 'Someone who has not joined yet: creates an invited member. Send either this or `membership_id`.' })
    @IsOptional() @ValidateNested() @Type(() => NewHireDto) new_hire?: NewHireDto;

    @ApiPropertyOptional({ description: 'Employee number, unique in the organization. Allocated from the numbering sequence (for example `EMP-0001`) when omitted.', example: 'EMP-0042' })
    @IsOptional() @IsString() @MaxLength(40) employee_number?: string;

    @ApiPropertyOptional({ description: 'Name the person goes by; shown as `name` across the app.' }) @IsOptional() @IsString() @MaxLength(120) preferred_name?: string;
    @ApiPropertyOptional({ description: 'Legal first name (personal data).' }) @IsOptional() @IsString() @MaxLength(120) legal_first_name?: string;
    @ApiPropertyOptional({ description: 'Legal last name (personal data).' }) @IsOptional() @IsString() @MaxLength(120) legal_last_name?: string;
    @ApiPropertyOptional({ description: 'Date of birth, `YYYY-MM-DD`. Personal data: needs `employees.personal_data.manage`.', example: '1990-04-17' }) @IsOptional() @IsDateString() date_of_birth?: string;
    @ApiPropertyOptional({ description: 'Gender, free text. Personal data: needs `employees.personal_data.manage`.' }) @IsOptional() @IsString() @MaxLength(40) gender?: string;
    @ApiPropertyOptional({ description: 'Nationality. Personal data: needs `employees.personal_data.manage`.' }) @IsOptional() @IsString() @MaxLength(80) nationality?: string;
    @ApiPropertyOptional({ description: 'National ID number. Personal data: needs `employees.personal_data.manage`.' }) @IsOptional() @IsString() @MaxLength(80) national_id_number?: string;
    @ApiPropertyOptional({ description: 'Tax ID. Personal data: needs `employees.personal_data.manage`.' }) @IsOptional() @IsString() @MaxLength(80) tax_id?: string;
    @ApiPropertyOptional({ description: 'Social security number. Personal data: needs `employees.personal_data.manage`.' }) @IsOptional() @IsString() @MaxLength(80) social_security_number?: string;
    @ApiPropertyOptional({ description: 'Bank account details as a free-form object (for example `iban`, `bic`, `bank_name`). Personal data: needs `employees.personal_data.manage`.', example: { iban: 'PT50000201231234567890154', bic: 'CGDIPTPL' } }) @IsOptional() @IsObject() bank_details?: Record<string, unknown>;
    @ApiPropertyOptional({ description: 'Work email. Defaults to the new hire\'s email when `new_hire` is used.' }) @IsOptional() @IsEmail() work_email?: string;
    @ApiPropertyOptional({ description: 'Work phone number.' }) @IsOptional() @IsString() @MaxLength(40) work_phone?: string;
    @ApiPropertyOptional({ description: 'Personal email. Personal data: needs `employees.personal_data.manage`.' }) @IsOptional() @IsEmail() personal_email?: string;
    @ApiPropertyOptional({ description: 'Personal phone number. Personal data: needs `employees.personal_data.manage`.' }) @IsOptional() @IsString() @MaxLength(40) personal_phone?: string;
    @ApiPropertyOptional({ description: 'Home address as a free-form object. Personal data: needs `employees.personal_data.manage`.', example: { line1: 'Rua Augusta 100', city: 'Lisbon', postal_code: '1100-053', country: 'PT' } }) @IsOptional() @IsObject() address?: Record<string, unknown>;

    @ApiPropertyOptional({ example: 'Senior Developer', description: 'Job title; also copied to the member\'s job title.' }) @IsOptional() @IsString() @MaxLength(120) job_title?: string;
    @ApiPropertyOptional({ description: 'Position name, when it differs from the job title.' }) @IsOptional() @IsString() @MaxLength(120) position?: string;
    @ApiPropertyOptional({ description: 'Functional role, free text.' }) @IsOptional() @IsString() @MaxLength(120) role?: string;
    @ApiPropertyOptional({ enum: EmployeeSeniorityLevel, description: 'Seniority level.' }) @IsOptional() @IsEnum(EmployeeSeniorityLevel) seniority_level?: EmployeeSeniorityLevel;
    @ApiPropertyOptional({ description: 'Department (team ID) the employee belongs to.' }) @IsOptional() @IsUUID() department_team_id?: string;
    @ApiPropertyOptional({ description: 'Primary branch ID. Drives branch scope and which branch holidays apply.' }) @IsOptional() @IsUUID() primary_branch_id?: string;
    @ApiPropertyOptional({ description: 'Employee ID of the direct manager. Must not create a reporting cycle.' }) @IsOptional() @IsUUID() manager_employee_id?: string;
    @ApiPropertyOptional({ enum: EmploymentStatus, description: 'Employment status. `ONBOARDING` on create starts the matching onboarding checklists.' }) @IsOptional() @IsEnum(EmploymentStatus) employment_status?: EmploymentStatus;
    @ApiPropertyOptional({ enum: EmploymentType, description: 'Employment type.' }) @IsOptional() @IsEnum(EmploymentType) employment_type?: EmploymentType;
    @ApiPropertyOptional({ enum: EmployeeWorkLocation, description: 'Where the employee usually works.' }) @IsOptional() @IsEnum(EmployeeWorkLocation) work_location?: EmployeeWorkLocation;
    @ApiPropertyOptional({ description: 'Hire date, `YYYY-MM-DD`. Also the start of the first position history entry.', example: '2026-02-01' }) @IsOptional() @IsDateString() hire_date?: string;
    @ApiPropertyOptional({ description: 'End of probation, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() probation_end_date?: string;
    @ApiPropertyOptional({ description: 'End of a fixed-term contract, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() contract_end_date?: string;
    @ApiPropertyOptional({ description: 'Notice period in days (0–365).' }) @IsOptional() @IsInt() @Min(0) @Max(365) notice_period_days?: number;
    @ApiPropertyOptional({ type: [String], description: 'Key responsibilities of the role.' }) @IsOptional() @IsArray() @IsString({ each: true }) responsibilities?: string[];
    @ApiPropertyOptional({ type: [String], description: 'Areas of expertise, shown on the profile.' }) @IsOptional() @IsArray() @IsString({ each: true }) areas_of_expertise?: string[];
    @ApiPropertyOptional({ type: [String], description: 'Technologies the employee works with.', example: ['TypeScript', 'NestJS', 'PostgreSQL'] }) @IsOptional() @IsArray() @IsString({ each: true }) technical_stack?: string[];
    @ApiPropertyOptional({ description: 'Short biography (up to 4,000 characters).' }) @IsOptional() @IsString() @MaxLength(4000) bio?: string;
    @ApiPropertyOptional({ description: 'Weekly capacity in hours (0–80), used for capacity planning when no work schedule is set.', example: 40 }) @IsOptional() @IsNumber() @Min(0) @Max(80) weekly_capacity_hours?: number;
    @ApiPropertyOptional({ description: 'Target billable utilization in percent (0–200).', example: 80 }) @IsOptional() @IsNumber() @Min(0) @Max(200) target_utilization_percent?: number;
    @ApiPropertyOptional({ description: 'IANA timezone.', example: 'Europe/Lisbon' }) @IsOptional() @IsString() @MaxLength(60) timezone?: string;
    @ApiPropertyOptional({ description: 'Whether the employee appears in the company directory.' }) @IsOptional() @IsBoolean() directory_visible?: boolean;
}

export class UpdateEmployeeDto extends PartialType(OmitType(CreateEmployeeDto, ['membership_id', 'new_hire'] as const)) { }

/** Self-service edit: only fields in EmployeeHrSettings.self_service_editable_fields (or the default list). */
export class UpdateOwnProfileDto {
    @ApiPropertyOptional({ description: 'Name you go by.' }) @IsOptional() @IsString() @MaxLength(120) preferred_name?: string;
    @ApiPropertyOptional({ description: 'Work phone number.' }) @IsOptional() @IsString() @MaxLength(40) work_phone?: string;
    @ApiPropertyOptional({ description: 'Personal email.' }) @IsOptional() @IsEmail() personal_email?: string;
    @ApiPropertyOptional({ description: 'Personal phone number.' }) @IsOptional() @IsString() @MaxLength(40) personal_phone?: string;
    @ApiPropertyOptional({ description: 'Home address as a free-form object.', example: { line1: 'Rua Augusta 100', city: 'Lisbon', country: 'PT' } }) @IsOptional() @IsObject() address?: Record<string, unknown>;
    @ApiPropertyOptional({ description: 'Short biography (up to 4,000 characters).' }) @IsOptional() @IsString() @MaxLength(4000) bio?: string;
    @ApiPropertyOptional({ description: 'IANA timezone.', example: 'Europe/Lisbon' }) @IsOptional() @IsString() @MaxLength(60) timezone?: string;
    @ApiPropertyOptional({ type: [String], description: 'Areas of expertise.' }) @IsOptional() @IsArray() @IsString({ each: true }) areas_of_expertise?: string[];
    @ApiPropertyOptional({ type: [String], description: 'Technologies you work with.' }) @IsOptional() @IsArray() @IsString({ each: true }) technical_stack?: string[];
    @ApiPropertyOptional({ description: 'Note shown next to your availability status.' }) @IsOptional() @IsString() @MaxLength(500) availability_note?: string;
    @ApiPropertyOptional({ description: 'Bank account details as a free-form object.' }) @IsOptional() @IsObject() bank_details?: Record<string, unknown>;
    @ApiPropertyOptional({ description: 'Nationality.' }) @IsOptional() @IsString() @MaxLength(80) nationality?: string;
    @ApiPropertyOptional({ description: 'Gender, free text.' }) @IsOptional() @IsString() @MaxLength(40) gender?: string;
    @ApiPropertyOptional({ description: 'Note to HR, stored with the change request when changes need approval. Not a profile field.' }) @IsOptional() @IsString() @MaxLength(1000) employee_note?: string;
}

export class ChangePositionDto {
    @ApiProperty({ description: 'Job title from `effective_from`.', example: 'Lead Developer' }) @IsString() @MinLength(1) @MaxLength(120) job_title: string;
    @ApiPropertyOptional({ description: 'Position name, when it differs from the job title.' }) @IsOptional() @IsString() @MaxLength(120) position?: string;
    @ApiPropertyOptional({ description: 'Functional role, free text.' }) @IsOptional() @IsString() @MaxLength(120) role?: string;
    @ApiPropertyOptional({ enum: EmployeeSeniorityLevel, description: 'New seniority level. Keeps the current one when omitted.' }) @IsOptional() @IsEnum(EmployeeSeniorityLevel) seniority_level?: EmployeeSeniorityLevel;
    @ApiPropertyOptional({ enum: EmploymentType, description: 'New employment type. Keeps the current one when omitted.' }) @IsOptional() @IsEnum(EmploymentType) employment_type?: EmploymentType;
    @ApiPropertyOptional({ description: 'New department (team ID). Keeps the current one when omitted.' }) @IsOptional() @IsUUID() department_team_id?: string;
    @ApiPropertyOptional({ description: 'New primary branch ID. Keeps the current one when omitted.' }) @IsOptional() @IsUUID() branch_id?: string;
    @ApiPropertyOptional({ nullable: true, description: 'New manager (employee ID). Omit to keep the current manager; send `null` to remove it.' }) @IsOptional() @IsUUID() manager_employee_id?: string | null;
    @ApiProperty({ description: 'Date the change takes effect, `YYYY-MM-DD`. Today or earlier updates the employee record immediately.', example: '2026-03-01' }) @IsDateString() effective_from: string;
    @ApiPropertyOptional({ enum: EmployeePositionChangeReason, description: 'Why the position changed. Defaults to `OTHER`.' }) @IsOptional() @IsEnum(EmployeePositionChangeReason) reason?: EmployeePositionChangeReason;
    @ApiPropertyOptional({ description: 'Free-text note stored on the position history entry.' }) @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class StartOffboardingDto {
    @ApiProperty({ description: 'Last day of employment, `YYYY-MM-DD`. A past date needs `termination_reason`.', example: '2026-06-30' }) @IsDateString() termination_date: string;
    @ApiProperty({ enum: EmployeeTerminationKind, description: 'How the employment ends.' }) @IsEnum(EmployeeTerminationKind) termination_kind: EmployeeTerminationKind;
    @ApiPropertyOptional({ description: 'Reason for leaving. Required when `termination_date` is in the past.' }) @IsOptional() @IsString() @MaxLength(2000) termination_reason?: string;
    @ApiPropertyOptional({ description: 'Whether the person may be rehired later.' }) @IsOptional() @IsBoolean() rehire_eligible?: boolean;
}

export class SetAvailabilityDto {
    @ApiProperty({ enum: EmployeeAvailabilityStatus, description: 'Availability status to set.' }) @IsEnum(EmployeeAvailabilityStatus) status: EmployeeAvailabilityStatus;
    @ApiPropertyOptional({ description: 'Start of the period (ISO 8601). Send together with `ends_at` to schedule the status; omit both to set the current status only.', example: '2026-07-01T00:00:00Z' }) @IsOptional() @IsDateString() starts_at?: string;
    @ApiPropertyOptional({ description: 'End of the period (ISO 8601). Must not be before `starts_at`.', example: '2026-07-05T23:59:59Z' }) @IsOptional() @IsDateString() ends_at?: string;
    @ApiPropertyOptional({ description: 'Whether the period covers whole days. Defaults to `true`.' }) @IsOptional() @IsBoolean() all_day?: boolean;
    @ApiPropertyOptional({ description: 'Note shown next to the status. Clears the current note when omitted and the status applies now.' }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

@ApiSchema({ name: 'EmployeeDecideChangeRequestDto' })
export class DecideChangeRequestDto {
    @ApiPropertyOptional({ description: 'Optional note explaining the decision, stored on the request.' }) @IsOptional() @IsString() @MaxLength(1000) decision_note?: string;
}

/** Zod twins for MCP tools (same rules as the class DTOs). */
const jsonObject = z.record(z.string(), z.unknown());

export const CreateEmployeeSchema = z.object({
    membership_id: z.string().uuid().optional().describe('Existing organization member to create the record for. Send either this or `new_hire`.'),
    new_hire: z.object({ email: z.string().email(), first_name: z.string().min(1).max(80), last_name: z.string().min(1).max(80) }).optional().describe('Someone who has not joined yet: creates an invited member.'),
    employee_number: z.string().max(40).optional(),
    preferred_name: z.string().max(120).optional(),
    legal_first_name: z.string().max(120).optional(),
    legal_last_name: z.string().max(120).optional(),
    date_of_birth: z.string().date().optional(),
    gender: z.string().max(40).optional(),
    nationality: z.string().max(80).optional(),
    national_id_number: z.string().max(80).optional(),
    tax_id: z.string().max(80).optional(),
    social_security_number: z.string().max(80).optional(),
    bank_details: jsonObject.optional().describe('Free-form object, for example `iban`, `bic`, `bank_name`.'),
    work_email: z.string().email().optional(),
    work_phone: z.string().max(40).optional(),
    personal_email: z.string().email().optional(),
    personal_phone: z.string().max(40).optional(),
    address: jsonObject.optional().describe('Free-form object, for example `line1`, `city`, `postal_code`, `country`.'),
    job_title: z.string().max(120).optional(),
    position: z.string().max(120).optional(),
    role: z.string().max(120).optional(),
    seniority_level: z.nativeEnum(EmployeeSeniorityLevel).optional(),
    department_team_id: z.string().uuid().optional(),
    primary_branch_id: z.string().uuid().optional(),
    manager_employee_id: z.string().uuid().optional(),
    employment_status: z.nativeEnum(EmploymentStatus).optional(),
    employment_type: z.nativeEnum(EmploymentType).optional(),
    work_location: z.nativeEnum(EmployeeWorkLocation).optional(),
    hire_date: z.string().date().optional(),
    probation_end_date: z.string().date().optional(),
    contract_end_date: z.string().date().optional(),
    notice_period_days: z.number().int().min(0).max(365).optional(),
    responsibilities: z.array(z.string()).optional(),
    areas_of_expertise: z.array(z.string()).optional(),
    technical_stack: z.array(z.string()).optional(),
    bio: z.string().max(4000).optional(),
    weekly_capacity_hours: z.number().min(0).max(80).optional(),
    target_utilization_percent: z.number().min(0).max(200).optional(),
    timezone: z.string().max(60).optional(),
    directory_visible: z.boolean().optional(),
});

export const UpdateEmployeeSchema = CreateEmployeeSchema.omit({ membership_id: true, new_hire: true }).partial().extend({ id: z.string().uuid() });

export const UpdateOwnProfileSchema = z.object({
    preferred_name: z.string().max(120).optional(),
    work_phone: z.string().max(40).optional(),
    personal_email: z.string().email().optional(),
    personal_phone: z.string().max(40).optional(),
    address: jsonObject.optional(),
    bio: z.string().max(4000).optional(),
    timezone: z.string().max(60).optional(),
    areas_of_expertise: z.array(z.string()).optional(),
    technical_stack: z.array(z.string()).optional(),
    availability_note: z.string().max(500).optional(),
    bank_details: jsonObject.optional(),
    nationality: z.string().max(80).optional(),
    gender: z.string().max(40).optional(),
    employee_note: z.string().max(1000).optional().describe('Note to HR, stored with the change request when changes need approval.'),
});

export const ChangePositionSchema = z.object({
    job_title: z.string().min(1).max(120),
    position: z.string().max(120).optional(),
    role: z.string().max(120).optional(),
    seniority_level: z.nativeEnum(EmployeeSeniorityLevel).optional(),
    employment_type: z.nativeEnum(EmploymentType).optional(),
    department_team_id: z.string().uuid().optional(),
    branch_id: z.string().uuid().optional(),
    manager_employee_id: z.string().uuid().nullable().optional().describe('Omit to keep the current manager; `null` removes it.'),
    effective_from: z.string().date().describe('Today or earlier updates the employee record at once; a future date only adds the history entry.'),
    reason: z.nativeEnum(EmployeePositionChangeReason).optional(),
    note: z.string().max(1000).optional(),
});

export const StartOffboardingSchema = z.object({
    termination_date: z.string().date().describe('Last day of employment. A past date needs `termination_reason`.'),
    termination_kind: z.nativeEnum(EmployeeTerminationKind),
    termination_reason: z.string().max(2000).optional(),
    rehire_eligible: z.boolean().optional(),
});

export const SetAvailabilitySchema = z.object({
    status: z.nativeEnum(EmployeeAvailabilityStatus),
    starts_at: zDateOrDateTime.optional().describe('Send with `ends_at` to schedule the status; omit both to set it now.'),
    ends_at: zDateOrDateTime.optional(),
    all_day: z.boolean().optional(),
    note: z.string().max(500).optional(),
});
