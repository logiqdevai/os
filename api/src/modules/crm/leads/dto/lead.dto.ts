import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { z } from 'zod';
import { INDUSTRIES, type Industry } from '@/shared/constants/industries';
import { CustomFieldValuesSchema } from '../../custom-fields/dto/custom-field.dto';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';
import { CreateCompanyDto, CreateCompanySchema } from '../../companies/dto/company.dto';
import { CreateContactDto, CreateContactSchema } from '../../contacts/dto/contact.dto';

export class CreateLeadDto {
    @ApiProperty({ example: 'Website rebuild for Nova Hotels', description: 'Short name of the opportunity (1–200 characters).' }) @IsString() @MinLength(1) @MaxLength(200) name: string;
    @ApiProperty({ required: false, description: 'Existing CRM company the lead belongs to. Conversion then links this company.' }) @IsOptional() @IsUUID() company_id?: string;
    @ApiProperty({ required: false, description: 'Existing CRM contact the lead belongs to. Conversion then links this contact.' }) @IsOptional() @IsUUID() contact_id?: string;
    @ApiProperty({ required: false, description: 'Company name as given by the prospect, when no CRM company is linked yet.' }) @IsOptional() @IsString() @MaxLength(200) company_name?: string;
    @ApiProperty({ required: false, description: 'Full name of the person, when no CRM contact is linked yet. Split into first and last name on conversion.' }) @IsOptional() @IsString() @MaxLength(200) contact_name?: string;
    @ApiProperty({ required: false, description: 'Email address. Stored lower-case and used for duplicate detection.' }) @IsOptional() @IsEmail() email?: string;
    @ApiProperty({ required: false, description: 'Phone number, free format.' }) @IsOptional() @IsString() @MaxLength(40) phone?: string;
    @ApiProperty({ required: false, description: 'Website of the prospect.' }) @IsOptional() @IsString() @MaxLength(300) website?: string;
    @ApiProperty({ required: false, example: 'GR', description: 'Country (ISO 3166-1 alpha-2). Stored upper-case; an empty value clears it on update. Copied to the company and contact created on conversion.' }) @IsOptional() @IsString() @MaxLength(2) country?: string;
    @ApiProperty({ required: false, enum: INDUSTRIES, description: 'Industry code from the shared industry list.' }) @IsOptional() @IsIn(INDUSTRIES) industry?: Industry;
    @ApiProperty({ required: false, description: 'Estimated company size, free text (for example `11-50`).' }) @IsOptional() @IsString() @MaxLength(40) estimated_company_size?: string;
    @ApiProperty({ required: false, description: 'Estimated deal value in `currency`. Ignored without `crm.financials.read`.', example: 12000 }) @IsOptional() @IsNumber() @Min(0) estimated_value?: number;
    @ApiProperty({ required: false, description: "ISO 4217 currency code. Defaults to the organization's currency when `estimated_value` is set.", example: 'EUR' }) @IsOptional() @IsString() @Length(3, 3) currency?: string;
    @ApiProperty({ required: false, description: 'Lead status. Defaults to the default status. Converted and lost statuses cannot be set here: use the convert and status endpoints.' }) @IsOptional() @IsUUID() status_id?: string;
    @ApiProperty({ required: false, description: 'Where the lead came from (a lead source ID from the CRM settings).' }) @IsOptional() @IsUUID() lead_source_id?: string;
    @ApiProperty({ required: false, description: 'Owner (membership ID). When omitted on create, assignment rules pick the owner, falling back to you. Setting someone else needs `crm.leads.assign`.' }) @IsOptional() @IsUUID() owner_membership_id?: string;
    @ApiProperty({ required: false, description: 'Branch the lead belongs to; affects branch-scoped visibility.' }) @IsOptional() @IsUUID() branch_id?: string;
    @ApiProperty({ required: false, description: 'Score set by hand (0–100). Takes precedence over the computed `lead_score` in lists and exports.' }) @IsOptional() @IsInt() @Min(0) @Max(100) manual_score?: number;
    @ApiProperty({ required: false, description: 'Qualification answers as free-form key-value pairs (for example budget, authority, need, timing).', example: { budget: 'confirmed', timing: 'Q3' } }) @IsOptional() @IsObject() qualification?: Record<string, unknown>;
    @ApiProperty({ required: false, description: 'Qualification notes, up to 5,000 characters.' }) @IsOptional() @IsString() @MaxLength(5000) qualification_notes?: string;
    @ApiProperty({ required: false, description: 'Description, up to 5,000 characters.' }) @IsOptional() @IsString() @MaxLength(5000) description?: string;
    @ApiProperty({ required: false, description: 'Create the lead even when another lead has the same email. Without it the API answers `409` `possible_duplicates`.' }) @IsOptional() @IsBoolean() allow_duplicate?: boolean;
    @ApiProperty({ required: false, description: 'Custom field values keyed by field key, for example `{ "customer_tier": "enterprise" }`. `null` clears a value. Unknown keys are rejected.' }) @IsOptional() @IsObject() custom_fields?: Record<string, unknown>;
}

