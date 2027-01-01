import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { SupportCsatScale } from 'generated/prisma';
import { z } from 'zod';

export class UpdateSupportSettingsDto {
    @ApiProperty({ required: false, example: 'SUP', description: 'Prefix of ticket references such as `SUP-1042`: 2 to 6 uppercase letters. Applies to new tickets.' })
    @IsOptional()
    @Matches(/^[A-Z]{2,6}$/, { message: 'ticket_prefix must be 2–6 uppercase letters' })
    ticket_prefix?: string;

    @ApiProperty({ required: false, nullable: true, description: 'SLA policy used when nothing more specific applies (ID). Also becomes the default policy.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    default_sla_policy_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Inbox for new tickets and conversations without one (ID). Also becomes the default inbox.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    default_inbox_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Close resolved tickets automatically after this many days (1 to 365); `null` turns auto-close off.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsInt()
    @Min(1)
    @Max(365)
    auto_close_after_days?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Hours without a reply after which an open ticket is marked inactive (1 to 8760): an hourly job sets its `inactive_since`, notifies the assignee and publishes `support.ticket.inactive` (automation rules can follow up or close it). The next reply or status change clears it. `null` turns it off.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsInt()
    @Min(1)
    @Max(8760)
    inactivity_after_hours?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Days after resolution during which a customer reply reopens a resolved ticket (1 to 365). A later reply reopens the conversation only; the ticket stays resolved and an internal note says why. `null`: a customer reply always reopens it.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsInt()
    @Min(1)
    @Max(365)
    reopen_window_days?: number | null;

    @ApiProperty({ required: false, description: 'Request a CSAT rating when a ticket or conversation is resolved.' })
    @IsOptional()
    @IsBoolean()
    csat_enabled?: boolean;

    @ApiProperty({ required: false, description: 'Minutes to wait after resolution before the CSAT survey is sent (0 to 10080). Rating links expire 14 days after that.' })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(10080)
    csat_delay_minutes?: number;

    @ApiProperty({ required: false, enum: SupportCsatScale, description: '`STARS_5`: ratings 1 to 5. `THUMBS`: 1 (down) or 5 (up).' })
    @IsOptional()
    @IsEnum(SupportCsatScale)
    csat_scale?: SupportCsatScale;

    @ApiProperty({ required: false, nullable: true, description: 'Question on the rating page; `null` uses "How would you rate the support you received?".' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(300)
    csat_question?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Text shown after a rating is submitted; `null` uses "Thank you for your feedback.".' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(300)
    csat_thank_you?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Ratings at or below this value (1 to 5) publish `support.csat.low_rating` instead of `support.csat.submitted`, so automations can follow up. `null` turns it off.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsInt()
    @Min(1)
    @Max(5)
    csat_follow_up_threshold?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Added below email replies from inboxes that have no signature of their own. Plain text or HTML.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(20000)
    default_signature?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Task priority to use for each ticket priority when a ticket is converted to a task; `null` uses the built-in mapping (`NORMAL` → `MEDIUM`, others unchanged).', example: { LOW: 'LOW', NORMAL: 'MEDIUM', HIGH: 'HIGH', URGENT: 'URGENT' } })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsObject()
    task_priority_mapping?: Record<string, string> | null;

    @ApiProperty({ required: false, nullable: true, description: 'Task type given to tasks created from tickets (ID).' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    default_task_type_id?: string | null;

    // --- AI (support.ai.configure) -------------------------------------------------
    @ApiProperty({ required: false, description: 'Organization-wide AI agent switch, reported by the AI status endpoint. The AI agent itself is turned on per channel.' })
    @IsOptional()
    @IsBoolean()
    ai_agent_enabled?: boolean;

    @ApiProperty({ required: false, nullable: true, example: 'claude-sonnet-5-6', description: 'Model of the organization\'s AI connection (Admin → Integrations) used for support reply suggestions, summaries, AI agent answers and ticket / task drafts. Must be a model of that connection\'s provider. `null` uses the connection\'s default model. Background detection keeps the low-cost model.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(80)
    ai_model?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Confidence (0 to 1) a ticket / task detection needs before a channel in work-detection `AUTO` mode creates it on its own; below it the detection becomes a proposal for a person. `null`: the channel `min_confidence` alone decides.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsNumber()
    @Min(0)
    @Max(1)
    ai_auto_classify_threshold?: number | null;

    @ApiProperty({ required: false, description: 'Whether AI replies need a person to approve them; reported by the AI status endpoint.' })
    @IsOptional()
    @IsBoolean()
    ai_require_reply_approval?: boolean;

    @ApiProperty({ required: false, description: 'Whether AI-created tasks need approval. When on, channels in work-detection `AUTO` mode propose tasks (accept / edit / reject) instead of creating them.' })
    @IsOptional()
    @IsBoolean()
    ai_require_task_approval?: boolean;

    @ApiProperty({ required: false, type: [String], description: 'Phrases that make the AI agent hand a conversation to a person on every channel, in addition to each channel handover phrases.', example: ['cancel my contract', 'lawyer'] })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    ai_escalation_intents?: string[];
}

export const AI_SETTING_KEYS = ['ai_agent_enabled', 'ai_model', 'ai_auto_classify_threshold', 'ai_require_reply_approval', 'ai_require_task_approval', 'ai_escalation_intents'] as const;

/** MCP: same fields and rules as PATCH /support/settings (the AI keys need support.ai.configure, the others support.settings.manage). */
export const SupportSettingsSchema = z.object({
    ticket_prefix: z.string().regex(/^[A-Z]{2,6}$/, 'ticket_prefix must be 2–6 uppercase letters').optional().describe('Prefix of ticket references such as SUP-1042; applies to new tickets'),
    default_sla_policy_id: z.string().uuid().nullable().optional(),
    default_inbox_id: z.string().uuid().nullable().optional(),
    auto_close_after_days: z.number().int().min(1).max(365).nullable().optional().describe('Close resolved tickets after this many days; null turns auto-close off'),
    inactivity_after_hours: z.number().int().min(1).max(8760).nullable().optional().describe('Hours without a reply after which an open ticket is marked inactive'),
    reopen_window_days: z.number().int().min(1).max(365).nullable().optional().describe('Days after resolution during which a customer reply reopens the ticket'),
    csat_enabled: z.boolean().optional(),
    csat_delay_minutes: z.number().int().min(0).max(10080).optional(),
    csat_scale: z.nativeEnum(SupportCsatScale).optional().describe('STARS_5 (1–5) or THUMBS (1 or 5)'),
    csat_question: z.string().max(300).nullable().optional(),
    csat_thank_you: z.string().max(300).nullable().optional(),
    csat_follow_up_threshold: z.number().int().min(1).max(5).nullable().optional().describe('Ratings at or below this value publish support.csat.low_rating'),
    default_signature: z.string().max(20000).nullable().optional(),
    task_priority_mapping: z.record(z.string(), z.string()).nullable().optional().describe('Task priority per ticket priority when a ticket is converted to a task'),
    default_task_type_id: z.string().uuid().nullable().optional(),
    ai_agent_enabled: z.boolean().optional(),
    ai_model: z.string().max(80).nullable().optional(),
    ai_auto_classify_threshold: z.number().min(0).max(1).nullable().optional(),
    ai_require_reply_approval: z.boolean().optional(),
    ai_require_task_approval: z.boolean().optional(),
    ai_escalation_intents: z.array(z.string()).optional().describe('Phrases that make the AI agent hand a conversation to a person on every channel'),
});
