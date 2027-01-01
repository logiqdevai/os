import { ApiProperty, PartialType, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEnum, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { ProposalSectionType } from 'generated/prisma';
import { z } from 'zod';

export class TemplateSectionDto {
    @ApiProperty({ enum: ProposalSectionType, description: 'Kind of section, e.g. `COVER`, `SCOPE`, `PRICING` or `CUSTOM`.' })
    @IsEnum(ProposalSectionType)
    type: ProposalSectionType;

    @ApiProperty({ description: 'Section heading.', example: 'Scope of work' })
    @IsString() @MinLength(1) @MaxLength(200)
    title: string;

    @ApiProperty({ required: false, description: 'Markdown body with `{{variables}}` such as `{{customer.name}}`, copied into new proposals.' })
    @IsOptional() @IsString() @MaxLength(100000)
    body_template?: string;

    @ApiProperty({ required: false, description: 'Marks the section as one authors should keep (stored on the template).' })
    @IsOptional() @IsBoolean()
    is_required?: boolean;
}

export class CreateProposalTemplateDto {
    @ApiProperty({ example: 'Website development', description: 'Template name.' })
    @IsString() @MinLength(1) @MaxLength(200)
    name: string;

    @ApiProperty({ required: false, description: 'What the template is for.' })
    @IsOptional() @IsString() @MaxLength(2000)
    description?: string | null;

    @ApiProperty({ required: false, example: 'website', description: 'Kind of work, used to filter templates.' })
    @IsOptional() @IsString() @MaxLength(60)
    work_type?: string | null;

    @ApiProperty({ required: false, example: 'en', description: 'Language of the template.' })
    @IsOptional() @IsString() @MaxLength(10)
    language?: string;

    @ApiProperty({ type: [TemplateSectionDto], description: 'Ordered sections copied into new proposals (up to 60).' })
    @IsArray() @ArrayMaxSize(60) @ValidateNested({ each: true }) @Type(() => TemplateSectionDto)
    sections: TemplateSectionDto[];

    @ApiProperty({ required: false, description: 'Default content for new proposals: `{ payment_terms, line_items[], payment_schedule[], tax_percent }`.', example: { payment_terms: 'Net 14', tax_percent: 24 } })
    @IsOptional() @IsObject()
    defaults?: Record<string, unknown> | null;

    @ApiProperty({ required: false, type: [String], example: ['customer.name', 'project.name'], description: 'Variables the sections use.' })
    @IsOptional() @IsArray() @ArrayMaxSize(60) @IsString({ each: true })
    variables?: string[];

    @ApiProperty({ required: false, example: 30, description: 'Days new proposals stay valid after sending (1–365).' })
    @IsOptional() @IsInt() @Min(1) @Max(365)
    default_validity_days?: number;

    @ApiProperty({ required: false, description: 'Make this the organization default template; the previous default is unset.' })
    @IsOptional() @IsBoolean()
    is_default?: boolean;

    @ApiProperty({ required: false, description: 'Why this save changes the template, stored on the version snapshot.' })
    @IsOptional() @IsString() @MaxLength(500)
    change_summary?: string;
}

export class UpdateProposalTemplateDto extends PartialType(CreateProposalTemplateDto) { }

const FIELDS = ['gross_total', 'net_total', 'discount_percent', 'discount_total', 'recurring_monthly', 'currency', 'requires_contract'] as const;
const OPERATORS = ['>', '>=', '<', '<=', '=', '!='] as const;

export class ApprovalConditionDto {
    @ApiProperty({ enum: FIELDS, description: 'Version fact to test: totals, discount, recurring monthly value, currency or `requires_contract`.' })
    @IsIn(FIELDS)
    field: (typeof FIELDS)[number];

    @ApiProperty({ enum: OPERATORS, description: 'Comparison operator.' })
    @IsIn(OPERATORS)
    operator: (typeof OPERATORS)[number];

    @ApiProperty({ description: 'Value to compare with: a number, a string (currency) or a boolean.', example: 10 })
    value: number | string | boolean;
}

export class ApprovalStepDto {
    @ApiProperty({ example: 1, description: 'Step number (1–10). Lower steps are decided first; approvers with the same number decide in parallel.' })
    @IsInt() @Min(1) @Max(10)
    step: number;

    @ApiProperty({ example: 'Finance', description: 'Name of the step.' })
    @IsString() @MinLength(1) @MaxLength(120)
    name: string;

    @ApiProperty({ description: 'Membership ID of the approver.' })
    @IsUUID()
    approver_membership_id: string;
}

@ApiSchema({ name: 'ProposalCreateApprovalRuleDto' })
export class CreateApprovalRuleDto {
    @ApiProperty({ example: 'Discount over 10%', description: 'Rule name.' })
    @IsString() @MinLength(1) @MaxLength(200)
    name: string;

    @ApiProperty({ type: [ApprovalConditionDto], description: 'All conditions must match for the rule to apply (1–10).' })
    @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => ApprovalConditionDto)
    conditions: ApprovalConditionDto[];

    @ApiProperty({ type: [ApprovalStepDto], description: 'Approval steps the rule adds (1–10).' })
    @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => ApprovalStepDto)
    steps: ApprovalStepDto[];

    @ApiProperty({ required: false, example: 100, description: 'Evaluation order, lowest first (default 100).' })
    @IsOptional() @IsNumber() @Min(0) @Max(10000)
    priority?: number;

    @ApiProperty({ required: false, description: 'Whether the rule is applied (default `true`).' })
    @IsOptional() @IsBoolean()
    enabled?: boolean;
}

