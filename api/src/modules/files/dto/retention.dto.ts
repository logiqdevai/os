import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';
import { DocumentDeletionStatus, DocumentRetentionAction, DocumentRetentionAnchor, DocumentScope } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export class CreateRetentionPolicyDto {
    @ApiProperty({ example: 'Invoices — 7 years', description: 'Name of the policy, 1–120 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'What the policy covers and why, up to 1000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    description?: string;

    @ApiProperty({ required: false, description: 'ID of the document category this policy is for (UUID). Must belong to your organization.' })
    @IsOptional()
    @IsUUID()
    category_id?: string;

    @ApiProperty({ enum: DocumentScope, required: false, description: 'Document scope the policy is meant for (for example `CUSTOMER` or `EMPLOYEE` documents). Omit for all scopes.' })
    @IsOptional()
    @IsEnum(DocumentScope)
    scope?: DocumentScope;

    @ApiProperty({ required: false, example: 2555, description: 'Retention period in days, counted from `anchor`. Omit (or send `null`) to retain documents indefinitely.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    retain_days?: number;

    @ApiProperty({ enum: DocumentRetentionAnchor, required: false, description: 'Moment the retention period starts: `CREATED` (upload), `LAST_MODIFIED`, `ARCHIVED` or `RECORD_CLOSED` (the linked record, such as a project, is closed). Defaults to `CREATED`.' })
    @IsOptional()
    @IsEnum(DocumentRetentionAnchor)
    anchor?: DocumentRetentionAnchor;

    @ApiProperty({ enum: DocumentRetentionAction, required: false, description: 'What happens when the period ends: `ARCHIVE`, `SOFT_DELETE` (move to the trash) or `PERMANENT_DELETE`. Defaults to `ARCHIVE`.' })
    @IsOptional()
    @IsEnum(DocumentRetentionAction)
    action?: DocumentRetentionAction;

    @ApiProperty({ required: false, description: 'Whether the policy is applied to new documents. Defaults to `true`.' })
    @IsOptional()
    @IsBoolean()
    is_active?: boolean;
}

export class UpdateRetentionPolicyDto extends PartialType(CreateRetentionPolicyDto) { }

export class RequestDeletionDto {
    @ApiProperty({ description: 'ID of the document to delete permanently (UUID). The document must already be in the trash.' })
    @IsUUID()
    document_id: string;

    @ApiProperty({ required: false, description: 'Why the document should be deleted permanently, shown to the approver. Up to 1000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    reason?: string;
}

export class RejectDeletionDto {
    @ApiProperty({ required: false, description: 'Why the request is rejected, stored as `rejected_reason`. Up to 1000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    reason?: string;
}

/** `archived=true` lists the archived policies instead of the live ones. */
export const RetentionPolicyQuerySchema = z.object({ archived: boolish.describe('`true` lists archived policies instead of live ones. Defaults to `false`.') });
export type RetentionPolicyQuery = z.infer<typeof RetentionPolicyQuerySchema>;

export const DeletionQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(DocumentDeletionStatus).optional().describe('Only requests in this status: `REQUESTED` (waiting for approval), `APPROVED`, `EXECUTED`, `REJECTED` or `CANCELLED`.'),
});
export type DeletionQuery = z.infer<typeof DeletionQuerySchema>;

/** MCP twin of CreateRetentionPolicyDto. */
export const CreateRetentionPolicySchema = z.object({
    name: z.string().min(1).max(120).describe('Name of the policy, 1–120 characters.'),
    description: z.string().max(1000).optional().describe('What the policy covers and why, up to 1000 characters.'),
    category_id: z.string().uuid().optional().describe('ID of the document category this policy is for.'),
    scope: z.nativeEnum(DocumentScope).optional().describe('Document scope the policy is meant for. Omit for all scopes.'),
    retain_days: z.number().int().min(1).nullable().optional().describe('Retention period in days, counted from `anchor`. Omit or `null` to retain indefinitely.'),
    anchor: z.nativeEnum(DocumentRetentionAnchor).optional().describe('When the period starts: `CREATED` (default), `LAST_MODIFIED`, `ARCHIVED` or `RECORD_CLOSED`.'),
    action: z.nativeEnum(DocumentRetentionAction).optional().describe('What happens when the period ends: `ARCHIVE` (default), `SOFT_DELETE` or `PERMANENT_DELETE`.'),
    is_active: z.boolean().optional().describe('Whether the policy is applied. Defaults to `true`.'),
});

/** MCP twin of UpdateRetentionPolicyDto. */
export const UpdateRetentionPolicySchema = CreateRetentionPolicySchema.partial();

/** MCP twin of RequestDeletionDto. */
export const RequestDeletionSchema = z.object({
    document_id: z.string().uuid().describe('ID of the document to delete permanently. It must already be in the trash.'),
    reason: z.string().max(1000).optional().describe('Why the document should be deleted permanently, shown to the approver.'),
});

/** MCP twin of RejectDeletionDto. */
export const RejectDeletionSchema = z.object({
    reason: z.string().max(1000).optional().describe('Why the request is rejected.'),
});
