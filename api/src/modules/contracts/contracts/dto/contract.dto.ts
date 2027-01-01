import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { ContractObligationStatus, ContractPartyType, ContractRelationKind, ContractRenewalDecisionType, ContractRenewalType, ContractStatus, ContractTerminationType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';
import { dateString } from '@/shared/utils/zod/zod-fields.utils';

export class SignatoryDto {
    @ApiProperty({ required: false, description: 'Membership ID when the signatory is a member of your organization (agency side).' }) @IsOptional() @IsUUID() membership_id?: string;
    @ApiProperty({ required: false, description: 'CRM contact ID when the signatory is a customer contact.' }) @IsOptional() @IsUUID() contact_id?: string;
    @ApiProperty({ description: 'Full name as it appears on the signature block.', example: 'Lena Kovac' }) @IsString() @MinLength(1) @MaxLength(160) name: string;
    @ApiProperty({ required: false, description: 'Job title shown under the name.', example: 'Managing Director' }) @IsOptional() @IsString() @MaxLength(120) title?: string;
    @ApiProperty({ description: 'Email address the signing invitation and one-time codes are sent to. Stored in lower case.', example: 'lena@acme.example' }) @IsEmail() email: string;
    @ApiProperty({ required: false, description: 'Phone number in E.164 format. Enables SMS identity codes when the organization has an SMS connection.', example: '+306912345678' }) @IsOptional() @IsString() @MaxLength(20) phone?: string;
    @ApiProperty({ required: false, description: 'Whether this person must sign (default `true`). Required signatories become the default signers of a signature request.' }) @IsOptional() @IsBoolean() is_required?: boolean;
}

export class PartyDto {
    @ApiProperty({ enum: ContractPartyType, description: 'Role of the party in the contract. `AGENCY` is your own organization; `CUSTOMER` is the client.' }) @IsEnum(ContractPartyType) party_type: ContractPartyType;
    @ApiProperty({ required: false, description: 'CRM company this party represents.' }) @IsOptional() @IsUUID() company_id?: string;
    @ApiProperty({ description: 'Legal name printed in the contract.', example: 'Acme Corporation Ltd' }) @IsString() @MinLength(1) @MaxLength(200) legal_name: string;
    @ApiProperty({ required: false, description: 'Postal address as an object of strings (for example `street`, `city`, `postcode`, `country`); printed in the parties block of the PDF.' }) @IsOptional() @IsObject() address?: Record<string, unknown>;
    @ApiProperty({ required: false, description: 'Company registration number.' }) @IsOptional() @IsString() @MaxLength(60) registration_number?: string;
    @ApiProperty({ required: false, description: 'VAT number.' }) @IsOptional() @IsString() @MaxLength(60) vat_number?: string;
    @ApiProperty({ type: [SignatoryDto], required: false, description: 'People who sign on behalf of this party, in signing order.' }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => SignatoryDto) signatories?: SignatoryDto[];
}

export class CreateContractDto {
    @ApiProperty({ example: 'Master services agreement — Acme', description: 'Contract title.' }) @IsString() @MinLength(1) @MaxLength(200) title: string;
    @ApiProperty({ required: false, description: 'Contract type. Supplies the default template, renewal type and notice days, and the approval workflow when no approval rule matches.' }) @IsOptional() @IsUUID() type_id?: string;
    @ApiProperty({ required: false, description: 'Template to build the first version from. Its published version is used unless `template_version_id` is given. When omitted, the default template of `type_id` is used.' }) @IsOptional() @IsUUID() template_id?: string;
    @ApiProperty({ required: false, description: 'A specific version of `template_id` to use instead of its published version.' }) @IsOptional() @IsUUID() template_version_id?: string;
    @ApiProperty({ required: false, description: 'CRM company the contract is with. Becomes the `CUSTOMER` party when `parties` is omitted.' }) @IsOptional() @IsUUID() primary_company_id?: string;
    @ApiProperty({ required: false, description: 'Membership ID of the contract owner. Defaults to you.' }) @IsOptional() @IsUUID() owner_membership_id?: string;
    @ApiProperty({ required: false, description: 'Branch the contract belongs to (used for branch-scoped access).' }) @IsOptional() @IsUUID() branch_id?: string;
    @ApiProperty({ required: false, description: 'Proposal the contract comes from.' }) @IsOptional() @IsUUID() proposal_id?: string;
    @ApiProperty({ required: false, description: 'Accepted proposal version whose customer-visible sections become the contract text (when no template applies).' }) @IsOptional() @IsUUID() proposal_version_id?: string;
    @ApiProperty({ required: false, example: 'EUR', description: 'ISO 4217 currency code. Defaults to the customer company currency, else the organization default.' }) @IsOptional() @IsString() @Length(3, 3) currency?: string;
    @ApiProperty({ required: false, example: 'en', description: 'Language of the document wording (section titles, PDF labels), the signing page and the signing emails. Defaults to the language of the proposal it comes from, else the template language, else `en`.' }) @IsOptional() @IsString() @MaxLength(10) language?: string;
    @ApiProperty({ required: false, example: '2027-01-01', description: 'Date the contract takes legal effect (ISO 8601). A fully signed contract becomes `ACTIVE` at signature when this date (or `start_date`) is today or earlier.' }) @IsOptional() @IsDateString() effective_date?: string;
    @ApiProperty({ required: false, example: '2027-01-01', description: 'Start of the service term (ISO 8601).' }) @IsOptional() @IsDateString() start_date?: string;
    @ApiProperty({ required: false, example: '2027-12-31', description: 'End of the term (ISO 8601). Used for renewals, expiry windows and the notice deadline.' }) @IsOptional() @IsDateString() end_date?: string;
    @ApiProperty({ required: false, description: 'Date the contract expires if it differs from `end_date` (ISO 8601).' }) @IsOptional() @IsDateString() expiration_date?: string;
    @ApiProperty({ required: false, description: 'Date the renewal is due (ISO 8601).' }) @IsOptional() @IsDateString() renewal_date?: string;
    @ApiProperty({ required: false, description: 'Last day to give notice of non-renewal (ISO 8601). When omitted it is computed as `end_date` minus `notice_days`.' }) @IsOptional() @IsDateString() notice_deadline?: string;
    @ApiProperty({ enum: ContractRenewalType, required: false, description: 'How the contract renews: `NONE`, `MANUAL`, `AUTOMATIC` or `EVERGREEN`. Defaults to the contract type setting.' }) @IsOptional() @IsEnum(ContractRenewalType) renewal_type?: ContractRenewalType;
    @ApiProperty({ required: false, example: 12, description: 'Length of a renewal term in months; the default term for renewal contracts.' }) @IsOptional() @IsInt() @Min(1) @Max(240) renewal_term_months?: number;
    @ApiProperty({ required: false, example: 60, description: 'Notice period in days before `end_date`. Defaults to the contract type setting.' }) @IsOptional() @IsInt() @Min(0) @Max(3650) notice_days?: number;
    @ApiProperty({ required: false, example: 48000, description: 'Total contract value in `currency`. Confidential: changing it needs `contracts.confidential_terms.read`.' }) @IsOptional() @IsNumber() @Min(0) total_value?: number;
    @ApiProperty({ required: false, description: 'One-time (non-recurring) part of the value. Confidential.' }) @IsOptional() @IsNumber() @Min(0) one_time_value?: number;
    @ApiProperty({ required: false, description: 'Recurring value per billing period. Confidential.' }) @IsOptional() @IsNumber() @Min(0) recurring_value?: number;
    @ApiProperty({ required: false, example: 'monthly', description: 'Billing frequency: `monthly`, `quarterly`, `annual`, `milestone` or `custom`.' }) @IsOptional() @IsIn(['monthly', 'quarterly', 'annual', 'milestone', 'custom']) billing_frequency?: string;
    @ApiProperty({ required: false, example: 'Net 30', description: 'Payment terms in plain text. Confidential: changing it needs `contracts.confidential_terms.read`.' }) @IsOptional() @IsString() @MaxLength(500) payment_terms?: string;
    @ApiProperty({ required: false, description: 'Whether the customer can see the contract in the customer portal (default `false`). Contracts sent for signature or signed are shown there regardless.' }) @IsOptional() @IsBoolean() customer_visible?: boolean;
    @ApiProperty({ required: false, description: 'Whether the contract involves processing personal data (default `false`). Used by approval rules and the AI review.' }) @IsOptional() @IsBoolean() processes_personal_data?: boolean;
    @ApiProperty({ type: [PartyDto], required: false, description: 'Parties and signatories. Defaults to your organization (`AGENCY`) plus the primary company (`CUSTOMER`) without signatories.' }) @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => PartyDto) parties?: PartyDto[];
    @ApiProperty({ type: [String], required: false, description: 'Projects to link. The first one gets the role `primary`, the others `related`.' }) @IsOptional() @IsArray() @IsUUID('all', { each: true }) project_ids?: string[];
    @ApiProperty({ required: false, description: 'Extra values for `{{placeholders}}` in the template text, as `{ "key": "value" }`. They override the values taken from the contract.', example: { 'project.name': 'Website relaunch' } }) @IsOptional() @IsObject() variables?: Record<string, string>;
}

