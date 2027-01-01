import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';
import { z } from 'zod';
import { SkillCategory, SkillProficiency } from 'generated/prisma';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsString, MinLength, MaxLength, IsOptional, IsEnum, IsUUID, IsNumber, Min, Max, IsBoolean, IsDateString, IsUrl } from 'class-validator';

export const SkillQuerySchema = BaseListQuerySchema.extend({
    category: z.nativeEnum(SkillCategory).optional().describe('Only skills in this category.'),
    archived: boolish.describe('`true` returns only archived skills; `false` or omitted returns only active ones.'),
});

export type SkillQuery = z.infer<typeof SkillQuerySchema>;

/** "Find people": every listed skill at a minimum proficiency (all-of), optionally only available people. */
export const SkillSearchSchema = BaseListQuerySchema.extend({
    skill_ids: csv(z.string().uuid()).meta({ description: 'Catalogue skill IDs to search for. Comma-separated list.', example: '3f1c9a2e-8b4d-4c1a-9e5f-2a7b6c8d9e01,7a2b4c6d-1e3f-4a5b-8c9d-0e1f2a3b4c5d' }),
    min_proficiency: z.nativeEnum(SkillProficiency).optional().describe('Minimum proficiency on each matched skill (that level or higher). Defaults to `BEGINNER`.'),
    match: z.enum(['all', 'any']).optional().default('all').describe('`all` (default): people who hold every listed skill; `any`: people who hold at least one.'),
});

export type SkillSearch = z.infer<typeof SkillSearchSchema>;

export class SkillDto {
    @ApiProperty({ example: 'React', description: 'Skill name. Its slug must be unique in the organization.' }) @IsString() @MinLength(1) @MaxLength(80) name: string;
    @ApiPropertyOptional({ enum: SkillCategory, description: 'Category of the skill.' }) @IsOptional() @IsEnum(SkillCategory) category?: SkillCategory;
    @ApiPropertyOptional({ description: 'Short description.' }) @IsOptional() @IsString() @MaxLength(500) description?: string;
    @ApiPropertyOptional({ description: 'Parent skill, to group skills (for example React under JavaScript).' }) @IsOptional() @IsUUID() parent_skill_id?: string;
}

export class UpdateSkillDto extends PartialType(SkillDto) { }

export class EmployeeSkillDto {
    @ApiProperty({ description: 'Catalogue skill. Ignored when updating an existing employee skill.' }) @IsUUID() skill_id: string;
    @ApiPropertyOptional({ enum: SkillProficiency, description: 'Proficiency level, from `BEGINNER` to `EXPERT`.' }) @IsOptional() @IsEnum(SkillProficiency) proficiency?: SkillProficiency;
    @ApiPropertyOptional({ description: 'Years of experience (0–60).', example: 4 }) @IsOptional() @IsNumber() @Min(0) @Max(60) years_experience?: number;
    @ApiPropertyOptional({ description: 'Primary skills are listed first and shown on directory cards.' }) @IsOptional() @IsBoolean() is_primary?: boolean;
    @ApiPropertyOptional({ description: 'When the skill was last used, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() last_used_on?: string;
    @ApiPropertyOptional({ description: 'Free-text notes.' }) @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class UpdateEmployeeSkillDto extends PartialType(EmployeeSkillDto) { }

export class CertificationDto {
    @ApiProperty({ description: 'Name of the certification.', example: 'AWS Certified Solutions Architect – Associate' }) @IsString() @MinLength(1) @MaxLength(160) name: string;
    @ApiPropertyOptional({ description: 'Catalogue skill the certification proves.' }) @IsOptional() @IsUUID() skill_id?: string;
    @ApiPropertyOptional({ description: 'Issuing organization.', example: 'Amazon Web Services' }) @IsOptional() @IsString() @MaxLength(120) issuer?: string;
    @ApiPropertyOptional({ description: 'Credential or certificate number.' }) @IsOptional() @IsString() @MaxLength(120) credential_id?: string;
    @ApiPropertyOptional({ description: 'Public URL to verify the credential.' }) @IsOptional() @IsUrl() credential_url?: string;
    @ApiPropertyOptional({ description: 'Issue date, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() issued_on?: string;
    @ApiPropertyOptional({ description: 'Expiry date, `YYYY-MM-DD`.' }) @IsOptional() @IsDateString() expires_on?: string;
    @ApiPropertyOptional({ description: 'Free-text notes.' }) @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

/** Zod twins for MCP tools (same rules as the class DTOs). */
export const SkillSchema = z.object({
    name: z.string().min(1).max(80),
    category: z.nativeEnum(SkillCategory).optional(),
    description: z.string().max(500).optional(),
    parent_skill_id: z.string().uuid().optional(),
});
export const UpdateSkillSchema = SkillSchema.partial();

export const EmployeeSkillSchema = z.object({
    skill_id: z.string().uuid().describe('Catalogue skill.'),
    proficiency: z.nativeEnum(SkillProficiency).optional(),
    years_experience: z.number().min(0).max(60).optional(),
    is_primary: z.boolean().optional(),
    last_used_on: z.string().date().optional(),
    notes: z.string().max(500).optional(),
});
export const UpdateEmployeeSkillSchema = EmployeeSkillSchema.omit({ skill_id: true }).partial();

export const CertificationSchema = z.object({
    name: z.string().min(1).max(160),
    skill_id: z.string().uuid().optional(),
    issuer: z.string().max(120).optional(),
    credential_id: z.string().max(120).optional(),
    credential_url: z.string().url().optional(),
    issued_on: z.string().date().optional(),
    expires_on: z.string().date().optional(),
    notes: z.string().max(1000).optional(),
});
