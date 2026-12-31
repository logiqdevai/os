import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsEnum, IsObject, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { SupportCannedResponseScope } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export const CannedQuerySchema = BaseListQuerySchema.extend({
    scope: z.nativeEnum(SupportCannedResponseScope).optional().describe('Only replies with this scope.'),
    category: z.string().max(80).optional().meta({ description: 'Only replies in this category (exact match).', example: 'Billing' }),
});
export type CannedQuery = z.infer<typeof CannedQuerySchema>;

export class CreateCannedResponseDto {
    @ApiProperty({ example: 'Refund policy', description: 'Name shown in the reply picker.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, example: '/refund', description: 'Shortcut typed in the composer: a slash followed by up to 40 lowercase letters, digits or dashes. Unique in the organization.' })
    @IsOptional()
    @Matches(/^\/[a-z0-9-]{1,40}$/, { message: 'Shortcut must look like /refund (lowercase letters, digits, dashes)' })
    shortcut?: string;

    @ApiProperty({ required: false, description: 'Free-text category used to group replies.', example: 'Billing' })
    @IsOptional()
    @IsString()
    @MaxLength(80)
    category?: string;

    @ApiProperty({ description: 'Reply text in Markdown. May contain the placeholders `{{customer.name}}`, `{{customer.first_name}}`, `{{ticket.reference}}`, `{{agent.name}}`, `{{agent.first_name}}` and `{{organization.name}}`.' })
    @IsString()
    @MinLength(1)
    @MaxLength(20000)
    body: string;

    @ApiProperty({ required: false, enum: SupportCannedResponseScope, description: 'Who can use the reply: `PERSONAL` (only you), `TEAM` (members of `team_id`) or `ORGANIZATION` (everyone). Shared scopes need `support.canned_responses.manage`. Default: `ORGANIZATION` with that permission, `PERSONAL` otherwise.' })
    @IsOptional()
    @IsEnum(SupportCannedResponseScope)
    scope?: SupportCannedResponseScope;

    @ApiProperty({ required: false, nullable: true, description: 'Team that can use the reply (ID). Required for the `TEAM` scope.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    team_id?: string | null;

    @ApiProperty({ required: false, description: 'Macro actions returned with the rendered reply for the client to apply, such as `status_slug`, `priority`, `assignee_membership_id` and `category_id`.', example: { status_slug: 'waiting-on-customer', priority: 'NORMAL' } })
    @IsOptional()
    @IsObject()
    actions?: Record<string, unknown>;
}

export class UpdateCannedResponseDto extends PartialType(CreateCannedResponseDto) { }

export class RenderCannedResponseDto {
    @ApiProperty({ required: false, description: 'Conversation to take the customer name and ticket reference from (ID).' })
    @IsOptional()
    @IsUUID()
    conversation_id?: string;

    @ApiProperty({ required: false, description: 'Ticket to take the reference and requester name from (ID). Takes precedence over the conversation.' })
    @IsOptional()
    @IsUUID()
    ticket_id?: string;
}