export class UpdateContractDto extends PartialType(OmitType(CreateContractDto, ['template_id', 'template_version_id', 'parties', 'project_ids', 'variables', 'proposal_id', 'proposal_version_id'] as const)) { }

export class SetPartiesDto {
    @ApiProperty({ type: [PartyDto], description: 'The complete list of parties, in display order. It replaces all existing parties and signatories.' }) @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => PartyDto) parties: PartyDto[];
}

export class LinkProjectDto {
    @ApiProperty({ description: 'Project to link.' }) @IsUUID() project_id: string;
    @ApiProperty({ required: false, enum: ['primary', 'sow', 'related'], description: 'How the project relates to the contract. Default `related`.' }) @IsOptional() @IsIn(['primary', 'sow', 'related']) role?: string;
}

export class RenewalDecisionDto {
    @ApiProperty({ enum: ContractRenewalDecisionType, description: '`RENEW` or `DO_NOT_RENEW`.' }) @IsEnum(ContractRenewalDecisionType) decision: ContractRenewalDecisionType;
    @ApiProperty({ required: false, description: 'Why the decision was taken.' }) @IsOptional() @IsString() @MaxLength(2000) reason?: string;
}

export class RenewContractDto {
    @ApiProperty({ required: false, example: 12, description: 'Length of the renewal term in months. Defaults to the contract `renewal_term_months`, else 12.' }) @IsOptional() @IsInt() @Min(1) @Max(240) term_months?: number;
    @ApiProperty({ required: false, description: 'Start of the renewal term (ISO 8601). Defaults to the day after the current end date, or today when there is none.' }) @IsOptional() @IsDateString() effective_date?: string;
    @ApiProperty({ required: false, enum: ['none', 'percent', 'amount'], description: 'How `value_change` adjusts the total value: `none` (keep it, the default), `percent` or `amount`.' }) @IsOptional() @IsIn(['none', 'percent', 'amount']) value_change_type?: 'none' | 'percent' | 'amount';
    @ApiProperty({ required: false, example: 5, description: 'Change to the total value: a percentage (for example `5` for +5%) or an amount in the contract currency. Negative values lower it.' }) @IsOptional() @IsNumber() value_change?: number;
    @ApiProperty({ required: false, description: 'Title of the renewal contract. Defaults to "<title> — renewal".' }) @IsOptional() @IsString() @MaxLength(200) title?: string;
}

