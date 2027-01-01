import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsNumber, IsOptional, IsUUID, Max, Min, ValidateIf } from 'class-validator';
import { z } from 'zod';

export class UpdateAutomationSettingsDto {
    @ApiProperty({ required: false, example: 5000, description: 'Maximum live workflow runs started per hour across the organization. Further runs are recorded as `SKIPPED` with `rate_limited`.' })
    @IsOptional() @IsInt() @Min(1) @Max(1_000_000)
    org_rate_limit_per_hour?: number;

    @ApiProperty({ required: false, example: 500, description: 'Maximum live runs per hour for a workflow that sets no limit of its own.' })
    @IsOptional() @IsInt() @Min(1) @Max(1_000_000)
    default_rule_rate_limit_per_hour?: number;

    @ApiProperty({ required: false, description: 'Loop protection (1–10): how deep a chain of workflow-caused events may go before runs are skipped with `loop_depth_exceeded`, for workflows that set no depth of their own.' })
    @IsOptional() @IsInt() @Min(1) @Max(10)
    max_trigger_depth?: number;

    @ApiProperty({ required: false, description: 'Retries after a failed live run (0–20), for workflows that set no value of their own.' })
    @IsOptional() @IsInt() @Min(0) @Max(20)
    default_max_retries?: number;

    @ApiProperty({ required: false, description: 'Delay before the first retry in seconds (5–86400), doubling per attempt up to 6 hours, for workflows that set no value of their own.' })
    @IsOptional() @IsInt() @Min(5) @Max(86_400)
    default_retry_backoff_seconds?: number;

    @ApiProperty({ required: false, description: 'Master switch for destructive or customer-facing workflow steps. When off, such steps fail even in workflows that allow them. Changing it needs `automation.actions.destructive.enable`.' })
    @IsOptional() @IsBoolean()
    destructive_actions_enabled?: boolean;

    @ApiProperty({ required: false, description: 'When on, destructive steps in live runs of workflows with `require_approval_for_destructive` wait for the workflow owner\'s approval.' })
    @IsOptional() @IsBoolean()
    destructive_requires_approval?: boolean;

    @ApiProperty({ required: false, nullable: true, description: 'Days to keep workflow runs (7–3650); older runs are deleted. `null` keeps them forever.' })
    @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(7) @Max(3650)
    run_retention_days?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Days to keep bus events (7–3650). `null` keeps them forever.' })
    @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(7) @Max(3650)
    event_retention_days?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Days to keep scheduled job runs (7–3650); older runs are deleted. `null` keeps them forever.' })
    @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(7) @Max(3650)
    job_run_retention_days?: number | null;

    @ApiProperty({ required: false, description: 'Send an in-app notification when a workflow run is dead-lettered.' })
    @IsOptional() @IsBoolean()
    dead_letter_alerts_enabled?: boolean;

    @ApiProperty({ required: false, type: [String], description: 'Members (membership UUIDs, up to 50) who receive dead-letter alerts.' })
    @IsOptional() @IsArray() @ArrayMaxSize(50) @IsUUID('all', { each: true })
    dead_letter_alert_membership_ids?: string[];

    @ApiProperty({ required: false, description: 'Also alert the owner of the workflow whose run was dead-lettered.' })
    @IsOptional() @IsBoolean()
    dead_letter_alert_notify_rule_owner?: boolean;

    @ApiProperty({ required: false, nullable: true, description: 'Service account (UUID) that workflows without their own run-as account run as. Must be active. Changing it needs `automation.service_accounts.manage`; `null` removes it.' })
    @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID()
    default_service_account_id?: string | null;

    @ApiProperty({ required: false, example: 70, description: 'Default minimum confidence (0–100) for AI classify and extract steps that set no threshold of their own.' })
    @IsOptional() @IsNumber() @Min(0) @Max(100)
    ai_default_confidence_threshold?: number;
}

/** Zod twin of UpdateAutomationSettingsDto (MCP input; same fields and limits). */
export const UpdateAutomationSettingsSchema = z.object({
    org_rate_limit_per_hour: z.number().int().min(1).max(1_000_000).optional(),
    default_rule_rate_limit_per_hour: z.number().int().min(1).max(1_000_000).optional(),
    max_trigger_depth: z.number().int().min(1).max(10).optional(),
    default_max_retries: z.number().int().min(0).max(20).optional(),
    default_retry_backoff_seconds: z.number().int().min(5).max(86400).optional(),
    destructive_actions_enabled: z.boolean().optional().describe('Changing it needs automation.actions.destructive.enable'),
    destructive_requires_approval: z.boolean().optional(),
    run_retention_days: z.number().int().min(7).max(3650).nullable().optional(),
    event_retention_days: z.number().int().min(7).max(3650).nullable().optional(),
    job_run_retention_days: z.number().int().min(7).max(3650).nullable().optional(),
    dead_letter_alerts_enabled: z.boolean().optional(),
    dead_letter_alert_membership_ids: z.array(z.string().uuid()).max(50).optional(),
    dead_letter_alert_notify_rule_owner: z.boolean().optional(),
    default_service_account_id: z.string().uuid().nullable().optional().describe('Changing it needs automation.service_accounts.manage'),
    ai_default_confidence_threshold: z.number().min(0).max(100).optional(),
});
