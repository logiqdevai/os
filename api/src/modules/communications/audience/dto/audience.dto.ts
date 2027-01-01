import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { CommChannel, CommConsentSource, CommConsentStatus, CommRecipientKind, CommSuppressionReason, SegmentEntityType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';
import { SegmentNodeSchema } from '../segment-definition';

// ------------------------------------------------------------------ recipient lists

export class CreateRecipientListDto {
    @ApiProperty({ example: 'Webinar attendees — March', description: 'List name, unique in the organization (a list in the trash still holds its name).' })
    @IsString()
    @MinLength(1)
    @MaxLength(160)
    name: string;

    @ApiProperty({ required: false, description: 'Internal description of who is on the list and why.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ enum: CommChannel, required: false, description: 'Restrict the list to one channel. External addresses are validated for it. Omit for a list usable on both channels.' })
    @IsOptional()
    @IsEnum(CommChannel)
    channel?: CommChannel;
}
export class UpdateRecipientListDto extends PartialType(CreateRecipientListDto) { }

export class ListMemberInputDto {
    @ApiProperty({ enum: CommRecipientKind, description: 'Who the member is: `CRM_CONTACT` (needs `contact_id`), `MEMBERSHIP` (needs `membership_id`) or `EXTERNAL` (needs `address`).' })
    @IsEnum(CommRecipientKind)
    kind: CommRecipientKind;

    @ApiProperty({ required: false, description: 'CRM contact to add (UUID). Required for `CRM_CONTACT`.' })
    @IsOptional()
    @IsUUID()
    contact_id?: string;

    @ApiProperty({ required: false, description: 'Organization member to add (UUID). Required for `MEMBERSHIP`.' })
    @IsOptional()
    @IsUUID()
    membership_id?: string;

    @ApiProperty({ required: false, example: 'someone@example.com', description: 'Email address or E.164 phone number. Required for `EXTERNAL`; for `CRM_CONTACT` it overrides the contact address.' })
    @IsOptional()
    @IsString()
    @MaxLength(254)
    address?: string;

    @ApiProperty({ required: false, description: 'Display name used for personalization, mainly for external addresses.' })
    @IsOptional()
    @IsString()
    @MaxLength(160)
    name?: string;
}

export class AddListMembersDto {
    @ApiProperty({ type: [ListMemberInputDto], description: 'Members to add, at most 5,000 per call. Duplicates of existing members are skipped.' })
    @IsArray()
    @ArrayMaxSize(5000)
    @ValidateNested({ each: true })
    @Type(() => ListMemberInputDto)
    members: ListMemberInputDto[];
}

export const ListQuerySchema = BaseListQuerySchema.extend({
    channel: z.nativeEnum(CommChannel).optional().describe('Only lists for this channel, plus lists that work for both channels.'),
    archived: boolish.describe('`true` returns only archived lists; otherwise only active lists are returned.'),
});
export type ListQuery = z.infer<typeof ListQuerySchema>;

export const CreateRecipientListSchema = z.object({ name: z.string().min(1).max(160), description: z.string().max(2000).optional(), channel: z.nativeEnum(CommChannel).optional() });
export const ListMemberInputSchema = z.object({
    kind: z.nativeEnum(CommRecipientKind),
    contact_id: z.string().uuid().optional(),
    membership_id: z.string().uuid().optional(),
    address: z.string().max(254).optional(),
    name: z.string().max(160).optional(),
});

// ------------------------------------------------------------------ segments

export class CreateSegmentDto {
    @ApiProperty({ example: 'Active customers in Greece', description: 'Segment name, unique in the organization (a segment in the trash still holds its name).' })
    @IsString()
    @MinLength(1)
    @MaxLength(160)
    name: string;

    @ApiProperty({ required: false, description: 'Internal description of the audience.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ enum: SegmentEntityType, required: false, description: 'What the segment selects: CRM contacts (default), contacts by company fields, or organization members for internal announcements.' })
    @IsOptional()
    @IsEnum(SegmentEntityType)
    entity_type?: SegmentEntityType;

    @ApiProperty({ description: 'Filter tree: a rule `{ field, op, value }` or a group `{ and: [...] }` / `{ or: [...] }` with up to 50 nodes per group. Allowed fields and operators come from the segment builder fields endpoint.', example: { and: [{ field: 'company.type', op: 'eq', value: 'CUSTOMER' }] } })
    @IsObject()
    definition: Record<string, unknown>;

    @ApiProperty({ enum: CommChannel, required: false, description: 'Channel the segment is meant for; decides which address (email or phone) is used for members. Omit for both.' })
    @IsOptional()
    @IsEnum(CommChannel)
    channel?: CommChannel;

    @ApiProperty({ required: false, default: true, description: 'Campaigns skip contacts from this segment who have not opted in on the campaign channel.' })
    @IsOptional()
    @IsBoolean()
    require_consent?: boolean;

    @ApiProperty({ required: false, description: 'CRM saved view the segment was built from (UUID), for reference. Only set on creation.' })
    @IsOptional()
    @IsUUID()
    saved_view_id?: string;
}
export class UpdateSegmentDto extends PartialType(CreateSegmentDto) { }

export class PreviewSegmentDto {
    @ApiProperty({ enum: SegmentEntityType, required: false, description: 'What to select. Defaults to `CRM_CONTACT`.' })
    @IsOptional()
    @IsEnum(SegmentEntityType)
    entity_type?: SegmentEntityType;

    @ApiProperty({ description: 'Filter tree to evaluate, in the same format as a saved segment.', example: { and: [{ field: 'company.type', op: 'eq', value: 'CUSTOMER' }] } })
    @IsObject()
    definition: Record<string, unknown>;

    @ApiProperty({ enum: CommChannel, required: false, description: 'Channel used for the address and consent checks. Defaults to `EMAIL`.' })
    @IsOptional()
    @IsEnum(CommChannel)
    channel?: CommChannel;

    @ApiProperty({ required: false, description: 'Pass `false` to skip counting contacts without opt-in (`excluded.no_consent` is then 0).' })
    @IsOptional()
    @IsBoolean()
    require_consent?: boolean;
}

export const SegmentQuerySchema = BaseListQuerySchema.extend({
    entity_type: z.nativeEnum(SegmentEntityType).optional().describe('Only segments of this entity type.'),
    channel: z.nativeEnum(CommChannel).optional().describe('Only segments for this channel, plus segments without a channel.'),
    archived: boolish.describe('`true` returns only archived segments; otherwise only active segments are returned.'),
});
export type SegmentQuery = z.infer<typeof SegmentQuerySchema>;

export const CreateSegmentSchema = z.object({
    name: z.string().min(1).max(160),
    description: z.string().max(2000).optional(),
    entity_type: z.nativeEnum(SegmentEntityType).optional(),
    definition: SegmentNodeSchema,
    channel: z.nativeEnum(CommChannel).optional(),
    require_consent: z.boolean().optional(),
});

// ------------------------------------------------------------------ consent & suppression

export class SetConsentDto {
    @ApiProperty({ enum: CommConsentStatus, description: 'New consent status. `OPTED_IN` lifts unsubscribe suppressions (with double opt-in on, a new opt-in becomes `PENDING_DOUBLE_OPT_IN` until the contact confirms from the link sent to them); `OPTED_OUT` suppresses the address for marketing.' })
    @IsEnum(CommConsentStatus)
    status: CommConsentStatus;

    @ApiProperty({ enum: CommConsentSource, required: false, description: 'Where the consent came from. Defaults to `MANUAL`.' })
    @IsOptional()
    @IsEnum(CommConsentSource)
    source?: CommConsentSource;

    @ApiProperty({ required: false, description: 'Free-text note. When omitted, the previous note is kept.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    notes?: string;

    @ApiProperty({ required: false, example: { form_id: 'newsletter-footer', ip: '203.0.113.7', consent_text_version: '2026-01' }, description: 'Proof of consent as a JSON object, e.g. form, IP address and consent text version. When omitted, the previous evidence is kept.' })
    @IsOptional()
    @IsObject()
    evidence?: Record<string, unknown>;
}

export const ConsentQuerySchema = BaseListQuerySchema.extend({
    channel: z.nativeEnum(CommChannel).optional().describe('Only consent records of this channel.'),
    status: z.nativeEnum(CommConsentStatus).optional().describe('Only records with this consent status.'),
    source: z.nativeEnum(CommConsentSource).optional().describe('Only records from this source.'),
});
export type ConsentQuery = z.infer<typeof ConsentQuerySchema>;

export class CreateSuppressionDto {
    @ApiProperty({ enum: CommChannel, description: 'Channel of the address: `EMAIL` or `SMS`.' })
    @IsEnum(CommChannel)
    channel: CommChannel;

    @ApiProperty({ example: 'someone@example.com', description: 'Email address, or phone number in E.164 format (e.g. `+306912345678`) for SMS. Normalized before saving.' })
    @IsString()
    @MinLength(3)
    @MaxLength(254)
    address: string;

    @ApiProperty({ enum: CommSuppressionReason, required: false, default: 'MANUAL', description: 'Why the address is suppressed.' })
    @IsOptional()
    @IsEnum(CommSuppressionReason)
    reason?: CommSuppressionReason;

    @ApiProperty({ required: false, description: 'Internal note about the suppression.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    notes?: string;

    @ApiProperty({ required: false, example: '2027-03-31T00:00:00Z', description: 'When the suppression stops applying (ISO 8601). Omit for a permanent suppression.' })
    @IsOptional()
    @IsDateString()
    expires_at?: string;

    @ApiProperty({ required: false, description: 'Also block transactional and notification messages (invoices, contracts, system notices). Defaults to `false`: only marketing and one-off customer messages are blocked.' })
    @IsOptional()
    @IsBoolean()
    blocks_transactional?: boolean;
}

export class RemoveSuppressionDto {
    @ApiProperty({ required: false, description: 'Why the suppression is lifted. Appended to the entry notes.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    reason?: string;
}

export const SuppressionQuerySchema = BaseListQuerySchema.extend({
    channel: z.nativeEnum(CommChannel).optional().describe('Only entries of this channel.'),
    reason: z.nativeEnum(CommSuppressionReason).optional().describe('Only entries with this reason.'),
    removed: boolish.describe('`true` returns only removed (lifted) entries; otherwise only active entries are returned.'),
});
export type SuppressionQuery = z.infer<typeof SuppressionQuerySchema>;

export const CreateSuppressionSchema = z.object({
    channel: z.nativeEnum(CommChannel),
    address: z.string().min(3).max(254),
    reason: z.nativeEnum(CommSuppressionReason).optional(),
    notes: z.string().max(2000).optional(),
    expires_at: z.string().datetime().optional(),
    blocks_transactional: z.boolean().optional(),
});

export const UpdateRecipientListSchema = CreateRecipientListSchema.partial();
export const UpdateSegmentSchema = CreateSegmentSchema.partial();
export const RemoveSuppressionSchema = z.object({ reason: z.string().max(2000).optional().describe('Why the suppression is lifted; appended to the entry notes.') });