export class AmendmentChangeDto {
    @ApiProperty({ description: 'Key of the section to change (for example `scope` or `fees`), or the key of the new section for `add`.', example: 'scope' }) @IsString() @MaxLength(60) section_key: string;
    @ApiProperty({ enum: ['replace', 'add', 'remove'], description: '`replace` swaps the title and text of the section (adds it when missing), `add` appends a new section, `remove` deletes it.' }) @IsIn(['replace', 'add', 'remove']) action: 'replace' | 'add' | 'remove';
    @ApiProperty({ required: false, description: 'New section title. For `replace` it defaults to the current title; for `add`, to `section_key`.' }) @IsOptional() @IsString() @MaxLength(200) title?: string;
    @ApiProperty({ required: false, description: 'New section text in Markdown.' }) @IsOptional() @IsString() @MaxLength(100_000) text?: string;
}

export class AmendContractDto {
    @ApiProperty({ enum: [ContractRelationKind.AMENDMENT, ContractRelationKind.CHANGE_ORDER, ContractRelationKind.SOW], description: 'Kind of child contract: `AMENDMENT`, `CHANGE_ORDER` or `SOW` (statement of work).' })
    @IsIn([ContractRelationKind.AMENDMENT, ContractRelationKind.CHANGE_ORDER, ContractRelationKind.SOW]) kind: ContractRelationKind;
    @ApiProperty({ required: false, description: 'Title of the child contract. Defaults to "<parent title> — <Kind> <n>".' }) @IsOptional() @IsString() @MaxLength(200) title?: string;
    @ApiProperty({ required: false, description: 'Why the change is made (stored in the audit event).' }) @IsOptional() @IsString() @MaxLength(2000) reason?: string;
    @ApiProperty({ type: [AmendmentChangeDto], required: false, description: 'Section changes applied, in order, to a copy of the signed text.' }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => AmendmentChangeDto) changes?: AmendmentChangeDto[];
    @ApiProperty({ required: false, description: 'Date the change takes effect (ISO 8601); also used as the child start date.' }) @IsOptional() @IsDateString() effective_date?: string;
    @ApiProperty({ required: false, example: 6000, description: 'Value of the change in the contract currency; stored as the child contract total value (negative values become 0).' }) @IsOptional() @IsNumber() value_delta?: number;
}

