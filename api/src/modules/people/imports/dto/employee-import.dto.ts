import { z } from 'zod';
import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength, IsObject, IsBoolean } from 'class-validator';

export const EmployeeImportMappingSchema = z.object({ id: z.string().uuid(), columns: z.record(z.string(), z.string()), update_existing: z.boolean().optional() });

export class UploadEmployeeImportDto {
    @ApiPropertyOptional({ description: 'Original file name, shown in the import history. Defaults to `employees.csv`.', example: 'staff-2026.csv' }) @IsOptional() @IsString() @MaxLength(200) file_name?: string;
    @ApiProperty({ description: 'Contents of the CSV file as text: UTF-8, comma, semicolon or tab separated, header row first. At most 5 MB and 5,000 data rows.', example: 'Email,First name,Last name,Job title\nana.costa@example.com,Ana,Costa,Designer' }) @IsString() @MinLength(1) @MaxLength(5_300_000) csv: string;
}

export class EmployeeImportMappingDto {
    @ApiProperty({ description: 'Maps CSV header names to employee field keys (from List importable fields). Unknown field keys are ignored; one column must map to `email`.', example: { 'E-mail': 'email', 'First name': 'first_name', Department: 'department', 'Reports to': 'manager_email' } }) @IsObject() columns: Record<string, string>;
    @ApiPropertyOptional({ description: 'Update employees that already exist (matched by work or member email, or employee number) instead of skipping them. Needs `employees.employees.update`.' }) @IsOptional() @IsBoolean() update_existing?: boolean;
}

export const UploadEmployeeImportSchema = z.object({
    file_name: z.string().max(200).optional().describe('Shown in the import history. Defaults to employees.csv.'),
    csv: z.string().min(1).max(5_300_000).describe('CSV text: UTF-8, comma, semicolon or tab separated, header row first. At most 5 MB and 5,000 data rows.'),
});
