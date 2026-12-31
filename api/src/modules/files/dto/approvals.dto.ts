import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { DocumentApprovalDecision, DocumentApprovalStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export class CreateApprovalDto {
    @ApiProperty({ description: 'ID of the document to approve.' })
    @IsUUID()
    document_id: string;

    @ApiProperty({ required: false, description: 'ID of the version to approve. Defaults to the current version.' })
    @IsOptional()
    @IsUUID()
    version_id?: string;

    @ApiProperty({ type: [String], description: 'Membership IDs of the approvers (at least one, all active members). Duplicates are ignored; the order is kept.' })
    @IsArray()
    @ArrayMinSize(1)
    @IsUUID('all', { each: true })
    approver_membership_ids: string[];

    @ApiProperty({ required: false, description: '`true` (default): every approver must approve. `false`: the first approval completes the request.' })
    @IsOptional()
    @IsBoolean()
    require_all?: boolean;

    @ApiProperty({ required: false, description: 'Deadline for the decision (ISO 8601). Must be in the future.', example: '2027-01-15T17:00:00Z' })
    @IsOptional()
    @IsDateString()
    due_at?: string;

    @ApiProperty({ required: false, description: 'Title of the request. Defaults to "Approve <document> v<N>".' })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    title?: string;

    @ApiProperty({ required: false, description: 'Message to the approvers.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    message?: string;
}

@ApiSchema({ name: 'FileApprovalDecisionDto' })
export class ApprovalDecisionDto {
    @ApiProperty({ enum: DocumentApprovalDecision, description: 'Your decision. `REJECTED` and `CHANGES_REQUESTED` complete the request at once.' })
    @IsEnum(DocumentApprovalDecision)
    decision: DocumentApprovalDecision;

    @ApiProperty({ required: false, description: 'Explanation of the decision. Required unless the decision is `APPROVED`.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    comment?: string;
}

export const ApprovalQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(DocumentApprovalStatus).optional().describe('Only requests with this status.'),
    /** Waiting for the caller's decision. */
    mine: boolish.describe('`true` returns only pending requests waiting for your decision.'),
    /** Requested by the caller. */
    requested: boolish.describe('`true` returns only requests you created.'),
    document_id: z.string().uuid().optional().describe('Only requests for this document.'),
});
export type ApprovalQuery = z.infer<typeof ApprovalQuerySchema>;

export const CreateApprovalSchema = z.object({
    document_id: z.string().uuid().describe('ID of the document to approve.'),
    version_id: z.string().uuid().optional().describe('ID of the version to approve. Defaults to the current version.'),
    approver_membership_ids: z.array(z.string().uuid()).min(1).describe('Membership IDs of the approvers.'),
    require_all: z.boolean().optional().describe('`true` (default): every approver must approve. `false`: the first approval completes it.'),
    due_at: z.string().datetime().optional().describe('Deadline for the decision (ISO 8601), in the future.'),
    title: z.string().max(200).optional().describe('Title of the request.'),
    message: z.string().max(2000).optional().describe('Message to the approvers.'),
});

export const ApprovalDecisionSchema = z.object({
    id: z.string().uuid().describe('ID of the approval request.'),
    decision: z.nativeEnum(DocumentApprovalDecision).describe('Your decision.'),
    comment: z.string().max(2000).optional().describe('Explanation. Required unless the decision is `APPROVED`.'),
});