export class TerminateContractDto {
    @ApiProperty({ enum: ContractTerminationType, description: 'Type of termination: `FOR_CONVENIENCE`, `FOR_CAUSE`, `MUTUAL`, `EXPIRY` or `OTHER`.' }) @IsEnum(ContractTerminationType) type: ContractTerminationType;
    @ApiProperty({ required: false, description: 'Reason for the termination.' }) @IsOptional() @IsString() @MaxLength(4000) reason?: string;
    @ApiProperty({ required: false, description: 'ID of the contract party that asked for the termination.' }) @IsOptional() @IsUUID() requesting_party_id?: string;
    @ApiProperty({ required: false, description: 'Date notice was given (ISO 8601).' }) @IsOptional() @IsDateString() notice_date?: string;
    @ApiProperty({ example: '2027-06-30', description: 'Date the termination takes effect (ISO 8601). Today or earlier terminates the contract at once.' }) @IsDateString() effective_date: string;
    @ApiProperty({ required: false, description: 'Internal notes.' }) @IsOptional() @IsString() @MaxLength(4000) notes?: string;
    @ApiProperty({ required: false, enum: ['waive', 'cancel', 'keep'], description: 'What happens to open obligations: `keep` (default), `waive` or `cancel`.' }) @IsOptional() @IsIn(['waive', 'cancel', 'keep']) close_obligations?: 'waive' | 'cancel' | 'keep';
}

