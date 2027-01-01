import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { ModuleKey, NotificationCategory } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

/** Inbox tabs (14 §7): unread · read · all (not archived) · archived · snoozed · action (waiting on you). */
export const NOTIFICATION_STATES = ['unread', 'read', 'all', 'archived', 'snoozed', 'action'] as const;
export type NotificationState = (typeof NOTIFICATION_STATES)[number];

export const NotificationQuerySchema = BaseListQuerySchema.extend({
    state: z.enum(NOTIFICATION_STATES).optional().default('all').describe('Inbox tab: `all` (default, not archived or snoozed), `unread`, `read`, `archived`, `snoozed`, or `action` (waiting on an action from you).'),
    module: z.nativeEnum(ModuleKey).optional().describe('Only notifications from this module.'),
    category: z.nativeEnum(NotificationCategory).optional().describe('Only notifications of this category, e.g. `MENTION` or `APPROVAL`.'),
});
export type NotificationQuery = z.infer<typeof NotificationQuerySchema>;

export class UpdateNotificationDto {
    @ApiPropertyOptional({ description: 'true = mark read, false = mark unread' })
    @IsOptional()
    @IsBoolean()
    read?: boolean;

    @ApiPropertyOptional({ description: 'true = archive, false = move back to the inbox' })
    @IsOptional()
    @IsBoolean()
    archived?: boolean;

    @ApiPropertyOptional({ description: 'Hide the notification until this moment (ISO 8601); `null` unsnoozes it.', example: '2027-01-05T09:00:00Z', nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsDateString()
    snoozed_until?: string | null;
}

export const NOTIFICATION_BULK_ACTIONS = ['read', 'unread', 'archive', 'unarchive'] as const;
export type NotificationBulkAction = (typeof NOTIFICATION_BULK_ACTIONS)[number];

export class BulkNotificationDto {
    @ApiProperty({ type: [String], description: 'IDs of your notifications (1–200). IDs that are not yours are ignored.' })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(200)
    @IsUUID('all', { each: true })
    ids: string[];

    @ApiProperty({ enum: NOTIFICATION_BULK_ACTIONS, description: '`read` also marks them seen; `archive` hides them from the inbox; `unarchive` brings them back.' })
    @IsIn(NOTIFICATION_BULK_ACTIONS as unknown as string[])
    action: NotificationBulkAction;
}

export class ReadAllNotificationsDto {
    @ApiPropertyOptional({ enum: ModuleKey, description: 'Only notifications of this module' })
    @IsOptional()
    @IsEnum(ModuleKey)
    module?: ModuleKey;
}

export class NotificationActionDto {
    @ApiProperty({ example: 'acknowledge', description: 'Key of one of the notification\'s `actions`.' })
    @IsString()
    @MaxLength(60)
    action: string;
}

/** Zod twins for MCP tools (same rules as the REST bodies). */
export const UpdateNotificationSchema = z.object({
    id: z.string().uuid(),
    read: z.boolean().optional(),
    archived: z.boolean().optional(),
    snoozed_until: z.string().datetime().nullable().optional(),
});
export const ReadAllNotificationsSchema = z.object({ module: z.nativeEnum(ModuleKey).optional() });
export const BulkNotificationSchema = z.object({
    ids: z.array(z.string().uuid()).min(1).max(200).describe('IDs of your notifications (1–200); IDs that are not yours are ignored'),
    action: z.enum(NOTIFICATION_BULK_ACTIONS).describe('read (also marks them seen), unread, archive or unarchive'),
});
export const NotificationActionSchema = z.object({
    id: z.string().uuid(),
    action: z.string().max(60).describe('Key of one of the notification\'s actions (see notifications_notifications_get)'),
});
