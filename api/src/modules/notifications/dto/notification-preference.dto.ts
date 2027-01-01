import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { NotificationChannel, NotificationDeliveryMode, NotificationDigestFrequency, NotificationLevel, RecordEntityType } from 'generated/prisma';
import { z } from 'zod';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** NotificationRecipientSettings (preference layer 3): own row only. */
export class UpdateRecipientSettingsDto {
    @ApiPropertyOptional({ enum: NotificationLevel, description: 'Which notifications reach your inbox: `ALL`, `IMPORTANT_ONLY` (important or critical priority, mentions, direct messages, approvals, security and SLA), `MENTIONS_AND_DIRECT` (mentions, direct messages and replies) or `NONE`. Mandatory events always arrive.' }) @IsOptional() @IsEnum(NotificationLevel) level?: NotificationLevel;
    @ApiPropertyOptional({ description: 'Master switch for the in-app inbox.' }) @IsOptional() @IsBoolean() in_app_enabled?: boolean;
    @ApiPropertyOptional({ description: 'Receive notifications by email (when the organization enabled email).' }) @IsOptional() @IsBoolean() email_enabled?: boolean;
    @ApiPropertyOptional({ description: 'Receive notifications by SMS (when the organization enabled and connected SMS).' }) @IsOptional() @IsBoolean() sms_enabled?: boolean;
    @ApiPropertyOptional({ description: 'Receive browser push notifications on your registered devices.' }) @IsOptional() @IsBoolean() push_enabled?: boolean;
    @ApiPropertyOptional({ description: 'Show desktop notifications while the app is open.' }) @IsOptional() @IsBoolean() desktop_enabled?: boolean;
    @ApiPropertyOptional({ description: 'Play a sound for new notifications in the app.' }) @IsOptional() @IsBoolean() sound_enabled?: boolean;
    @ApiPropertyOptional({ description: 'Include the notification content in email, SMS and push; `false` hides it behind a generic text.' }) @IsOptional() @IsBoolean() show_previews?: boolean;
    @ApiPropertyOptional({ description: 'Turn on quiet hours (do not disturb): during them email and SMS are held until the quiet hours end and push is skipped. The inbox still receives everything.' }) @IsOptional() @IsBoolean() dnd_enabled?: boolean;
    @ApiPropertyOptional({ example: '22:00', nullable: true, description: 'Start of quiet hours (HH:MM, in `timezone`).' }) @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(HHMM, { message: 'Use HH:MM' }) dnd_start_time?: string | null;
    @ApiPropertyOptional({ example: '07:00', nullable: true, description: 'End of quiet hours (HH:MM, in `timezone`). May be earlier than the start for overnight hours.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(HHMM, { message: 'Use HH:MM' }) dnd_end_time?: string | null;
    @ApiPropertyOptional({ type: [Number], description: 'Days quiet hours apply: 0 = Sunday … 6 = Saturday; empty = every day.' })
    @IsOptional() @IsArray() @ArrayMaxSize(7) @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true })
    dnd_weekdays?: number[];
    @ApiPropertyOptional({ nullable: true, example: '2027-01-08T08:00:00Z', description: 'Treat everything until this moment as quiet hours (ISO 8601), e.g. during a vacation; `null` ends it.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() dnd_until?: string | null;
    @ApiPropertyOptional({ nullable: true, example: 'Europe/Athens', description: 'IANA time zone for quiet hours and digest times.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(64) timezone?: string | null;
    @ApiPropertyOptional({ description: 'Let mandatory and critical notifications through quiet hours. Default `true`.' }) @IsOptional() @IsBoolean() dnd_allow_critical?: boolean;
    @ApiPropertyOptional({ enum: NotificationDigestFrequency, description: '`IMMEDIATE` emails each notification as it happens; `HOURLY`, `DAILY` or `WEEKLY` batch email notifications into a digest.' }) @IsOptional() @IsEnum(NotificationDigestFrequency) digest_frequency?: NotificationDigestFrequency;
    @ApiPropertyOptional({ nullable: true, description: 'Hour of day (0–23, in `timezone`) daily and weekly digests are sent.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(23) digest_hour?: number | null;
    @ApiPropertyOptional({ nullable: true, description: 'Day weekly digests are sent: 0 = Sunday … 6 = Saturday.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(6) digest_weekday?: number | null;
    @ApiPropertyOptional({ nullable: true, example: 'en', description: 'Preferred language for notification templates, e.g. `en` or `el`.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(10) language?: string | null;
}

/** Per event type + channel switch (preference layer 2). */
export class SetEventPreferenceDto {
    @ApiProperty({ enum: NotificationChannel, description: 'Channel to change for this event type.' }) @IsEnum(NotificationChannel) channel: NotificationChannel;
    @ApiProperty({ description: '`true` to receive this event on the channel, `false` to stop.' }) @IsBoolean() enabled: boolean;
    @ApiPropertyOptional({ enum: NotificationDeliveryMode, description: '`IMMEDIATE`, `DIGEST` (batched into your digest) or `OFF`.' }) @IsOptional() @IsEnum(NotificationDeliveryMode) delivery_mode?: NotificationDeliveryMode;
}

/** Follow / mute a record (preference layer 1). The same API every module's "Follow" / "Mute" button calls. */
export class SetSubscriptionDto {
    @ApiProperty({ enum: RecordEntityType, description: 'Type of the record, e.g. `CRM_DEAL` or `TASK`.' }) @IsEnum(RecordEntityType) entity_type: RecordEntityType;
    @ApiProperty({ description: 'ID of the record (UUID).' }) @IsUUID() entity_id: string;
    @ApiPropertyOptional({ example: 'Acme website redesign', description: 'Label shown in your list of followed and muted records.' }) @IsOptional() @IsString() @MaxLength(200) entity_label?: string;
    @ApiProperty({ enum: ['follow', 'mute'], description: '`follow` or `mute` the record.' }) @IsIn(['follow', 'mute']) state: 'follow' | 'mute';
    @ApiPropertyOptional({ nullable: true, example: '2027-01-15T00:00:00Z', description: 'For `mute`: end of a temporary mute (ISO 8601). Omit for a permanent mute.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() muted_until?: string | null;
}

export const UpdateRecipientSettingsSchema = z.object({
    level: z.nativeEnum(NotificationLevel).optional(),
    in_app_enabled: z.boolean().optional(),
    email_enabled: z.boolean().optional(),
    sms_enabled: z.boolean().optional(),
    push_enabled: z.boolean().optional(),
    desktop_enabled: z.boolean().optional(),
    sound_enabled: z.boolean().optional(),
    show_previews: z.boolean().optional(),
    dnd_enabled: z.boolean().optional(),
    dnd_start_time: z.string().regex(HHMM).nullable().optional(),
    dnd_end_time: z.string().regex(HHMM).nullable().optional(),
    dnd_weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    dnd_until: z.string().datetime().nullable().optional(),
    dnd_allow_critical: z.boolean().optional(),
    timezone: z.string().max(64).nullable().optional(),
    digest_frequency: z.nativeEnum(NotificationDigestFrequency).optional(),
    digest_hour: z.number().int().min(0).max(23).nullable().optional().describe('Hour of day (0–23, in timezone) daily and weekly digests are sent'),
    digest_weekday: z.number().int().min(0).max(6).nullable().optional().describe('Day weekly digests are sent: 0 = Sunday … 6 = Saturday'),
    language: z.string().max(10).nullable().optional().describe('Preferred language for notification templates, e.g. en or el'),
});

/** MCP: same rules as PUT /notifications/preferences/events/:eventTypeId. */
export const SetEventPreferenceSchema = z.object({
    event_type_id: z.string().uuid().describe('Event type, as listed by notifications_event_preferences_list'),
    channel: z.nativeEnum(NotificationChannel),
    enabled: z.boolean().describe('true to receive this event on the channel, false to stop'),
    delivery_mode: z.nativeEnum(NotificationDeliveryMode).optional().describe('IMMEDIATE, DIGEST or OFF'),
});

/** MCP: same rules as PUT /notifications/preferences/subscriptions. */
export const SetSubscriptionSchema = z.object({
    entity_type: z.nativeEnum(RecordEntityType).describe('Type of the record, e.g. CRM_DEAL or TASK'),
    entity_id: z.string().uuid(),
    entity_label: z.string().max(200).optional().describe('Label shown in your list of followed and muted records'),
    state: z.enum(['follow', 'mute']),
    muted_until: z.string().datetime({ offset: true }).nullable().optional().describe('For mute: end of a temporary mute (ISO 8601); omit for a permanent mute'),
});