export const ContractQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.nativeEnum(ContractStatus)).meta({ description: 'Only contracts in these statuses, comma-separated.', example: 'ACTIVE,EXPIRING' }),
    type_id: z.string().uuid().optional().describe('Only contracts of this contract type.'),
    primary_company_id: z.string().uuid().optional().describe('Only contracts with this CRM company as the customer.'),
    owner_membership_id: z.string().uuid().optional().describe('Only contracts owned by this member.'),
    relation_kind: z.nativeEnum(ContractRelationKind).optional().describe('Only contracts of this lineage kind, e.g. `STANDALONE`, `AMENDMENT` or `RENEWAL`.'),
    parent_contract_id: z.string().uuid().optional().describe('Only child contracts (amendments, renewals, change orders, SOWs) of this contract.'),
    proposal_id: z.string().uuid().optional().describe('Only contracts created from this proposal.'),
    expiring_within_days: z.coerce.number().int().min(1).max(3650).optional().meta({ description: 'Only contracts whose end date falls between today and this many days from now.', example: 90 }),
    archived: boolish.describe('`true` returns only archived contracts; otherwise archived contracts are excluded.'),
});
export type ContractQuery = z.infer<typeof ContractQuerySchema>;

export const RenewalsQuerySchema = BaseListQuerySchema.extend({
    within_days: z.coerce.number().int().min(1).max(3650).optional().default(90).meta({ description: 'Look-ahead window in days (default 90). Dates up to 30 days in the past are included too.', example: 90 }),
    type_id: z.string().uuid().optional().describe('Only contracts of this contract type.'),
    renewal_type: z.nativeEnum(ContractRenewalType).optional().describe('Only contracts with this renewal type: `NONE`, `MANUAL`, `AUTOMATIC` or `EVERGREEN`.'),
    owner_membership_id: z.string().uuid().optional().describe('Only contracts owned by this member.'),
});
export type RenewalsQuery = z.infer<typeof RenewalsQuerySchema>;

/** Zod twin of CreateContractDto for MCP (main fields). */
export const CreateContractSchema = z.object({
    title: z.string().min(1).max(200),
    type_id: z.string().uuid().optional(),
    template_id: z.string().uuid().optional(),
    primary_company_id: z.string().uuid().optional(),
    owner_membership_id: z.string().uuid().optional(),
    currency: z.string().length(3).optional(),
    start_date: z.string().optional(),
    end_date: z.string().optional(),
    renewal_type: z.nativeEnum(ContractRenewalType).optional(),
    notice_days: z.number().int().min(0).optional(),
    total_value: z.number().min(0).optional(),
    payment_terms: z.string().max(500).optional(),
    language: z.string().max(10).optional().describe('Language of the contract wording, PDF, signing page and signing emails (e.g. `el`). Defaults to the proposal or template language, else `en`.'),
    customer_visible: z.boolean().optional().describe('Show the contract in the customer portal. Contracts sent for signature or signed are shown there anyway.'),
    project_ids: z.array(z.string().uuid()).optional(),
});

export const UpdateContractSchema = CreateContractSchema.omit({ template_id: true, project_ids: true }).partial().extend({ id: z.string().uuid() });

export const TerminateContractSchema = z.object({
    id: z.string().uuid(),
    type: z.nativeEnum(ContractTerminationType),
    reason: z.string().max(4000).optional(),
    effective_date: z.string(),
    notice_date: z.string().optional(),
    close_obligations: z.enum(['waive', 'cancel', 'keep']).optional(),
});

export const ObligationStatusValues = ContractObligationStatus;

// --- Zod twins for MCP tools (same fields and limits as the DTO classes above) ----------

export const SignatorySchema = z.object({
    membership_id: z.string().uuid().optional().describe('Membership ID when the signatory is a member of your organization (agency side).'),
    contact_id: z.string().uuid().optional().describe('CRM contact ID when the signatory is a customer contact.'),
    name: z.string().min(1).max(160).describe('Full name as it appears on the signature block.'),
    title: z.string().max(120).optional().describe('Job title shown under the name.'),
    email: z.string().email().describe('Email the signing invitation and one-time codes go to.'),
    phone: z.string().max(20).optional().describe('Phone number in E.164 format (enables SMS identity codes).'),
    is_required: z.boolean().optional().describe('Whether this person must sign (default `true`).'),
});

