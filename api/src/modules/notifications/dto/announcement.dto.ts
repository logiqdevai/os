import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { AnnouncementStatus, NotificationPriority } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

/** Announcement.audience — null = every active member. */
export class AnnouncementAudienceDto {
    @ApiPropertyOptional({ type: [String], description: 'Members (membership UUIDs, up to 500).' }) @IsOptional() @IsArray() @ArrayMaxSize(500) @IsUUID('all', { each: true }) membership_ids?: string[];
    @ApiPropertyOptional({ type: [String], description: 'Teams whose current members are addressed (up to 100).' }) @IsOptional() @IsArray() @ArrayMaxSize(100) @IsUUID('all', { each: true }) team_ids?: string[];
    @ApiPropertyOptional({ type: [String], description: 'Branches whose current members are addressed (up to 100).' }) @IsOptional() @IsArray() @ArrayMaxSize(100) @IsUUID('all', { each: true }) branch_ids?: string[];
}

export class CreateAnnouncementDto {
    @ApiProperty({ example: 'Planned maintenance on Saturday', description: 'Headline, used as the notification title.' }) @IsString() @MinLength(1) @MaxLength(200) title: string;
    @ApiProperty({ example: 'The platform is unavailable 02:00–03:00 UTC.', description: 'Full text (up to 10,000 characters). Notifications show the first 280 characters.' }) @IsString() @MinLength(1) @MaxLength(10000) body: string;
    @ApiPropertyOptional({ enum: NotificationPriority, description: 'Priority of the notifications sent. Default `NORMAL`; `CRITICAL` passes quiet hours unless the recipient turned that off.' }) @IsOptional() @IsEnum(NotificationPriority) severity?: NotificationPriority;
    @ApiPropertyOptional({ type: AnnouncementAudienceDto, nullable: true, description: 'Who receives it: any combination of members, teams and branches. `null` or empty addresses every active member.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @ValidateNested() @Type(() => AnnouncementAudienceDto) audience?: AnnouncementAudienceDto | null;
    @ApiPropertyOptional({ description: 'Require each recipient to acknowledge it. The notification becomes mandatory and waits on them until acknowledged.' }) @IsOptional() @IsBoolean() requires_ack?: boolean;
    @ApiPropertyOptional({ nullable: true, description: 'Publish automatically at this moment (ISO 8601); a future time sets the status to `SCHEDULED`.', example: '2027-01-10T08:00:00Z' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() publish_at?: string | null;
    @ApiPropertyOptional({ nullable: true, example: '2027-01-17T00:00:00Z', description: 'When it ends (ISO 8601): it then moves to `EXPIRED` and leaves inboxes.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() expires_at?: string | null;
    @ApiPropertyOptional({ description: 'Publish immediately after saving instead of keeping a draft (publish_at is ignored)' }) @IsOptional() @IsBoolean() publish_now?: boolean;
}

export class UpdateAnnouncementDto extends PartialType(CreateAnnouncementDto) { }

export const AnnouncementQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(AnnouncementStatus).optional().describe('Only announcements in this status.'),
});
export type AnnouncementQuery = z.infer<typeof AnnouncementQuerySchema>;

export const CreateAnnouncementSchema = z.object({
    title: z.string().min(1).max(200),
    body: z.string().min(1).max(10000),
    severity: z.nativeEnum(NotificationPriority).optional(),
    audience: z.object({ membership_ids: z.array(z.string().uuid()).max(500).optional(), team_ids: z.array(z.string().uuid()).max(100).optional(), branch_ids: z.array(z.string().uuid()).max(100).optional() }).nullable().optional().describe('Members, teams and branches; null or empty addresses every active member'),
    requires_ack: z.boolean().optional(),
    publish_at: z.string().datetime().nullable().optional(),
    expires_at: z.string().datetime().nullable().optional(),
    publish_now: z.boolean().optional().describe('Publish immediately instead of saving a draft (publish_at is ignored)'),
});

/** MCP: same fields and rules as PATCH /announcements/:id. */
export const UpdateAnnouncementSchema = CreateAnnouncementSchema.partial().extend({ id: z.string().uuid() });
