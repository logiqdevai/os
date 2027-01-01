import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { z } from 'zod';
import { dateString } from '@/shared/utils/zod/zod-fields.utils';

@ApiSchema({ name: 'ContractCreateVersionDto' })
export class CreateVersionDto {
    @ApiProperty({ required: false, description: 'Copy from this version (defaults to the current version). Use an older version to restore it as a new draft.' })
    @IsOptional() @IsUUID() from_version_id?: string;
    @ApiProperty({ required: false, description: 'What changes in this version. Defaults to "Restored from <label>" when restoring.' }) @IsOptional() @IsString() @MaxLength(500) change_summary?: string;
}

export class UpdateVersionDto {
    @ApiProperty({ required: false, description: 'What changed in this version.' }) @IsOptional() @IsString() @MaxLength(500) change_summary?: string;
    @ApiProperty({ required: false, description: 'Show this version to the customer in the customer portal.' }) @IsOptional() @IsBoolean() customer_visible?: boolean;
}

export class SectionInputDto {
    @ApiProperty({ example: 'scope', description: 'Stable key of the section (lowercase letters, digits or `_`, unique in the version). Sections are matched by key, so keep it to preserve comments and obligations.' }) @Matches(/^[a-z0-9_]{1,60}$/, { message: 'key must be lowercase letters, digits or _' }) key: string;
    @ApiProperty({ description: 'Section heading.', example: 'Scope of services' }) @IsString() @MinLength(1) @MaxLength(200) title: string;
    @ApiProperty({ required: false, description: 'Section text in Markdown. Omitted means empty.' }) @IsOptional() @IsString() @MaxLength(100_000) body?: string;
    @ApiProperty({ required: false, description: 'Library clause version this section embeds, if any.' }) @IsOptional() @IsUUID() clause_version_id?: string;
    @ApiProperty({ required: false, description: 'Appendix sections start on a new page in the PDF (default `false`).' }) @IsOptional() @IsBoolean() is_appendix?: boolean;
}

export class UpdateSectionsDto {
    @ApiProperty({ type: [SectionInputDto], description: 'The complete, ordered list of sections. It replaces the draft content; keys you leave out are deleted.' })
    @IsArray() @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => SectionInputDto) sections: SectionInputDto[];
}

export class RequestReviewDto {
    @ApiProperty({ type: [String], required: false, description: 'Membership IDs of internal reviewers.' }) @IsOptional() @IsArray() @IsUUID('all', { each: true }) reviewer_membership_ids?: string[];
    @ApiProperty({ type: [String], required: false, description: 'CRM contact IDs of external (customer) reviewers.' }) @IsOptional() @IsArray() @IsUUID('all', { each: true }) reviewer_contact_ids?: string[];
    @ApiProperty({ required: false, description: 'When the review is due (ISO 8601).' }) @IsOptional() @IsDateString() due_at?: string;
    @ApiProperty({ required: false, description: 'Note for the reviewers.' }) @IsOptional() @IsString() @MaxLength(2000) comment?: string;
}

export class ReviewDecisionDto {
    @ApiProperty({ enum: ['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'], description: 'Your decision. `REJECTED` and `CHANGES_REQUESTED` send an in-review version back to draft.' }) @IsIn(['APPROVED', 'REJECTED', 'CHANGES_REQUESTED']) decision: 'APPROVED' | 'REJECTED' | 'CHANGES_REQUESTED';
    @ApiProperty({ required: false, description: 'Explanation of the decision.' }) @IsOptional() @IsString() @MaxLength(4000) comment?: string;
}

export class ApprovalStepDto {
    @ApiProperty({ description: 'Step number (1–20). Lower steps are decided first; approvers with the same number decide in parallel.', example: 1 }) @IsInt() @Min(1) @Max(20) step: number;
    @ApiProperty({ required: false, description: 'Name of the step.', example: 'Legal' }) @IsOptional() @IsString() @MaxLength(80) step_name?: string;
    @ApiProperty({ description: 'Membership ID of the approver.' }) @IsUUID() approver_membership_id: string;
}

export class SubmitApprovalDto {
    @ApiProperty({ type: [ApprovalStepDto], required: false, description: 'Approval steps to use instead of the rules. When omitted, the matching approval rules (or the contract type workflow) decide.' })
    @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ApprovalStepDto) steps?: ApprovalStepDto[];
    @ApiProperty({ required: false, description: 'Note for the approvers (stored in the audit event).' }) @IsOptional() @IsString() @MaxLength(2000) comment?: string;
}

@ApiSchema({ name: 'ContractApprovalDecisionDto' })
export class ApprovalDecisionDto {
    @ApiProperty({ enum: ['APPROVED', 'REJECTED'], description: '`APPROVED` moves the chain forward; `REJECTED` sends the version back to draft.' }) @IsIn(['APPROVED', 'REJECTED']) decision: 'APPROVED' | 'REJECTED';
    @ApiProperty({ required: false, description: 'Explanation of the decision.' }) @IsOptional() @IsString() @MaxLength(4000) comment?: string;
}