export class UpdateLeadDto extends PartialType(CreateLeadDto) { }

export class LeadStatusDto {
    @ApiProperty({ description: 'New lead status (ID from the CRM settings). Cannot be the converted status.' }) @IsUUID() status_id: string;
    @ApiProperty({ required: false, description: 'Loss reason ID. Required when the status is a lost status; cleared otherwise.' }) @IsOptional() @IsUUID() lost_reason_id?: string;
    @ApiProperty({ required: false, description: 'Free-text explanation for a lost lead, up to 1,000 characters.' }) @IsOptional() @IsString() @MaxLength(1000) lost_reason?: string;
}

class ConvertCompanyDto {
    @ApiProperty({ required: false, description: 'Link this existing company instead of creating one.' }) @IsOptional() @IsUUID() existing_id?: string;
    @ApiProperty({ required: false, type: CreateCompanyDto, description: 'Create a new company with these values. Needs `crm.companies.create`. Owner and lead source default to those of the lead.' }) @IsOptional() @ValidateNested() @Type(() => CreateCompanyDto) new?: CreateCompanyDto;
}

class ConvertContactDto {
    @ApiProperty({ required: false, description: 'Link this existing contact instead of creating one. It is attached to the company when it has none.' }) @IsOptional() @IsUUID() existing_id?: string;
    @ApiProperty({ required: false, type: CreateContactDto, description: 'Create a new contact with these values, linked to the company. Needs `crm.contacts.create`.' }) @IsOptional() @ValidateNested() @Type(() => CreateContactDto) new?: CreateContactDto;
}

class ConvertDealDto {
    @ApiProperty({ description: 'Deal name (1–200 characters).' }) @IsString() @MinLength(1) @MaxLength(200) name: string;
    @ApiProperty({ required: false, description: 'Pipeline for the deal. Defaults to the default pipeline.' }) @IsOptional() @IsUUID() pipeline_id?: string;
    @ApiProperty({ required: false, description: 'Starting stage. Defaults to the first open stage of the pipeline.' }) @IsOptional() @IsUUID() stage_id?: string;
    @ApiProperty({ required: false, description: 'Deal value. Defaults to the lead estimated value; set to 0 without `crm.financials.read`.' }) @IsOptional() @IsNumber() @Min(0) value?: number;
    @ApiProperty({ required: false, description: 'ISO 4217 currency code. Defaults to the lead, pipeline or organization currency.', example: 'EUR' }) @IsOptional() @IsString() @Length(3, 3) currency?: string;
    @ApiProperty({ required: false, description: 'Expected close date (YYYY-MM-DD).', example: '2026-06-30' }) @IsOptional() @IsDateString() expected_close_date?: string;
    @ApiProperty({ required: false, description: 'Deal owner. Defaults to the lead owner, then you.' }) @IsOptional() @IsUUID() owner_membership_id?: string;
}

export class ConvertLeadDto {
    @ApiProperty({ required: false, type: ConvertCompanyDto, description: 'Company to link or create. When omitted, the company already linked to the lead is used.' }) @IsOptional() @ValidateNested() @Type(() => ConvertCompanyDto) company?: ConvertCompanyDto;
    @ApiProperty({ required: false, type: ConvertContactDto, description: 'Contact to link or create. When omitted, the contact already linked to the lead is used.' }) @IsOptional() @ValidateNested() @Type(() => ConvertContactDto) contact?: ConvertContactDto;
    @ApiProperty({ required: false, type: ConvertDealDto, description: 'Deal to create. Omit to convert without a deal. Needs `crm.deals.create`.' }) @IsOptional() @ValidateNested() @Type(() => ConvertDealDto) deal?: ConvertDealDto;
    @ApiProperty({ required: false, description: 'Also create the billing profile of the company from its CRM values. Needs `finance.billing_profiles.manage` and a company.' }) @IsOptional() @IsBoolean() create_billing_profile?: boolean;
}

