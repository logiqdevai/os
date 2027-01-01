import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEmail, IsEnum, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { CrmContactRole } from 'generated/prisma';
import { z } from 'zod';
import { CustomFieldValuesSchema } from '../../custom-fields/dto/custom-field.dto';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

export class CreateContactDto {
    @ApiProperty({ example: 'Maria', description: 'First name (1–100 characters).' }) @IsString() @MinLength(1) @MaxLength(100) first_name: string;
    @ApiProperty({ required: false, description: 'Last name. First and last name together are used for duplicate detection.' }) @IsOptional() @IsString() @MaxLength(100) last_name?: string;
    @ApiProperty({ required: false, description: 'Job title.' }) @IsOptional() @IsString() @MaxLength(120) job_title?: string;
    @ApiProperty({ required: false, description: 'Department.' }) @IsOptional() @IsString() @MaxLength(120) department?: string;
    @ApiProperty({ required: false, description: 'Company the contact works for.' }) @IsOptional() @IsUUID() company_id?: string;
    @ApiProperty({ required: false, description: 'Email address. Stored lower-case and used for duplicate detection.' }) @IsOptional() @IsEmail() email?: string;
    @ApiProperty({ required: false, description: 'Work phone, free format.' }) @IsOptional() @IsString() @MaxLength(40) phone?: string;
    @ApiProperty({ required: false, description: 'Mobile phone, free format.' }) @IsOptional() @IsString() @MaxLength(40) mobile?: string;
    @ApiProperty({ required: false, description: 'Personal or professional website.' }) @IsOptional() @IsString() @MaxLength(300) website?: string;
    @ApiProperty({ required: false, description: 'LinkedIn profile URL.' }) @IsOptional() @IsString() @MaxLength(300) linkedin_url?: string;
    @ApiProperty({ enum: CrmContactRole, isArray: true, required: false, description: 'Roles the contact holds at the company; a contact can hold several.' }) @IsOptional() @IsArray() @IsEnum(CrmContactRole, { each: true }) roles?: CrmContactRole[];
    @ApiProperty({ required: false, description: 'Free-form classification of the contact.' }) @IsOptional() @IsString() @MaxLength(60) contact_type?: string;
    @ApiProperty({ required: false, description: 'Lifecycle stage (ID from the CRM settings). Changes are kept in the lifecycle history.' }) @IsOptional() @IsUUID() lifecycle_stage_id?: string;
    @ApiProperty({ required: false, description: 'How the contact was acquired (a lead source ID).' }) @IsOptional() @IsUUID() lead_source_id?: string;
    @ApiProperty({ required: false, description: 'Owner (membership ID). Defaults to you on create. Changing it on update needs `crm.contacts.assign`.' }) @IsOptional() @IsUUID() owner_membership_id?: string;
    @ApiProperty({ required: false, description: 'IANA time zone.', example: 'Europe/Athens' }) @IsOptional() @IsString() @MaxLength(60) timezone?: string;
    @ApiProperty({ required: false, description: 'Preferred language code.', example: 'el' }) @IsOptional() @IsString() @MaxLength(10) language?: string;
    @ApiProperty({ required: false, example: 'GR', description: 'Country (ISO 3166-1 alpha-2). Stored upper-case; an empty value clears it on update.' }) @IsOptional() @IsString() @MaxLength(2) country?: string;
    @ApiProperty({ required: false, description: 'Postal address with the keys `line1`, `line2`, `city`, `region` and `postal_code`.' }) @IsOptional() @IsObject() address?: Record<string, string>;
    @ApiProperty({ required: false, description: 'Marketing consent per channel, for example `{ "email": true, "sms": false }`. Changes are audited as `crm.contact.consent_changed`.' }) @IsOptional() @IsObject() consent?: Record<string, boolean>;
    @ApiProperty({ required: false, description: 'Description, up to 5,000 characters.' }) @IsOptional() @IsString() @MaxLength(5000) description?: string;
    @ApiProperty({ required: false, description: 'Create the contact even when possible duplicates exist. Without it the API answers `409` `possible_duplicates`.' }) @IsOptional() @IsBoolean() allow_duplicate?: boolean;
    @ApiProperty({ required: false, description: 'Custom field values keyed by field key, for example `{ "customer_tier": "enterprise" }`. `null` clears a value. Unknown keys are rejected.' }) @IsOptional() @IsObject() custom_fields?: Record<string, unknown>;
}

export class UpdateContactDto extends PartialType(CreateContactDto) { }

export const CreateContactSchema = z.object({
    first_name: z.string().min(1).max(100),
    last_name: z.string().max(100).optional(),
    job_title: z.string().max(120).optional(),
    department: z.string().max(120).optional(),
    company_id: z.string().uuid().optional(),
    email: z.string().email().optional(),
    phone: z.string().max(40).optional(),
    mobile: z.string().max(40).optional(),
    website: z.string().max(300).optional(),
    linkedin_url: z.string().max(300).optional(),
    roles: z.array(z.nativeEnum(CrmContactRole)).optional(),
    contact_type: z.string().max(60).optional(),
    lifecycle_stage_id: z.string().uuid().optional(),
    lead_source_id: z.string().uuid().optional(),
    owner_membership_id: z.string().uuid().optional(),
    timezone: z.string().max(60).optional(),
    language: z.string().max(10).optional(),
    country: z.string().max(2).optional().describe('ISO 3166-1 alpha-2 country code, e.g. GR'),
    address: z.record(z.string(), z.string()).optional(),
    consent: z.record(z.string(), z.boolean()).optional(),
    description: z.string().max(5000).optional(),
    allow_duplicate: z.boolean().optional(),
    custom_fields: CustomFieldValuesSchema.optional().describe('Custom field values keyed by field key; null clears'),
});
export const UpdateContactSchema = CreateContactSchema.partial().extend({ id: z.string().uuid() });

export const ContactQuerySchema = BaseListQuerySchema.extend({
    company_id: z.string().uuid().optional().describe('Only contacts of this company.'),
    role: csv(z.nativeEnum(CrmContactRole)).meta({ description: 'Only contacts holding any of these roles, comma-separated.', example: 'DECISION_MAKER,BILLING' }),
    owner: z.string().optional().describe('`me` for your own contacts, `unassigned` for contacts without an owner, or a membership ID.'),
    lifecycle_stage_id: z.string().uuid().optional().describe('Only contacts in this lifecycle stage.'),
    tag_id: z.string().uuid().optional().describe('Only contacts carrying this tag.'),
    /** Custom-field filter (02 §26): records whose value of field `cf_key` contains `cf_value`. */
    cf_key: z.string().max(50).optional().describe('Custom field key to filter on; use with `cf_value`.'),
    cf_value: z.string().max(200).optional().describe('Only contacts whose value of the `cf_key` custom field contains this text.'),
    archived: boolish.describe('`true` lists only archived contacts; otherwise archived contacts are left out.'),
});
export type ContactQuery = z.infer<typeof ContactQuerySchema>;

/** Query of GET /crm/contacts/duplicates. */
export const ContactDuplicatesQuerySchema = z.object({
    email: z.string().optional().describe('Email to look for.'),
    first_name: z.string().optional().describe('First name to compare (with last_name).'),
    last_name: z.string().optional().describe('Last name to compare (with first_name).'),
    exclude_id: z.string().uuid().optional().describe('Contact to leave out (the one being edited).'),
});
