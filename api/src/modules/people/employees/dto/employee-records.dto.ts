import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import {
    CompensationComponentKind, CompensationFrequency, EmployeeDocumentCategory, EmployeeDocumentStatus, EmployeeEquipmentCondition, EmployeeEquipmentType, EmployeePayType,
    EmployeeScheduleType, EmployeeWorkLocation, EmploymentType, HrNoteCategory, HrNoteSeverity, HrNoteVisibility, LanguageProficiency,
} from 'generated/prisma';

export class EmergencyContactDto {
    @ApiProperty({ description: 'Full name of the contact.', example: 'Maria Costa' }) @IsString() @MinLength(1) @MaxLength(120) name: string;
    @ApiPropertyOptional({ description: 'Relationship to the employee.', example: 'Spouse' }) @IsOptional() @IsString() @MaxLength(60) relationship?: string;
    @ApiProperty({ description: 'Phone number to call in an emergency.', example: '+351 912 345 678' }) @IsString() @MinLength(3) @MaxLength(40) phone: string;
    @ApiPropertyOptional({ description: 'Email of the contact.' }) @IsOptional() @IsEmail() email?: string;
    @ApiPropertyOptional({ description: 'Marks this as the primary contact; the flag is removed from the employee\'s other contacts.' }) @IsOptional() @IsBoolean() is_primary?: boolean;
}
export class UpdateEmergencyContactDto extends PartialType(EmergencyContactDto) { }

export class CompensationComponentDto {
    @ApiProperty({ enum: CompensationComponentKind, description: 'Kind of component.' }) @IsEnum(CompensationComponentKind) kind: CompensationComponentKind;
    @ApiProperty({ description: 'Label of the component.', example: 'Health insurance' }) @IsString() @MaxLength(120) name: string;
    @ApiPropertyOptional({ description: 'Fixed amount per month, in the record\'s currency. Takes precedence over `percent_of_base`.', example: 120 }) @IsOptional() @IsNumber() @Min(0) amount?: number;
    @ApiPropertyOptional({ description: 'Amount as a percentage of the monthly base (0–100), used when `amount` is not set.', example: 23.75 }) @IsOptional() @IsNumber() @Min(0) @Max(100) percent_of_base?: number;
    @ApiPropertyOptional({ enum: CompensationFrequency, description: 'How often the component is paid.' }) @IsOptional() @IsEnum(CompensationFrequency) frequency?: CompensationFrequency;
    @ApiPropertyOptional({ description: '`true` when the amount is paid to the employee (for example an allowance). Components not paid to the employee count as employer cost.' }) @IsOptional() @IsBoolean() paid_to_employee?: boolean;
}

export class CompensationDto {
    @ApiProperty({ description: 'Date the compensation takes effect, `YYYY-MM-DD`. The previous open record ends the day before.', example: '2026-01-01' }) @IsDateString() effective_from: string;
    @ApiProperty({ enum: EmploymentType, description: 'Employment type this compensation applies to.' }) @IsEnum(EmploymentType) employment_type: EmploymentType;
    @ApiProperty({ enum: EmployeePayType, description: 'How `base_amount` is expressed: per month, per hour, per day or per project.' }) @IsEnum(EmployeePayType) pay_type: EmployeePayType;
    @ApiProperty({ example: 4200, description: 'Base pay in `currency`, per the unit given by `pay_type`.' }) @IsNumber() @Min(0) base_amount: number;
    @ApiProperty({ example: 'EUR', description: 'ISO 4217 currency code of the pay.' }) @Matches(/^[A-Z]{3}$/) currency: string;
    @ApiPropertyOptional({ description: 'Monthly employer cost on top of the base. Calculated from the components not paid to the employee when omitted.' }) @IsOptional() @IsNumber() @Min(0) employer_cost_monthly?: number;
    @ApiPropertyOptional({ description: 'Internal cost per hour. Calculated from the total monthly cost and contracted hours when omitted.', example: 32.5 }) @IsOptional() @IsNumber() @Min(0) cost_rate_hourly?: number;
    @ApiPropertyOptional({ description: 'Default hourly rate billed to clients for this person.', example: 85 }) @IsOptional() @IsNumber() @Min(0) billing_rate_default?: number;
    @ApiPropertyOptional({ description: 'ISO 4217 currency code of `billing_rate_default`.', example: 'EUR' }) @IsOptional() @Matches(/^[A-Z]{3}$/) billing_currency?: string;
    @ApiPropertyOptional({ description: 'Contracted hours per week (0–80). Used to convert hourly pay and to derive the hourly cost; defaults to the employee\'s weekly capacity or 40.', example: 40 }) @IsOptional() @IsNumber() @Min(0) @Max(80) contracted_weekly_hours?: number;
    @ApiPropertyOptional({ description: 'Description of the bonus scheme.' }) @IsOptional() @IsString() @MaxLength(2000) bonus_scheme?: string;
    @ApiPropertyOptional({ description: 'Description of the commission scheme.' }) @IsOptional() @IsString() @MaxLength(2000) commission_scheme?: string;
    @ApiPropertyOptional({ description: 'Reason for the change, for example "Annual review".' }) @IsOptional() @IsString() @MaxLength(500) reason?: string;
    @ApiPropertyOptional({ description: 'Internal notes.' }) @IsOptional() @IsString() @MaxLength(2000) notes?: string;
    @ApiPropertyOptional({ type: [CompensationComponentDto], description: 'Additional components (up to 30), kept in the order sent.' }) @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => CompensationComponentDto) components?: CompensationComponentDto[];
}

