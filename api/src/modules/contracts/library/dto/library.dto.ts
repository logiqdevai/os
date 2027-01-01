import { ApiProperty, PartialType, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { ContractClauseStatus, ContractRenewalType, ContractTemplateStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';
import { dateString } from '@/shared/utils/zod/zod-fields.utils';

// --- Contract types ------------------------------------------------------------------

export class CreateContractTypeDto {
    @ApiProperty({ example: 'Master services agreement', description: 'Display name of the type. A unique slug is derived from it.' }) @IsString() @MinLength(1) @MaxLength(120) name: string;
    @ApiProperty({ required: false, description: 'What the type is used for.' }) @IsOptional() @IsString() @MaxLength(2000) description?: string;
    @ApiProperty({ required: false, description: 'Template used for new contracts of this type when no template is given.' }) @IsOptional() @IsUUID() default_template_id?: string;
    @ApiProperty({ required: false, type: [String], example: ['start_date', 'end_date', 'total_value'], description: 'Contract fields that must have a value before a version can be submitted for approval.' }) @IsOptional() @IsArray() @IsString({ each: true }) required_metadata?: string[];
    @ApiProperty({ required: false, description: 'Approval steps used when no approval rule matches, as `[{ step, name, approver: { membership_id } | { team_id } }]`.', example: [{ step: 1, name: 'Legal', approver: { team_id: '7b0e4c1e-2f4a-4c56-9a7e-0f2d1b3c4d5e' } }] }) @IsOptional() @IsArray() approval_workflow?: Record<string, unknown>[];
    @ApiProperty({ required: false, description: 'Free-form signature requirements for contracts of this type (stored as JSON).' }) @IsOptional() @IsObject() signature_requirements?: Record<string, unknown>;
    @ApiProperty({ enum: ContractRenewalType, required: false, description: 'Default renewal type for new contracts.' }) @IsOptional() @IsEnum(ContractRenewalType) default_renewal_type?: ContractRenewalType;
    @ApiProperty({ required: false, example: 60, description: 'Default notice period in days for new contracts.' }) @IsOptional() @IsInt() @Min(0) @Max(3650) default_notice_days?: number;
    @ApiProperty({ required: false, type: [Number], example: [90, 60, 30], description: 'Reminder windows in days (default `[90, 60, 30, 14, 7]`). Every day the contract job reminds the contract owner when the end date or the notice deadline of a signed or active contract of this type reaches a window (event `contracts.contract.expiring`), and an active contract becomes `EXPIRING` once its end date is inside the largest window. An empty list turns reminders off.' }) @IsOptional() @IsArray() @IsInt({ each: true }) @Min(0, { each: true }) reminder_windows_days?: number[];
    @ApiProperty({ required: false, description: 'Retention period in days after a contract of this type is closed (terminated, expired or cancelled). A signed or sent contract can only be moved to the trash once it is closed and this period has passed, and only when no other contract (amendment, renewal) refers to it. `null` (default) keeps such contracts indefinitely; unsigned drafts can always be deleted.' }) @IsOptional() @IsInt() @Min(0) retention_days?: number;
    @ApiProperty({ required: false, description: 'Position in type lists (lower first).' }) @IsOptional() @IsInt() sort_order?: number;
}
export class UpdateContractTypeDto extends PartialType(CreateContractTypeDto) { }

// --- Templates -------------------------------------------------------------------------

export class TemplateSectionDto {
    @ApiProperty({ example: 'scope', description: 'Unique key of the section within the version: lowercase letters, digits or `_`, up to 60 characters.' }) @Matches(/^[a-z0-9_]{1,60}$/, { message: 'key must be lowercase letters, digits or _' }) key: string;
    @ApiProperty({ description: 'Section heading.', example: 'Scope of services' }) @IsString() @MinLength(1) @MaxLength(200) title: string;
    @ApiProperty({ required: false, description: 'Markdown body. `{{placeholders}}` such as `{{customer.name}}` or `{{contract.start_date}}` are filled when a contract is created.' }) @IsOptional() @IsString() @MaxLength(100_000) body?: string;
    @ApiProperty({ required: false, description: 'Key of a library clause to embed. When `body` is empty, new contracts get the current text of that clause.', example: 'limitation_of_liability' }) @IsOptional() @IsString() clause_key?: string;
    @ApiProperty({ required: false, description: 'Marks the section as optional for authors (stored on the version).' }) @IsOptional() @IsBoolean() is_optional?: boolean;
    @ApiProperty({ required: false, description: 'Appendix sections start on a new page in the PDF.' }) @IsOptional() @IsBoolean() is_appendix?: boolean;
    @ApiProperty({ required: false, description: 'Position of the section. Defaults to its place in the list.' }) @IsOptional() @IsInt() sort_order?: number;
}

export class TemplateVersionDto {
    @ApiProperty({ required: false, description: 'What changed in this version.' }) @IsOptional() @IsString() @MaxLength(500) change_summary?: string;
    @ApiProperty({ type: [TemplateSectionDto], description: 'Sections of the template, in order. Keys must be unique.' }) @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => TemplateSectionDto) sections: TemplateSectionDto[];
    @ApiProperty({ required: false, description: 'Variable definitions for authors (stored as JSON).' }) @IsOptional() @IsArray() variables?: Record<string, unknown>[];
    @ApiProperty({ required: false, description: 'Conditional section rules (stored as JSON).' }) @IsOptional() @IsArray() conditional_rules?: Record<string, unknown>[];
    @ApiProperty({ required: false, description: 'Signature block definitions (stored as JSON).' }) @IsOptional() @IsArray() signature_blocks?: Record<string, unknown>[];
    @ApiProperty({ required: false, type: [String], description: 'Fields an author must fill when using this version.' }) @IsOptional() @IsArray() @IsString({ each: true }) required_fields?: string[];
}

export class CreateContractTemplateDto extends TemplateVersionDto {
    @ApiProperty({ description: 'Template name.', example: 'Standard MSA' }) @IsString() @MinLength(1) @MaxLength(160) name: string;
    @ApiProperty({ required: false, description: 'What the template is for.' }) @IsOptional() @IsString() @MaxLength(2000) description?: string;
    @ApiProperty({ required: false, description: 'Contract type the template belongs to.' }) @IsOptional() @IsUUID() type_id?: string;
    @ApiProperty({ required: false, example: 'en', description: 'Language of the template (default `en`). Contracts created from it use this language unless one is given.' }) @IsOptional() @IsString() @MaxLength(10) language?: string;
    @ApiProperty({ required: false, description: 'Publish version 1 right away (default `false`, the template stays `DRAFT`).' }) @IsOptional() @IsBoolean() publish?: boolean;
}

export class UpdateContractTemplateDto {
    @ApiProperty({ required: false, description: 'Template name.' }) @IsOptional() @IsString() @MinLength(1) @MaxLength(160) name?: string;
    @ApiProperty({ required: false, description: 'What the template is for.' }) @IsOptional() @IsString() @MaxLength(2000) description?: string;
    @ApiProperty({ required: false, description: 'Contract type the template belongs to.' }) @IsOptional() @IsUUID() type_id?: string;
    @ApiProperty({ required: false, description: 'Language of the template, e.g. `en`.' }) @IsOptional() @IsString() @MaxLength(10) language?: string;
}

// --- Clauses ---------------------------------------------------------------------------

export const CLAUSE_CATEGORIES = ['payment', 'ip', 'confidentiality', 'privacy', 'liability', 'warranty', 'termination', 'renewal', 'sla', 'security', 'governing_law', 'other'] as const;

export class CreateContractClauseDto {
    @ApiProperty({ example: 'limitation_of_liability', description: 'Unique key used by templates to embed the clause: lowercase letters, digits or `_`, 2–80 characters.' }) @Matches(/^[a-z0-9_]{2,80}$/, { message: 'key must be lowercase letters, digits or _' }) key: string;
    @ApiProperty({ description: 'Display name.', example: 'Limitation of liability' }) @IsString() @MinLength(1) @MaxLength(160) name: string;
    @ApiProperty({ enum: CLAUSE_CATEGORIES, description: 'Category used for filtering.' }) @IsIn(CLAUSE_CATEGORIES as unknown as string[]) category: string;
    @ApiProperty({ required: false, description: 'When to use the clause.' }) @IsOptional() @IsString() @MaxLength(2000) description?: string;
    @ApiProperty({ description: 'Clause text in Markdown; becomes version 1.' }) @IsString() @MinLength(1) @MaxLength(50_000) text: string;
    @ApiProperty({ enum: ContractClauseStatus, required: false, description: 'Status (default `ACTIVE`).' }) @IsOptional() @IsEnum(ContractClauseStatus) status?: ContractClauseStatus;
    @ApiProperty({ required: false, description: 'Free-form usage restrictions (stored as JSON), for example which contract types may use it.' }) @IsOptional() @IsObject() usage_restrictions?: Record<string, unknown>;
}

export class UpdateContractClauseDto {
    @ApiProperty({ required: false, description: 'Display name.' }) @IsOptional() @IsString() @MinLength(1) @MaxLength(160) name?: string;
    @ApiProperty({ required: false, enum: CLAUSE_CATEGORIES, description: 'Category used for filtering.' }) @IsOptional() @IsIn(CLAUSE_CATEGORIES as unknown as string[]) category?: string;
    @ApiProperty({ required: false, description: 'When to use the clause.' }) @IsOptional() @IsString() @MaxLength(2000) description?: string;
    @ApiProperty({ enum: ContractClauseStatus, required: false, description: '`DRAFT`, `ACTIVE` or `DEPRECATED`. `DEPRECATED` stamps `deprecated_at`.' }) @IsOptional() @IsEnum(ContractClauseStatus) status?: ContractClauseStatus;
    @ApiProperty({ required: false, description: 'Free-form usage restrictions (stored as JSON).' }) @IsOptional() @IsObject() usage_restrictions?: Record<string, unknown>;
}

export class ClauseVersionDto {
    @ApiProperty({ description: 'New clause text in Markdown.' }) @IsString() @MinLength(1) @MaxLength(50_000) text: string;
    @ApiProperty({ required: false, description: 'What changed.' }) @IsOptional() @IsString() @MaxLength(500) change_summary?: string;
    @ApiProperty({ required: false, description: 'Date the new text takes effect (ISO 8601). Defaults to now.' }) @IsOptional() @IsDateString() effective_date?: string;
}

// --- Approval rules ----------------------------------------------------------------------

export class RuleConditionDto {
    @ApiProperty({ example: 'total_value', description: 'Contract fact to test: `total_value`, `one_time_value`, `recurring_value`, `type_id`, `risk_level`, `renewal_type`, `relation_kind`, `currency`, `processes_personal_data` or `term_months` (months between start and end date).' })
    @IsString() field: string;
    @ApiProperty({ enum: ['>', '>=', '<', '<=', '=', '!=', 'in', 'not_in'], description: 'Comparison. `>`/`>=`/`<`/`<=` compare numbers; `=`/`!=` compare as text; `in`/`not_in` need an array `value`.' }) @IsIn(['>', '>=', '<', '<=', '=', '!=', 'in', 'not_in']) operator: string;
    @ApiProperty({ description: 'Value to compare with: a number, a string, a boolean, or an array for `in` / `not_in`.', example: 25000 }) value: unknown;
}

export class RuleStepDto {
    @ApiProperty({ description: 'Step number (1–20). Lower steps are decided first; approvers with the same number decide in parallel.', example: 1 }) @IsInt() @Min(1) @Max(20) step: number;
    @ApiProperty({ required: false, example: 'Finance', description: 'Name of the step.' }) @IsOptional() @IsString() @MaxLength(80) name?: string;
    @ApiProperty({ description: 'Who approves: `{ membership_id }` for a member, or `{ team_id }` for the lead of a team.', example: { membership_id: '2f1d3c4b-5a69-4e7d-8c1b-0a9f8e7d6c5b' } }) @IsObject() approver: { membership_id?: string; team_id?: string };
}

@ApiSchema({ name: 'ContractCreateApprovalRuleDto' })
export class CreateApprovalRuleDto {
    @ApiProperty({ description: 'Rule name.', example: 'Contracts over 25k need Finance' }) @IsString() @MinLength(1) @MaxLength(160) name: string;
    @ApiProperty({ type: [RuleConditionDto], description: 'All conditions must match for the rule to apply. An empty list matches every contract.' }) @IsArray() @ValidateNested({ each: true }) @Type(() => RuleConditionDto) conditions: RuleConditionDto[];
    @ApiProperty({ type: [RuleStepDto], description: 'Approval steps the rule adds.' }) @IsArray() @ValidateNested({ each: true }) @Type(() => RuleStepDto) steps: RuleStepDto[];
    @ApiProperty({ required: false, description: 'Evaluation order, lowest first (default 0).' }) @IsOptional() @IsInt() priority?: number;
    @ApiProperty({ required: false, description: 'Whether the rule is applied (default `true`).' }) @IsOptional() @IsBoolean() enabled?: boolean;
}
@ApiSchema({ name: 'ContractUpdateApprovalRuleDto' })
export class UpdateApprovalRuleDto extends PartialType(CreateApprovalRuleDto) { }

// --- Queries -------------------------------------------------------------------------------

export const LibraryQuerySchema = BaseListQuerySchema.extend({
    archived: boolish.describe('Contract types only: `true` returns only archived types; otherwise archived types are excluded.'),
    status: z.string().optional().describe('Templates: `DRAFT`, `PUBLISHED` or `DEPRECATED`. Clauses: `DRAFT`, `ACTIVE` or `DEPRECATED`. Ignored for contract types.'),
    category: z.string().optional().describe('Clauses only: category, e.g. `liability` or `payment`.'),
    type_id: z.string().uuid().optional().describe('Templates only: templates of this contract type.'),
});
export type LibraryQuery = z.infer<typeof LibraryQuerySchema>;

export const TemplateStatusValues = ContractTemplateStatus;

// --- Zod twins for MCP tools (same fields and limits as the DTO classes above) ----------

const jsonObject = z.record(z.string(), z.unknown());

export const CreateContractTypeSchema = z.object({
    name: z.string().min(1).max(120).describe('Display name; a unique slug is derived from it.'),
    description: z.string().max(2000).optional(),
    default_template_id: z.string().uuid().optional().describe('Template used for new contracts of this type when none is given.'),
    required_metadata: z.array(z.string()).optional().describe('Contract fields that must have a value before a version can be submitted for approval, e.g. `["start_date","end_date","total_value"]`.'),
    approval_workflow: z.array(jsonObject).optional().describe('Approval steps used when no approval rule matches: `[{ step, name, approver: { membership_id } | { team_id } }]`.'),
    signature_requirements: jsonObject.optional().describe('Free-form signature requirements (stored as JSON).'),
    default_renewal_type: z.nativeEnum(ContractRenewalType).optional().describe('`NONE`, `MANUAL`, `AUTOMATIC` or `EVERGREEN`.'),
    default_notice_days: z.number().int().min(0).max(3650).optional(),
    reminder_windows_days: z.array(z.number().int().min(0)).optional().describe('Reminder windows in days before end date / notice deadline (default `[90, 60, 30, 14, 7]`; empty turns reminders off).'),
    retention_days: z.number().int().min(0).optional().describe('Days after a contract of this type closes before it may be deleted; omit to keep closed contracts indefinitely.'),
    sort_order: z.number().int().optional(),
});
export const UpdateContractTypeSchema = CreateContractTypeSchema.partial();

export const TemplateSectionSchema = z.object({
    key: z.string().regex(/^[a-z0-9_]{1,60}$/, 'key must be lowercase letters, digits or _').describe('Unique key of the section within the version.'),
    title: z.string().min(1).max(200),
    body: z.string().max(100_000).optional().describe('Markdown body with `{{placeholders}}` such as `{{customer.name}}`.'),
    clause_key: z.string().optional().describe('Key of a library clause to embed; used when `body` is empty.'),
    is_optional: z.boolean().optional(),
    is_appendix: z.boolean().optional().describe('Appendix sections start on a new page in the PDF.'),
    sort_order: z.number().int().optional(),
});

export const TemplateVersionSchema = z.object({
    change_summary: z.string().max(500).optional(),
    sections: z.array(TemplateSectionSchema).max(200).describe('Sections in order; keys must be unique.'),
    variables: z.array(jsonObject).optional(),
    conditional_rules: z.array(jsonObject).optional(),
    signature_blocks: z.array(jsonObject).optional(),
    required_fields: z.array(z.string()).optional(),
});

export const CreateContractTemplateSchema = TemplateVersionSchema.extend({
    name: z.string().min(1).max(160),
    description: z.string().max(2000).optional(),
    type_id: z.string().uuid().optional().describe('Contract type the template belongs to.'),
    language: z.string().max(10).optional().describe('Language of the template (default `en`).'),
    publish: z.boolean().optional().describe('Publish version 1 right away (default `false`: the template stays `DRAFT`).'),
});

export const UpdateContractTemplateSchema = z.object({
    name: z.string().min(1).max(160).optional(),
    description: z.string().max(2000).optional(),
    type_id: z.string().uuid().optional(),
    language: z.string().max(10).optional(),
});

export const CreateContractClauseSchema = z.object({
    key: z.string().regex(/^[a-z0-9_]{2,80}$/, 'key must be lowercase letters, digits or _').describe('Unique key templates use to embed the clause (`clause_key`).'),
    name: z.string().min(1).max(160),
    category: z.enum(CLAUSE_CATEGORIES),
    description: z.string().max(2000).optional(),
    text: z.string().min(1).max(50_000).describe('Clause text in Markdown; becomes version 1.'),
    status: z.nativeEnum(ContractClauseStatus).optional().describe('`DRAFT`, `ACTIVE` (default) or `DEPRECATED`.'),
    usage_restrictions: jsonObject.optional(),
});

export const UpdateContractClauseSchema = z.object({
    name: z.string().min(1).max(160).optional(),
    category: z.enum(CLAUSE_CATEGORIES).optional(),
    description: z.string().max(2000).optional(),
    status: z.nativeEnum(ContractClauseStatus).optional().describe('`DEPRECATED` stamps `deprecated_at`; any other status clears it.'),
    usage_restrictions: jsonObject.optional(),
});

export const ClauseVersionSchema = z.object({
    text: z.string().min(1).max(50_000).describe('New clause text in Markdown.'),
    change_summary: z.string().max(500).optional(),
    effective_date: dateString.optional().describe('Date the new text takes effect (YYYY-MM-DD). Defaults to now.'),
});

export const RuleConditionSchema = z.object({
    field: z.string().describe('`total_value`, `one_time_value`, `recurring_value`, `type_id`, `risk_level`, `renewal_type`, `relation_kind`, `currency`, `processes_personal_data` or `term_months`.'),
    operator: z.enum(['>', '>=', '<', '<=', '=', '!=', 'in', 'not_in']),
    value: z.union([z.number(), z.string(), z.boolean(), z.array(z.union([z.number(), z.string()]))]).describe('Value to compare with; an array for `in` / `not_in`.'),
});

export const RuleStepSchema = z.object({
    step: z.number().int().min(1).max(20).describe('Lower steps are decided first; the same number decides in parallel.'),
    name: z.string().max(80).optional(),
    approver: z.object({ membership_id: z.string().uuid().optional(), team_id: z.string().uuid().optional() }).describe('`{ membership_id }` for a member or `{ team_id }` for the lead of a team.'),
});

export const CreateApprovalRuleSchema = z.object({
    name: z.string().min(1).max(160),
    conditions: z.array(RuleConditionSchema).describe('All must match; an empty list matches every contract.'),
    steps: z.array(RuleStepSchema),
    priority: z.number().int().optional().describe('Evaluation order, lowest first (default 0).'),
    enabled: z.boolean().optional().describe('Default `true`.'),
});
export const UpdateApprovalRuleSchema = CreateApprovalRuleSchema.partial();
