import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { z } from 'zod';

export class UpdateCommSettingsDto {
    @ApiProperty({ required: false, description: 'Campaigns need an approval before they can be scheduled or sent. Combine with `approval_min_recipients` to require it only for large sends.' }) @IsOptional() @IsBoolean() approval_required?: boolean;
    @ApiProperty({ required: false, nullable: true, example: 500, description: 'When `approval_required` is on, only campaigns with at least this many recipients need approval. `null` means every campaign needs approval.' }) @IsOptional() @IsInt() @Min(1) approval_min_recipients?: number | null;
    @ApiProperty({ required: false, example: '21:00', description: 'Start of the quiet hours (`HH:mm`, 24-hour clock). Campaign messages due inside the window wait until it ends, in the recipient\'s time zone when the campaign sends in each recipient\'s time zone, else in `default_timezone` (UTC when unset). The window may cross midnight. Transactional and notification messages are never delayed. Send `null` to clear.' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) quiet_hours_start?: string | null;
    @ApiProperty({ required: false, example: '08:00', description: 'End of the quiet hours (`HH:mm`, 24-hour clock). Send `null` to clear.' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) quiet_hours_end?: string | null;
    @ApiProperty({ required: false, nullable: true, example: 2, description: 'Frequency cap: the most campaign messages one recipient gets in any 7 days (a CRM contact across channels, otherwise the address). A campaign message over the cap is skipped and its recipient excluded with reason `frequency_capped`. Test sends do not count. `null` for no cap.' }) @IsOptional() @IsInt() @Min(1) max_marketing_per_week?: number | null;
    @ApiProperty({ required: false, nullable: true, example: 'Acme Agency, 12 Example St, Athens', description: 'Postal address added to the automatic unsubscribe footer of campaign emails, as anti-spam rules require.' }) @IsOptional() @IsString() @MaxLength(500) footer_address?: string | null;
    @ApiProperty({ required: false, description: 'Double opt-in (default on): a new `OPTED_IN` consent becomes `PENDING_DOUBLE_OPT_IN`, and the contact gets an email or SMS with a confirmation link (valid 7 days). Only confirmed consents (`OPTED_IN`) count for campaigns that require consent. Turn it off to record opt-ins directly.' }) @IsOptional() @IsBoolean() double_opt_in_default?: boolean;
    @ApiProperty({ required: false, nullable: true, example: 'en', description: 'Default language code for new communications.' }) @IsOptional() @IsString() @MaxLength(12) default_language?: string | null;
    @ApiProperty({ required: false, nullable: true, example: 'Europe/Athens', description: 'Default IANA time zone for scheduling.' }) @IsOptional() @IsString() @MaxLength(60) default_timezone?: string | null;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const UpdateCommSettingsSchema = z.object({
    approval_required: z.boolean().optional().describe('Campaigns need an approval before they can be scheduled or sent.'),
    approval_min_recipients: z.number().int().min(1).nullable().optional().describe('With approval_required, only campaigns with at least this many recipients need approval; null = every campaign.'),
    quiet_hours_start: z.string().regex(HHMM).nullable().optional().describe('Start of quiet hours (HH:mm); campaign messages due inside wait until the end. null clears.'),
    quiet_hours_end: z.string().regex(HHMM).nullable().optional().describe('End of quiet hours (HH:mm). null clears.'),
    max_marketing_per_week: z.number().int().min(1).nullable().optional().describe('Most campaign messages one recipient gets in any 7 days; null = no cap.'),
    footer_address: z.string().max(500).nullable().optional().describe('Postal address in the unsubscribe footer of campaign emails.'),
    double_opt_in_default: z.boolean().optional().describe('New OPTED_IN consents become PENDING_DOUBLE_OPT_IN until confirmed (default on).'),
    default_language: z.string().max(12).nullable().optional(),
    default_timezone: z.string().max(60).nullable().optional().describe('Default IANA time zone for scheduling.'),
});