export const PartySchema = z.object({
    party_type: z.nativeEnum(ContractPartyType).describe('`AGENCY` is your own organization; `CUSTOMER` is the client.'),
    company_id: z.string().uuid().optional().describe('CRM company this party represents.'),
    legal_name: z.string().min(1).max(200).describe('Legal name printed in the contract.'),
    address: z.record(z.string(), z.unknown()).optional().describe('Postal address as an object of strings (`street`, `city`, `postcode`, `country`).'),
    registration_number: z.string().max(60).optional(),
    vat_number: z.string().max(60).optional(),
    signatories: z.array(SignatorySchema).max(20).optional().describe('People who sign for this party, in signing order.'),
});

export const SetPartiesSchema = z.object({
    parties: z.array(PartySchema).max(10).describe('The complete list of parties, in display order. Replaces all existing parties and signatories.'),
});

export const LinkProjectSchema = z.object({
    project_id: z.string().uuid().describe('Project to link.'),
    role: z.enum(['primary', 'sow', 'related']).optional().describe('How the project relates to the contract. Default `related`.'),
});

export const RenewalDecisionSchema = z.object({
    decision: z.nativeEnum(ContractRenewalDecisionType).describe('`RENEW` or `DO_NOT_RENEW`.'),
    reason: z.string().max(2000).optional().describe('Why the decision was taken.'),
});

export const RenewContractSchema = z.object({
    term_months: z.number().int().min(1).max(240).optional().describe('Length of the renewal term in months. Defaults to the contract renewal term, else 12.'),
    effective_date: dateString.optional().describe('Start of the renewal term (YYYY-MM-DD). Defaults to the day after the current end date, or today.'),
    value_change_type: z.enum(['none', 'percent', 'amount']).optional().describe('How `value_change` adjusts the total value: `none` (default), `percent` or `amount`.'),
    value_change: z.number().optional().describe('Percentage (e.g. `5` for +5%) or amount in the contract currency. Negative values lower it.'),
    title: z.string().max(200).optional().describe('Title of the renewal contract. Defaults to "<title> — renewal".'),
});

export const AmendmentChangeSchema = z.object({
    section_key: z.string().max(60).describe('Key of the section to change, or of the new section for `add`.'),
    action: z.enum(['replace', 'add', 'remove']).describe('`replace` swaps title and text (adds when missing), `add` appends, `remove` deletes.'),
    title: z.string().max(200).optional(),
    text: z.string().max(100_000).optional().describe('New section text in Markdown.'),
});

export const AmendContractSchema = z.object({
    kind: z.enum([ContractRelationKind.AMENDMENT, ContractRelationKind.CHANGE_ORDER, ContractRelationKind.SOW]).describe('Kind of child contract: `AMENDMENT`, `CHANGE_ORDER` or `SOW`.'),
    title: z.string().max(200).optional().describe('Defaults to "<parent title> — <Kind> <n>".'),
    reason: z.string().max(2000).optional().describe('Why the change is made (stored in the audit event).'),
    changes: z.array(AmendmentChangeSchema).optional().describe('Section changes applied, in order, to a copy of the signed text.'),
    effective_date: dateString.optional().describe('Date the change takes effect (YYYY-MM-DD); also the child start date.'),
    value_delta: z.number().optional().describe('Value of the change; stored as the child total value (negative becomes 0).'),
});

export const CONTRACT_LOOKUP_KINDS = ['members', 'companies', 'contacts', 'projects'] as const;

export const ContractLookupSchema = z.object({
    kind: z.enum(CONTRACT_LOOKUP_KINDS).describe('What to look up: `members`, `companies`, `contacts` or `projects`.'),
    search: z.string().max(200).optional().describe('Case-insensitive text: name or email for members and contacts, name for companies and projects.'),
    company_id: z.string().uuid().optional().describe('With `kind=contacts`: only contacts of this CRM company.'),
});