// ---- Zod twins + queries ---------------------------------------------------------

export const CreateLeadSchema = z.object({
    name: z.string().min(1).max(200),
    company_id: z.string().uuid().optional(),
    contact_id: z.string().uuid().optional(),
    company_name: z.string().max(200).optional(),
    contact_name: z.string().max(200).optional(),
    email: z.string().email().optional(),
    phone: z.string().max(40).optional(),
    website: z.string().max(300).optional(),
    country: z.string().max(2).optional().describe('ISO 3166-1 alpha-2 country code, e.g. GR'),
    industry: z.enum(INDUSTRIES).optional(),
    estimated_company_size: z.string().max(40).optional(),
    estimated_value: z.number().min(0).optional(),
    currency: z.string().length(3).optional(),
    status_id: z.string().uuid().optional(),
    lead_source_id: z.string().uuid().optional(),
    owner_membership_id: z.string().uuid().optional(),
    branch_id: z.string().uuid().optional(),
    manual_score: z.number().int().min(0).max(100).optional(),
    qualification: z.record(z.string(), z.unknown()).optional(),
    qualification_notes: z.string().max(5000).optional(),
    description: z.string().max(5000).optional(),
    allow_duplicate: z.boolean().optional(),
    custom_fields: CustomFieldValuesSchema.optional().describe('Custom field values keyed by field key; null clears'),
});
export const UpdateLeadSchema = CreateLeadSchema.partial().extend({ id: z.string().uuid() });

export const ConvertLeadSchema = z.object({
    id: z.string().uuid(),
    company: z.object({ existing_id: z.string().uuid().optional(), new: CreateCompanySchema.optional() }).optional(),
    contact: z.object({ existing_id: z.string().uuid().optional(), new: CreateContactSchema.optional() }).optional(),
    deal: z.object({
        name: z.string().min(1).max(200),
        pipeline_id: z.string().uuid().optional(),
        stage_id: z.string().uuid().optional(),
        value: z.number().min(0).optional(),
        currency: z.string().length(3).optional(),
        expected_close_date: z.string().optional(),
        owner_membership_id: z.string().uuid().optional(),
    }).optional(),
    create_billing_profile: z.boolean().optional().describe('Also create the company billing profile from its CRM values; needs finance.billing_profiles.manage'),
});

export const LeadStatusSchema = z.object({
    status_id: z.string().uuid().describe('New lead status (ID from crm_settings_list). Cannot be the converted status.'),
    lost_reason_id: z.string().uuid().optional().describe('Loss reason ID. Required when the status is a lost status.'),
    lost_reason: z.string().max(1000).optional().describe('Free-text explanation for a lost lead.'),
});

/** Query of GET /crm/leads/duplicates. */
export const LeadDuplicatesQuerySchema = z.object({
    email: z.string().optional().describe('Email to look for.'),
    exclude_id: z.string().uuid().optional().describe('Lead to leave out (the one being edited).'),
});

export const LeadQuerySchema = BaseListQuerySchema.extend({
    status_id: z.string().uuid().optional().describe('Only leads with this status.'),
    lead_source_id: z.string().uuid().optional().describe('Only leads from this source.'),
    owner: z.string().optional().describe('`me` for your own leads, `unassigned` for leads without an owner, or a membership ID.'),
    branch_id: z.string().uuid().optional().describe('Only leads of this branch.'),
    /** open = not converted and not lost (default) · converted · lost · all */
    state: z.enum(['open', 'converted', 'lost', 'all']).optional().default('open').describe('`open` (default): not converted and not in a lost status; `converted`; `lost`; or `all`.'),
    tag_id: z.string().uuid().optional().describe('Only leads carrying this tag.'),
    /** Custom-field filter (02 §26): records whose value of field `cf_key` contains `cf_value`. */
    cf_key: z.string().max(50).optional().describe('Custom field key to filter on; use with `cf_value`.'),
    cf_value: z.string().max(200).optional().describe('Only leads whose value of the `cf_key` custom field contains this text.'),
    archived: boolish.describe('`true` lists only archived leads; otherwise archived leads are left out.'),
});
export type LeadQuery = z.infer<typeof LeadQuerySchema>;