@ApiSchema({ name: 'ProposalUpdateApprovalRuleDto' })
export class UpdateApprovalRuleDto extends PartialType(CreateApprovalRuleDto) { }

export const APPROVAL_FIELDS = FIELDS;

// --- Zod twins for MCP tools (same rules as the DTOs) --------------------------------------------

export const CreateProposalTemplateSchema = z.object({
    name: z.string().min(1).max(200),
    description: z.string().max(2000).nullish(),
    work_type: z.string().max(60).nullish().describe('Kind of work, used to filter templates.'),
    language: z.string().max(10).optional(),
    sections: z.array(z.object({
        type: z.nativeEnum(ProposalSectionType),
        title: z.string().min(1).max(200),
        body_template: z.string().max(100000).optional().describe('Markdown body with `{{variables}}` such as `{{customer.name}}`.'),
        is_required: z.boolean().optional(),
    })).max(60).describe('Ordered sections copied into new proposals (up to 60).'),
    defaults: z.record(z.string(), z.unknown()).nullish().describe('Default content for new proposals: `{ payment_terms, line_items[], payment_schedule[], tax_percent }`.'),
    variables: z.array(z.string()).max(60).optional(),
    default_validity_days: z.number().int().min(1).max(365).optional(),
    is_default: z.boolean().optional().describe('Make this the organization default template; the previous default is unset.'),
    change_summary: z.string().max(500).optional(),
});
export const UpdateProposalTemplateSchema = CreateProposalTemplateSchema.partial();

export const CreateProposalApprovalRuleSchema = z.object({
    name: z.string().min(1).max(200),
    conditions: z.array(z.object({
        field: z.enum(FIELDS),
        operator: z.enum(OPERATORS),
        value: z.union([z.number(), z.string(), z.boolean()]),
    })).min(1).max(10).describe('All conditions must match for the rule to apply (1–10).'),
    steps: z.array(z.object({
        step: z.number().int().min(1).max(10).describe('Lower steps are decided first; the same number decides in parallel.'),
        name: z.string().min(1).max(120),
        approver_membership_id: z.string().uuid(),
    })).min(1).max(10),
    priority: z.number().min(0).max(10000).optional().describe('Evaluation order, lowest first (default 100).'),
    enabled: z.boolean().optional(),
});
export const UpdateProposalApprovalRuleSchema = CreateProposalApprovalRuleSchema.partial();
