import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsEnum, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { BranchKind, BranchStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export class CreateBranchDto {
    @ApiProperty({ example: 'Athens office', description: 'Display name of the branch.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, example: 'ATH', description: 'Short code, unique within the organization: 1 to 20 letters, digits, `-` or `_`.' })
    @IsOptional()
    @Matches(/^[A-Za-z0-9_-]{1,20}$/, { message: 'code must be 1–20 letters, digits, - or _' })
    code?: string;

    @ApiProperty({ enum: BranchKind, required: false, description: 'What the branch represents: `OPERATIONAL`, `OFFICE`, `REGIONAL_UNIT`, `SUBSIDIARY_REFERENCE`, `SERVICE_CENTER` or `REMOTE`. Informational; it never implies legal status.' })
    @IsOptional()
    @IsEnum(BranchKind)
    kind?: BranchKind;

    @ApiProperty({ enum: BranchStatus, required: false, description: 'Operating status: `ACTIVE`, `PLANNED`, `TEMPORARILY_CLOSED`, `SUSPENDED` or `ARCHIVED`. Use the archive endpoint to archive a branch.' })
    @IsOptional()
    @IsEnum(BranchStatus)
    status?: BranchStatus;

    @ApiProperty({ required: false, nullable: true, description: 'ID of the parent branch. Must be an active branch of the organization. `null` or omitted for a top-level branch.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    parent_branch_id?: string | null;

    @ApiProperty({ required: false, description: '`true` to make this the headquarters. The organization has at most one; the flag moves from the current headquarters.' })
    @IsOptional()
    @IsBoolean()
    is_headquarters?: boolean;

    @ApiProperty({ required: false, example: 'GR', description: 'Country as an ISO 3166-1 alpha-2 code.' })
    @IsOptional()
    @IsString()
    @MaxLength(2)
    country?: string;

    @ApiProperty({ required: false, description: 'Region, state or province.' })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    region?: string;

    @ApiProperty({ required: false, description: 'City.' })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    city?: string;

    @ApiProperty({ required: false, description: 'Contact phone number of the branch.' })
    @IsOptional()
    @IsString()
    @MaxLength(40)
    phone?: string;

    @ApiProperty({ required: false, description: 'Contact email of the branch. Send an empty string to clear it.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== '')
    @IsEmail()
    email?: string;

    @ApiProperty({ required: false, example: 'Europe/Athens', description: 'IANA time zone of the branch.' })
    @IsOptional()
    @IsString()
    @MaxLength(64)
    timezone?: string;

    @ApiProperty({ required: false, example: 'EUR', description: 'Default currency as a 3-letter ISO 4217 code.' })
    @IsOptional()
    @Matches(/^[A-Z]{3}$/, { message: 'currency must be a 3-letter ISO code' })
    currency?: string;

    @ApiProperty({ required: false, description: 'Cost center code used for accounting and reporting.' })
    @IsOptional()
    @IsString()
    @MaxLength(40)
    cost_center_code?: string;

    @ApiProperty({ required: false, description: 'First day of the week for calendars and reports: 1 = Monday through 7 = Sunday.', example: 1 })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(7)
    week_start?: number;
}

export class UpdateBranchDto extends PartialType(CreateBranchDto) { }

/** Same fields and limits as `CreateBranchDto` (used by the MCP tools). */
export const CreateBranchSchema = z.object({
    name: z.string().min(1).max(120),
    code: z.string().regex(/^[A-Za-z0-9_-]{1,20}$/).optional().describe('Short code, unique within the organization.'),
    kind: z.nativeEnum(BranchKind).optional(),
    status: z.nativeEnum(BranchStatus).optional().describe('Operating status. Use organizations_branches_archive to archive.'),
    parent_branch_id: z.string().uuid().nullable().optional().describe('Parent branch; null for a top-level branch.'),
    is_headquarters: z.boolean().optional().describe('true moves the headquarters flag to this branch.'),
    country: z.string().max(2).optional().describe('ISO 3166-1 alpha-2 code.'),
    region: z.string().max(120).optional(),
    city: z.string().max(120).optional(),
    phone: z.string().max(40).optional(),
    email: z.union([z.string().email(), z.literal('')]).optional().describe('Empty string clears it.'),
    timezone: z.string().max(64).optional().describe('IANA time zone.'),
    currency: z.string().regex(/^[A-Z]{3}$/).optional().describe('3-letter ISO 4217 code.'),
    cost_center_code: z.string().max(40).optional(),
    week_start: z.number().int().min(1).max(7).optional().describe('1 = Monday through 7 = Sunday.'),
});
/** Same fields as `UpdateBranchDto`. */
export const UpdateBranchSchema = CreateBranchSchema.partial();

export const BranchQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(BranchStatus).optional().describe('Only branches with this status.'),
    kind: z.nativeEnum(BranchKind).optional().describe('Only branches of this kind.'),
    archived: boolish.describe('`true` to list only archived branches. By default only non-archived branches are returned.'),
    limit: z.coerce.number().int().min(1).max(500).optional().default(200).describe('Page size, 1 to 500. Defaults to 200.'),
});
export type BranchQuery = z.infer<typeof BranchQuerySchema>;
