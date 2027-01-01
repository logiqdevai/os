import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { CampaignAbMetric, CampaignAudienceMode, CampaignStatus, CommChannel } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

export class CampaignAudienceInputDto {
    @ApiProperty({ enum: CampaignAudienceMode, required: false, default: 'INCLUDE', description: '`INCLUDE` adds the people of this source; `EXCLUDE` removes them from the included people.' })
    @IsOptional()
    @IsEnum(CampaignAudienceMode)
    mode?: CampaignAudienceMode;

    @ApiProperty({ required: false, description: 'Recipient list to use (UUID). Give exactly one of `list_id` or `segment_id`.' })
    @IsOptional()
    @IsUUID()
    list_id?: string;

    @ApiProperty({ required: false, description: 'Segment to use (UUID), evaluated at send time. Give exactly one of `list_id` or `segment_id`.' })
    @IsOptional()
    @IsUUID()
    segment_id?: string;
}

export class CreateCampaignDto {
    @ApiProperty({ example: 'November newsletter', description: 'Internal campaign name. Recipients never see it.' })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    name: string;

    @ApiProperty({ required: false, description: 'Internal description of the campaign goal.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ enum: CommChannel, description: 'Channel the campaign sends on: `EMAIL` or `SMS`. Cannot change after creation.' })
    @IsEnum(CommChannel)
    channel: CommChannel;

    @ApiProperty({ required: false, example: 'newsletter', description: 'Free-form type label for grouping and reporting, e.g. `newsletter` or `promotion`.' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    campaign_type?: string;

    @ApiProperty({ required: false, description: 'Template to copy content from (UUID). Its published version is copied when no `body_html` or `body_text` is sent. Must match the campaign channel.' })
    @IsOptional()
    @IsUUID()
    template_id?: string;

    @ApiProperty({ required: false, example: 'What is new in November, {{first_name | there}}', description: 'Email subject line with optional `{{variables}}`. Required to send an email campaign; ignored for SMS.' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    subject?: string;

    @ApiProperty({ required: false, description: 'Email preview text shown after the subject in most inboxes.' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    preheader?: string;

    @ApiProperty({ required: false, description: 'HTML body of an email with optional `{{variables}}`. An unsubscribe footer is added automatically when sending.' })
    @IsOptional()
    @IsString()
    @MaxLength(500_000)
    body_html?: string;

    @ApiProperty({ required: false, description: 'Plain-text body: the SMS text, or the text version of an email. Generated from `body_html` when omitted.' })
    @IsOptional()
    @IsString()
    @MaxLength(100_000)
    body_text?: string;

    @ApiProperty({ required: false, description: 'Sender identity to send from (UUID). Must be for the campaign channel and verified before sending.' })
    @IsOptional()
    @IsUUID()
    sender_identity_id?: string;

    @ApiProperty({ required: false, example: 'Acme Agency', description: 'Display name shown as the email sender, overriding the sender identity name.' })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    from_name?: string;

    @ApiProperty({ required: false, example: 'hello@agency.com', description: 'Address replies go to, overriding the sender identity reply-to.' })
    @IsOptional()
    @IsString()
    @MaxLength(254)
    reply_to_address?: string;

    @ApiProperty({ required: false, default: true, description: 'Track opens (pixel) and clicks (link redirect) for email.' })
    @IsOptional()
    @IsBoolean()
    tracking_enabled?: boolean;

    @ApiProperty({ required: false, default: true, description: 'Only send to CRM contacts who opted in on this channel. External list addresses are checked against suppressions only.' })
    @IsOptional()
    @IsBoolean()
    require_consent?: boolean;

    @ApiProperty({ required: false, example: { utm_source: 'newsletter', utm_medium: 'email' }, description: 'UTM parameters added to the links in the email HTML, as key/value pairs. Parameters a link already has are kept.' })
    @IsOptional()
    @IsObject()
    utm?: Record<string, string>;

    @ApiProperty({ required: false, description: 'Branch the campaign belongs to (UUID). Decides who sees it under branch-scoped permissions.' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: 'Preference-center topic of the campaign (UUID). Only contacts subscribed to the topic (or, without a choice, topics that are opt-in by default) receive it.' })
    @IsOptional()
    @IsUUID()
    topic_id?: string;

    @ApiProperty({ required: false, example: 5000, description: 'Throttle: at most this many messages per hour (10 to 1,000,000). Omit to send as fast as the provider allows.' })
    @IsOptional()
    @IsInt()
    @Min(10)
    @Max(1_000_000)
    send_rate_per_hour?: number;

    @ApiProperty({ required: false, example: 'Europe/Athens', description: 'IANA time zone the schedule and repeat rule are interpreted in. Defaults to UTC.' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    schedule_timezone?: string;

    @ApiProperty({ type: [CampaignAudienceInputDto], required: false, description: 'Lists and segments to include or exclude, up to 50.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(50)
    @ValidateNested({ each: true })
    @Type(() => CampaignAudienceInputDto)
    audiences?: CampaignAudienceInputDto[];

    @ApiProperty({ required: false, description: 'Turn the A/B test on or off. Variants are set with the replace A/B variants endpoint. Cannot be combined with `recurrence_rule`.' })
    @IsOptional()
    @IsBoolean()
    ab_test_enabled?: boolean;

    @ApiProperty({ required: false, enum: CampaignAbMetric, description: 'Metric that picks the winner: open rate or click rate of each variant.' })
    @IsOptional()
    @IsEnum(CampaignAbMetric)
    ab_metric?: CampaignAbMetric;

    @ApiProperty({ required: false, example: 20, description: 'Percentage of the audience in the test group (10 to 100). The winner goes to the rest after the test window; 100 means everyone is in the test and there is no winner phase.' })
    @IsOptional()
    @IsInt()
    @Min(10)
    @Max(100)
    ab_test_percent?: number;

    @ApiProperty({ required: false, example: 4, description: 'Test window in hours (1 to 168) before the winner is picked automatically.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(168)
    ab_wait_hours?: number;

    @ApiProperty({ required: false, description: 'Deliver at the scheduled local time in each recipient time zone. Recipients without a known time zone get it at the campaign time.' })
    @IsOptional()
    @IsBoolean()
    send_in_recipient_timezone?: boolean;

    @ApiProperty({ required: false, nullable: true, example: 'FREQ=WEEKLY;BYDAY=MO', description: 'Repeat rule in RFC 5545 RRULE format (`FREQ` DAILY, WEEKLY or MONTHLY with `INTERVAL`, `BYDAY`, `COUNT`, `UNTIL`). Each run resolves the audience again. `null` for a one-off campaign.' })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    recurrence_rule?: string | null;

    @ApiProperty({ required: false, nullable: true, example: '2027-06-30T00:00:00Z', description: 'When a repeating campaign stops (ISO 8601). `null` for no end date.' })
    @IsOptional()
    @IsDateString()
    recurrence_ends_at?: string | null;
}

export class UpdateCampaignDto extends PartialType(CreateCampaignDto) { }

export class SetAudienceDto {
    @ApiProperty({ type: [CampaignAudienceInputDto], description: 'The complete new audience, up to 50 entries. An empty list removes every source.' })
    @IsArray()
    @ArrayMaxSize(50)
    @ValidateNested({ each: true })
    @Type(() => CampaignAudienceInputDto)
    audiences: CampaignAudienceInputDto[];
}

export class ScheduleCampaignDto {
    @ApiProperty({ required: false, example: '2027-01-15T09:00:00Z', description: 'Send time (ISO 8601). Omit to start sending now. Must not be in the past.' })
    @IsOptional()
    @IsDateString()
    scheduled_at?: string;

    @ApiProperty({ required: false, example: 'Europe/Athens', description: 'IANA time zone of the schedule. Defaults to the campaign time zone, then UTC.' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    schedule_timezone?: string;
}

export class SubmitCampaignDto {
    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of up to 10 members asked to review. Anyone holding `communications.campaigns.approve` may decide, named or not.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @IsUUID('all', { each: true })
    approver_membership_ids?: string[];

    @ApiProperty({ required: false, description: 'Note for the reviewers.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    comment?: string;
}

export class CampaignDecisionDto {
    @ApiProperty({ required: false, description: 'Reason for the decision, shown with the approval. Explain what to change when rejecting.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    comment?: string;
}

export class TestSendDto {
    @ApiProperty({ type: [String], example: ['me@agency.com'], description: 'Up to 5 email addresses, or E.164 phone numbers for SMS campaigns.' })
    @IsArray()
    @ArrayMaxSize(5)
    @IsString({ each: true })
    addresses: string[];
}

export const CampaignQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.nativeEnum(CampaignStatus)).meta({ description: 'One or more campaign statuses, separated by commas.', example: 'SENDING,SCHEDULED' }),
    channel: z.nativeEnum(CommChannel).optional().describe('Only campaigns of this channel.'),
    owner_membership_id: z.string().uuid().optional().describe('Only campaigns owned by this member (membership UUID).'),
    archived: boolish.describe('`true` returns only archived campaigns; otherwise only active campaigns are returned.'),
});
export type CampaignQuery = z.infer<typeof CampaignQuerySchema>;

export const CampaignRecipientQuerySchema = BaseListQuerySchema.extend({
    status: z.string().optional().meta({ description: 'One or more recipient statuses separated by commas (e.g. `PENDING`, `EXCLUDED`, `SENT`, `DELIVERED`, `OPENED`, `CLICKED`, `BOUNCED`, `FAILED`, `UNSUBSCRIBED`). Unknown values are ignored.', example: 'BOUNCED,FAILED' }),
});
export type CampaignRecipientQuery = z.infer<typeof CampaignRecipientQuerySchema>;

const AudienceInputSchema = z.object({ mode: z.nativeEnum(CampaignAudienceMode).optional(), list_id: z.string().uuid().optional(), segment_id: z.string().uuid().optional() });

export const CreateCampaignSchema = z.object({
    name: z.string().min(1).max(200),
    description: z.string().max(2000).optional(),
    channel: z.nativeEnum(CommChannel),
    campaign_type: z.string().max(60).optional(),
    template_id: z.string().uuid().optional(),
    subject: z.string().max(300).optional(),
    preheader: z.string().max(300).optional(),
    body_html: z.string().max(500_000).optional(),
    body_text: z.string().max(100_000).optional(),
    sender_identity_id: z.string().uuid().optional(),
    from_name: z.string().max(120).optional(),
    reply_to_address: z.string().max(254).optional(),
    tracking_enabled: z.boolean().optional(),
    require_consent: z.boolean().optional(),
    branch_id: z.string().uuid().optional(),
    send_rate_per_hour: z.number().int().min(10).optional(),
    topic_id: z.string().uuid().nullable().optional(),
    ab_test_enabled: z.boolean().optional(),
    ab_metric: z.nativeEnum(CampaignAbMetric).optional(),
    ab_test_percent: z.number().int().min(10).max(100).optional(),
    ab_wait_hours: z.number().int().min(1).max(168).optional(),
    send_in_recipient_timezone: z.boolean().optional(),
    recurrence_rule: z.string().max(200).nullable().optional(),
    recurrence_ends_at: z.string().datetime().nullable().optional(),
    audiences: z.array(AudienceInputSchema).max(50).optional(),
});
export const SetAudienceSchema = z.object({ id: z.string().uuid(), audiences: z.array(AudienceInputSchema).max(50) });

/** A/B variants: the full list replaces the current one (2–5 variants; labels A, B, C … are assigned in order). */
export const CampaignVariantInputSchema = z.object({
    subject: z.string().max(300).optional().nullable().describe('Subject of this variant. Falls back to the campaign subject when empty.'),
    preheader: z.string().max(300).optional().nullable().describe('Preheader of this variant.'),
    body_html: z.string().max(500_000).optional().nullable().describe('HTML body of this variant (email only). Falls back to the campaign body when empty.'),
    body_text: z.string().max(100_000).optional().nullable().describe('Plain-text body of this variant (the SMS text for SMS). Generated from `body_html` when omitted.'),
    /** Share of the test group; omitted shares are split equally. */
    share_percent: z.number().int().min(1).max(100).optional().nullable().describe('Percentage of the test group that gets this variant. Variants without a share split the rest equally; shares adding up to more than 100 are scaled down.'),
});
export const SetVariantsSchema = z.object({
    variants: z.array(CampaignVariantInputSchema).max(5).describe('The complete list of variants: 2 to 5 to run a test, or an empty list to turn the test off. Labels A, B, C … are assigned in order.'),
});
export type SetVariantsInput = z.infer<typeof SetVariantsSchema>;

export const TestSendSchema = z.object({
    addresses: z.array(z.string()).max(5).describe('Up to 5 email addresses, or E.164 phone numbers for SMS campaigns.'),
});
