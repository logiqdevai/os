import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsEnum, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, IsBoolean } from 'class-validator';
import { MembershipStatus, PortalProfileChangeTarget, TicketPriority, TicketType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export const PortalListQuerySchema = BaseListQuerySchema.extend({
    status: z.string().max(40).optional().describe('List-specific state filter: `open` or `closed` for requests, `outstanding` or `paid` for invoices, `decided` for approval history. Ignored by other lists.'),
    project_id: z.string().uuid().optional().describe('Only items of this project (requests and documents).'),
});
export type PortalListQuery = z.infer<typeof PortalListQuerySchema>;

export class CreatePortalRequestDto {
    @ApiProperty({ example: 'The contact form does not send emails', description: 'What you need, in as much detail as helps (up to 20,000 characters).' })
    @IsString()
    @MinLength(3)
    @MaxLength(300)
    subject: string;

    @ApiProperty()
    @IsString()
    @MinLength(1)
    @MaxLength(20000)
    description: string;

    @ApiProperty({ enum: ['QUESTION', 'BUG', 'FEATURE_REQUEST', 'CHANGE_REQUEST', 'BILLING', 'ACCOUNT', 'OTHER'], description: 'Kind of request: `QUESTION`, `BUG`, `FEATURE_REQUEST`, `CHANGE_REQUEST`, `BILLING`, `ACCOUNT` or `OTHER`.' })
    @IsIn(['QUESTION', 'BUG', 'FEATURE_REQUEST', 'CHANGE_REQUEST', 'BILLING', 'ACCOUNT', 'OTHER'])
    type: TicketType;

    @ApiProperty({ required: false, enum: TicketPriority, description: 'How urgent it is: `LOW`, `NORMAL` (default), `HIGH` or `URGENT`.' })
    @IsOptional()
    @IsEnum(TicketPriority)
    priority?: TicketPriority;

    @ApiProperty({ required: false, description: 'One of your visible projects the request is about.' })
    @IsOptional()
    @IsUUID()
    project_id?: string;
}

export class UpdatePortalRequestDto {
    @ApiProperty({ required: false, description: 'New description (up to 20,000 characters).' })
    @IsOptional()
    @IsString()
    @MinLength(3)
    @MaxLength(300)
    subject?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(20000)
    description?: string;

    @ApiProperty({ required: false, enum: TicketPriority, description: 'New priority: `LOW`, `NORMAL`, `HIGH` or `URGENT`.' })
    @IsOptional()
    @IsEnum(TicketPriority)
    priority?: TicketPriority;
}

export class PortalMessageDto {
    @ApiProperty({ description: 'Message text (1–20,000 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(20000)
    body: string;
}

export class StartPortalConversationDto {
    @ApiPropertyOptional({ description: "Subject when the company's chat is created (1–300 characters). Defaults to the company name; ignored when the chat exists." })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(300)
    subject?: string;

    @ApiProperty({ description: 'Your message (1–20,000 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(20000)
    body: string;
}

export class PortalRatingDto {
    @ApiProperty({ minimum: 1, maximum: 5, description: 'Satisfaction score from 1 (poor) to 5 (excellent).' })
    @IsInt()
    @Min(1)
    @Max(5)
    rating: number;

    @ApiProperty({ required: false, description: 'Optional comment about the support you received.' })
    @IsOptional()
    @IsString()
    @MaxLength(4000)
    comment?: string;
}

export class DeliverableReviewDto {
    @ApiProperty({ enum: ['ACCEPTED', 'CHANGES_REQUESTED', 'REJECTED'], description: '`ACCEPTED`, `CHANGES_REQUESTED` or `REJECTED`.' })
    @IsIn(['ACCEPTED', 'CHANGES_REQUESTED', 'REJECTED'])
    decision: 'ACCEPTED' | 'CHANGES_REQUESTED' | 'REJECTED';

    @ApiProperty({ required: false, description: 'Feedback for the team; required unless the decision is `ACCEPTED` (up to 4,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(4000)
    comment?: string;
}

export class ProfileChangeRequestDto {
    @ApiProperty({ required: false, enum: PortalProfileChangeTarget, description: 'Record to change: `COMPANY` (default), `CONTACT` (send `contact_id`) or `BILLING_PROFILE` (billing details).' })
    @IsOptional()
    @IsEnum(PortalProfileChangeTarget)
    target?: PortalProfileChangeTarget;

    @ApiProperty({ required: false, description: 'Contact of your company to change; sets the target to `CONTACT`.' })
    @IsOptional()
    @IsUUID()
    contact_id?: string;

    @ApiProperty({ description: 'Proposed values keyed by field name. Only the editable fields of the target count (see your company profile).', example: { phone: '+30 210 000 0000', website: 'https://example.com' } })
    @IsObject()
    changes: Record<string, unknown>;
}

export class PortalTeamInviteDto {
    @ApiProperty({ type: [String], description: 'Email addresses to invite (1–20).' })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(20)
    @IsEmail({}, { each: true })
    emails: string[];

    @ApiProperty({ required: false, description: 'Customer role for the invitees. Defaults to the default customer role. It cannot grant permissions you do not have.' })
    @IsOptional()
    @IsUUID()
    role_id?: string;

    @ApiProperty({ required: false, description: 'Personal message included in the invitation email.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    message?: string;
}

export class PortalTeamUpdateDto {
    @ApiProperty({ required: false, description: 'New customer role. It cannot grant permissions you do not have.' })
    @IsOptional()
    @IsUUID()
    role_id?: string;

    @ApiProperty({ required: false, enum: ['ACTIVE', 'DEACTIVATED'], description: '`DEACTIVATED` to end access, `ACTIVE` to restore it.' })
    @IsOptional()
    @IsIn(['ACTIVE', 'DEACTIVATED'])
    status?: MembershipStatus;
}

export class KnowledgeFeedbackDto {
    @ApiProperty({ description: '`true` when the article helped, `false` when it did not.' })
    @IsBoolean()
    is_helpful: boolean;

    @ApiProperty({ required: false, description: 'Optional feedback for the agency (up to 2,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    comment?: string;
}
