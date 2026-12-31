import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsEnum, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, MinLength } from 'class-validator';
import { CrmCompanyType } from 'generated/prisma';
import { z } from 'zod';
import { INDUSTRIES, type Industry } from '@/shared/constants/industries';
import { CustomFieldValuesSchema } from '../../custom-fields/dto/custom-field.dto';

export class CreateCompanyDto {
    @ApiProperty({ example: 'Acme Digital', description: 'Display name of the company (1–200 characters). Used for duplicate detection.' })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    name: string;

    @ApiProperty({ required: false, description: 'Registered legal name, when different from the display name.' }) @IsOptional() @IsString() @MaxLength(200) legal_name?: string;
    @ApiProperty({ enum: CrmCompanyType, required: false, description: 'Relationship with the company. Becoming `CUSTOMER` for the first time sets `customer_since`.' }) @IsOptional() @IsEnum(CrmCompanyType) type?: CrmCompanyType;
    @ApiProperty({ required: false, description: 'Parent company in a group structure. A company cannot be its own parent.' }) @IsOptional() @IsUUID() parent_company_id?: string;
    @ApiProperty({ required: false, description: 'Lifecycle stage (ID from the CRM settings). Defaults to the default stage; every change is kept in the lifecycle history.' }) @IsOptional() @IsUUID() lifecycle_stage_id?: string;
    @ApiProperty({ required: false, enum: INDUSTRIES, description: 'Industry code from the shared industry list.' }) @IsOptional() @IsIn(INDUSTRIES) industry?: Industry;
    @ApiProperty({ required: false, example: '11-50', description: 'Size band, free text.' }) @IsOptional() @IsString() @MaxLength(40) company_size?: string;
    @ApiProperty({ required: false, description: 'Number of employees.' }) @IsOptional() @IsInt() @Min(0) number_of_employees?: number;
    @ApiProperty({ required: false, description: 'Annual revenue in `currency`. Ignored on write and returned as `null` without `crm.financials.read`.', example: 2500000 }) @IsOptional() @IsNumber() @Min(0) annual_revenue?: number;
    @ApiProperty({ required: false, example: 'EUR', description: 'ISO 4217 currency code for money values of the company.' }) @IsOptional() @IsString() @Length(3, 3) currency?: string;
    @ApiProperty({ required: false, example: 'https://acme.com', description: 'Website. Its domain is used for duplicate detection.' }) @IsOptional() @IsString() @MaxLength(300) website?: string;
    @ApiProperty({ required: false, description: 'General email address.' }) @IsOptional() @IsEmail() email?: string;
    @ApiProperty({ required: false, description: 'Main phone number, free format.' }) @IsOptional() @IsString() @MaxLength(40) phone?: string;
    @ApiProperty({ required: false, example: 'GR', description: 'ISO 3166-1 alpha-2 country code. Stored upper-case.' }) @IsOptional() @IsString() @MaxLength(2) country?: string;
    @ApiProperty({ required: false, description: 'Postal address with the keys `line1`, `line2`, `city`, `region`, `postal_code` and `country`.', example: { line1: '12 Ermou St', city: 'Athens', postal_code: '10563', country: 'GR' } }) @IsOptional() @IsObject() address?: Record<string, string>;
    @ApiProperty({ required: false, description: 'Tax identification number.' }) @IsOptional() @IsString() @MaxLength(60) tax_id?: string;
    @ApiProperty({ required: false, description: 'VAT number.' }) @IsOptional() @IsString() @MaxLength(60) vat_number?: string;
    @ApiProperty({ required: false, description: 'Company registration number.' }) @IsOptional() @IsString() @MaxLength(60) registration_number?: string;
    @ApiProperty({ required: false, description: 'Description, up to 5,000 characters.' }) @IsOptional() @IsString() @MaxLength(5000) description?: string;
    @ApiProperty({ required: false, description: 'How the company was acquired (a lead source ID from the CRM settings).' }) @IsOptional() @IsUUID() lead_source_id?: string;
    @ApiProperty({ required: false, description: 'For partners: commission in percent (0–100). Ignored on write and returned as `null` without `crm.financials.read`.' }) @IsOptional() @IsNumber() @Min(0) @Max(100) partner_commission_percent?: number;
    @ApiProperty({ required: false, description: 'Owner (membership ID). Defaults to you on create. Changing it on update needs `crm.companies.assign`.' }) @IsOptional() @IsUUID() owner_membership_id?: string;
    @ApiProperty({ required: false, description: 'Account manager (membership ID). Changing it on update needs `crm.companies.assign`.' }) @IsOptional() @IsUUID() account_manager_membership_id?: string;
    @ApiProperty({ required: false, description: 'Team responsible for the company; affects team-scoped visibility. With a team-limited create scope it must be one of your teams.' }) @IsOptional() @IsUUID() team_id?: string;
    @ApiProperty({ required: false, description: 'Branch that owns the company (primary branch relationship). With a branch-limited create scope it must be one of your branches, and is filled in when you have only one.' }) @IsOptional() @IsUUID() branch_id?: string;
    @ApiProperty({ required: false, description: 'Create the company even when possible duplicates exist. Without it the API answers `409` `possible_duplicates`.' }) @IsOptional() @IsBoolean() allow_duplicate?: boolean;
    @ApiProperty({ required: false, description: 'Custom field values keyed by field key, for example `{ "customer_tier": "enterprise" }`. `null` clears a value. Unknown keys are rejected.' }) @IsOptional() @IsObject() custom_fields?: Record<string, unknown>;
}

export class UpdateCompanyDto extends PartialType(CreateCompanyDto) { }

export class AssignOwnerDto {
    @ApiProperty({ description: 'Membership ID of the new owner. Must be a member of the organization.' })
    @IsUUID()
    owner_membership_id: string;
}

/** Zod twin of CreateCompanyDto for MCP tools. */
export const CreateCompanySchema = z.object({
    name: z.string().min(1).max(200),
    legal_name: z.string().max(200).optional(),
    type: z.nativeEnum(CrmCompanyType).optional(),
    parent_company_id: z.string().uuid().optional(),
    lifecycle_stage_id: z.string().uuid().optional(),
    industry: z.enum(INDUSTRIES).optional(),
    company_size: z.string().max(40).optional(),
    number_of_employees: z.number().int().min(0).optional(),
    annual_revenue: z.number().min(0).optional(),
    currency: z.string().length(3).optional(),
    website: z.string().max(300).optional(),
    email: z.string().email().optional(),
    phone: z.string().max(40).optional(),
    country: z.string().max(2).optional(),
    address: z.record(z.string(), z.string()).optional(),
    tax_id: z.string().max(60).optional(),
    vat_number: z.string().max(60).optional(),
    registration_number: z.string().max(60).optional(),
    description: z.string().max(5000).optional(),
    lead_source_id: z.string().uuid().optional(),
    partner_commission_percent: z.number().min(0).max(100).optional(),
    owner_membership_id: z.string().uuid().optional(),
    account_manager_membership_id: z.string().uuid().optional(),
    team_id: z.string().uuid().optional(),
    branch_id: z.string().uuid().optional(),
    allow_duplicate: z.boolean().optional(),
    custom_fields: CustomFieldValuesSchema.optional().describe('Custom field values keyed by field key; null clears'),
});
export const UpdateCompanySchema = CreateCompanySchema.partial().extend({ id: z.string().uuid() });