@ApiSchema({ name: 'ContractCreateCommentDto' })
export class CreateCommentDto {
    @ApiProperty({ required: false, description: 'Version the comment is on. Defaults to the current version.' }) @IsOptional() @IsUUID() version_id?: string;
    @ApiProperty({ required: false, description: 'Section of that version the comment is about.' }) @IsOptional() @IsUUID() section_id?: string;
    @ApiProperty({ required: false, description: 'Comment this one replies to. It must be on the same version with the same visibility.' }) @IsOptional() @IsUUID() parent_comment_id?: string;
    @ApiProperty({ description: 'Comment text.' }) @IsString() @MinLength(1) @MaxLength(10_000) body: string;
    @ApiProperty({ required: false, description: 'Internal comments are never shown to the customer (default `true`). Writing one needs `contracts.comments.internal.read`.' }) @IsOptional() @IsBoolean() is_internal?: boolean;
    @ApiProperty({ required: false, description: 'Blocks sending the version for signature until the comment is resolved (default `false`).' }) @IsOptional() @IsBoolean() is_blocking?: boolean;
}

export class ResolveCommentDto {
    @ApiProperty({ description: '`true` resolves the comment; `false` reopens it.' }) @IsBoolean() resolved: boolean;
}

export const CompareQuerySchema = z.object({ from: z.string().uuid().describe('ID of the older version (the base of the diff).'), to: z.string().uuid().describe('ID of the newer version.') });
export type CompareQuery = z.infer<typeof CompareQuerySchema>;

export const CommentsQuerySchema = z.object({
    version_id: z.string().uuid().optional().describe('Only comments on this version.'),
    section_id: z.string().uuid().optional().describe('Only comments on this section.'),
    resolved: z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean()).optional().describe('`true` returns only resolved comments, `false` only open ones; omit for both.'),
});
export type CommentsQuery = z.infer<typeof CommentsQuerySchema>;

export const ApprovalDecisionSchema = z.object({
    contract_id: z.string().uuid(),
    approval_id: z.string().uuid(),
    decision: z.enum(['APPROVED', 'REJECTED']),
    comment: z.string().max(4000).optional(),
});

// --- Zod twins for MCP tools (same fields and limits as the DTO classes above) ----------

export const CreateVersionSchema = z.object({
    from_version_id: z.string().uuid().optional().describe('Copy from this version (default: the current version). Use an older version to restore its text as a new draft.'),
    change_summary: z.string().max(500).optional(),
});

export const UpdateVersionSchema = z.object({
    change_summary: z.string().max(500).optional(),
    customer_visible: z.boolean().optional().describe('Show this version to the customer in the customer portal.'),
});

export const SectionInputSchema = z.object({
    key: z.string().regex(/^[a-z0-9_]{1,60}$/, 'key must be lowercase letters, digits or _').describe('Stable section key; keep it to preserve comments and obligations.'),
    title: z.string().min(1).max(200),
    body: z.string().max(100_000).optional().describe('Section text in Markdown.'),
    clause_version_id: z.string().uuid().optional().describe('Library clause version this section embeds.'),
    is_appendix: z.boolean().optional(),
});

export const UpdateSectionsSchema = z.object({
    sections: z.array(SectionInputSchema).max(300).describe('The complete, ordered list of sections. Keys left out are deleted.'),
});

export const RequestReviewSchema = z.object({
    reviewer_membership_ids: z.array(z.string().uuid()).optional().describe('Membership IDs of internal reviewers.'),
    reviewer_contact_ids: z.array(z.string().uuid()).optional().describe('CRM contact IDs of customer reviewers.'),
    due_at: dateString.optional().describe('When the review is due (ISO 8601).'),
    comment: z.string().max(2000).optional(),
});

export const ReviewDecisionSchema = z.object({
    decision: z.enum(['APPROVED', 'REJECTED', 'CHANGES_REQUESTED']).describe('`REJECTED` and `CHANGES_REQUESTED` send an in-review version back to draft.'),
    comment: z.string().max(4000).optional(),
});

export const CreateCommentSchema = z.object({
    version_id: z.string().uuid().optional().describe('Default: the current version.'),
    section_id: z.string().uuid().optional(),
    parent_comment_id: z.string().uuid().optional().describe('Comment this one replies to (same version and visibility).'),
    body: z.string().min(1).max(10_000),
    is_internal: z.boolean().optional().describe('Internal comments are never shown to the customer (default `true`; needs `contracts.comments.internal.read`).'),
    is_blocking: z.boolean().optional().describe('Blocks sending for signature until resolved (default `false`).'),
});

export const ResolveCommentSchema = z.object({
    resolved: z.boolean().describe('`true` resolves the comment; `false` reopens it.'),
});

export const SubmitApprovalSchema = z.object({
    contract_id: z.string().uuid(),
    version_id: z.string().uuid(),
    comment: z.string().max(2000).optional(),
});