export class EquipmentDto {
    @ApiProperty({ enum: EmployeeEquipmentType, description: 'Kind of equipment.' }) @IsEnum(EmployeeEquipmentType) asset_type: EmployeeEquipmentType;
    @ApiProperty({ description: 'Name or model of the item.', example: 'MacBook Pro 14"' }) @IsString() @MinLength(1) @MaxLength(120) name: string;
    @ApiPropertyOptional({ description: 'Serial or asset number.' }) @IsOptional() @IsString() @MaxLength(120) serial_number?: string;
    @ApiProperty({ description: 'Date the item was handed over, `YYYY-MM-DD`.', example: '2026-02-01' }) @IsDateString() assigned_on: string;
    @ApiPropertyOptional({ description: 'Date the item is expected back, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() expected_return_on?: string;
    @ApiPropertyOptional({ enum: EmployeeEquipmentCondition, description: 'Condition of the item.' }) @IsOptional() @IsEnum(EmployeeEquipmentCondition) condition?: EmployeeEquipmentCondition;
    @ApiPropertyOptional({ description: 'Free-text notes.' }) @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}
export class UpdateEquipmentDto extends PartialType(EquipmentDto) {
    @ApiPropertyOptional({ description: 'Date the item was returned, `YYYY-MM-DD`. Setting it marks the item returned.' }) @IsOptional() @IsDateString() returned_on?: string;
}

export class EmployeeDocumentDto {
    @ApiProperty({ enum: EmployeeDocumentCategory, description: 'Kind of HR document.' }) @IsEnum(EmployeeDocumentCategory) category: EmployeeDocumentCategory;
    @ApiProperty({ description: 'Title of the document.', example: 'Employment contract 2026' }) @IsString() @MinLength(1) @MaxLength(200) title: string;
    @ApiPropertyOptional({ description: 'Longer description.' }) @IsOptional() @IsString() @MaxLength(2000) description?: string;
    @ApiPropertyOptional({ enum: EmployeeDocumentStatus, description: 'Status. Defaults to `UPLOADED` when `document_id` is given, otherwise `REQUESTED`.' }) @IsOptional() @IsEnum(EmployeeDocumentStatus) status?: EmployeeDocumentStatus;
    @ApiPropertyOptional({ description: 'ID of the stored file in Documents.' }) @IsOptional() @IsUUID() document_id?: string;
    @ApiPropertyOptional({ description: 'Deadline for a requested document, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() due_date?: string;
    @ApiPropertyOptional({ description: 'Start of validity, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() valid_from?: string;
    @ApiPropertyOptional({ description: 'Expiry date, `YYYY-MM-DD` (for example of an ID or certification).' }) @IsOptional() @IsDateString() expires_on?: string;
    @ApiPropertyOptional({ description: 'Whether the employee can see the document on their own profile.' }) @IsOptional() @IsBoolean() employee_visible?: boolean;
    @ApiPropertyOptional({ description: 'Confidential documents are never shown to the employee, even when `employee_visible` is set.' }) @IsOptional() @IsBoolean() is_confidential?: boolean;
    @ApiPropertyOptional({ description: 'Free-text note.' }) @IsOptional() @IsString() @MaxLength(2000) note?: string;
}
export class UpdateEmployeeDocumentDto extends PartialType(EmployeeDocumentDto) {
    @ApiPropertyOptional({ description: 'Why the document was rejected (with status `REJECTED`).' }) @IsOptional() @IsString() @MaxLength(1000) rejection_reason?: string;
}

export class HrNoteDto {
    @ApiPropertyOptional({ enum: HrNoteCategory, description: 'Kind of note.' }) @IsOptional() @IsEnum(HrNoteCategory) category?: HrNoteCategory;
    @ApiPropertyOptional({ enum: HrNoteVisibility, description: 'Who can read the note: `HR_ONLY` (hidden from managers reading through their reporting line), `HR_AND_MANAGERS`, or `EMPLOYEE_VISIBLE` (the employee sees it too).' }) @IsOptional() @IsEnum(HrNoteVisibility) visibility?: HrNoteVisibility;
    @ApiPropertyOptional({ enum: HrNoteSeverity, description: 'Severity, for warnings.' }) @IsOptional() @IsEnum(HrNoteSeverity) severity?: HrNoteSeverity;
    @ApiPropertyOptional({ description: 'Short title.' }) @IsOptional() @IsString() @MaxLength(200) title?: string;
    @ApiProperty({ description: 'Body of the note (up to 20,000 characters).' }) @IsString() @MinLength(1) @MaxLength(20000) body: string;
    @ApiPropertyOptional({ description: 'Date the event described happened, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() occurred_on?: string;
    @ApiPropertyOptional({ description: 'Ask the employee to acknowledge the note. Only takes effect with `EMPLOYEE_VISIBLE`.' }) @IsOptional() @IsBoolean() requires_acknowledgement?: boolean;
    @ApiPropertyOptional({ description: 'Pinned notes are listed first.' }) @IsOptional() @IsBoolean() pinned?: boolean;
}
export class UpdateHrNoteDto extends PartialType(HrNoteDto) { }

export class LanguageDto {
    @ApiProperty({ example: 'Portuguese', description: 'Language name. One entry per language per employee.' }) @IsString() @MinLength(1) @MaxLength(60) language: string;
    @ApiPropertyOptional({ enum: LanguageProficiency, description: 'Proficiency level.' }) @IsOptional() @IsEnum(LanguageProficiency) proficiency?: LanguageProficiency;
    @ApiPropertyOptional({ description: 'Marks the employee\'s primary language.' }) @IsOptional() @IsBoolean() is_primary?: boolean;
}

export class ScheduleDayDto {
    @ApiProperty({ description: 'Day of the week: 0 = Sunday … 6 = Saturday. Each weekday may appear once.' }) @IsInt() @Min(0) @Max(6) weekday: number;
    @ApiPropertyOptional({ example: '09:00', description: 'Start time, `HH:MM`.' }) @IsOptional() @Matches(/^\d{2}:\d{2}$/) starts_at?: string;
    @ApiPropertyOptional({ example: '17:30', description: 'End time, `HH:MM`.' }) @IsOptional() @Matches(/^\d{2}:\d{2}$/) ends_at?: string;
    @ApiPropertyOptional({ description: 'Unpaid break in minutes (0–240). Defaults to 0.' }) @IsOptional() @IsInt() @Min(0) @Max(240) break_minutes?: number;
    @ApiProperty({ description: 'Expected working hours that day (0–24).', example: 8 }) @IsNumber() @Min(0) @Max(24) hours: number;
    @ApiPropertyOptional({ enum: EmployeeWorkLocation, description: 'Where the employee works that day.' }) @IsOptional() @IsEnum(EmployeeWorkLocation) work_location?: EmployeeWorkLocation;
}

export class WorkScheduleDto {
    @ApiPropertyOptional({ description: 'Name of the schedule.', example: 'Standard 40h' }) @IsOptional() @IsString() @MaxLength(80) name?: string;
    @ApiPropertyOptional({ enum: EmployeeScheduleType, description: 'Schedule type. Defaults to `FIXED`.' }) @IsOptional() @IsEnum(EmployeeScheduleType) schedule_type?: EmployeeScheduleType;
    @ApiProperty({ description: 'Date the schedule takes effect, `YYYY-MM-DD`.', example: '2026-01-05' }) @IsDateString() effective_from: string;
    @ApiPropertyOptional({ description: 'IANA timezone of the times.', example: 'Europe/Lisbon' }) @IsOptional() @IsString() @MaxLength(60) timezone?: string;
    @ApiPropertyOptional({ enum: EmployeeWorkLocation, description: 'Default work location. Defaults to `OFFICE`.' }) @IsOptional() @IsEnum(EmployeeWorkLocation) work_location?: EmployeeWorkLocation;
    @ApiProperty({ type: [ScheduleDayDto], description: 'Working days (up to 7). Days left out are days off; `weekly_hours` is the sum of `hours`.' }) @IsArray() @ArrayMaxSize(7) @ValidateNested({ each: true }) @Type(() => ScheduleDayDto) days: ScheduleDayDto[];
}
