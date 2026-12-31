import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsObject, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { AutomationApprovalDecision, AutomationRunMode, AutomationRunStatus, ModuleKey, PlatformEventSource } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

export const RunQuerySchema = BaseListQuerySchema.extend({
    status: csv(z.nativeEnum(AutomationRunStatus)).describe('Comma-separated run statuses, e.g. `FAILED,DEAD_LETTERED`.'),
    mode: z.nativeEnum(AutomationRunMode).optional().describe('`LIVE` for real runs, `TEST` or `DRY_RUN` for test runs.'),
    rule_id: z.string().uuid().optional().describe('Only runs of this workflow.'),
    trigger_key: z.string().optional().describe('Only runs started by this trigger key (exact match).'),
    entity_id: z.string().optional().describe('Only runs about this record ID.'),
    from: z.coerce.date().optional().meta({ description: 'Only runs created at or after this time (ISO 8601).', example: '2026-12-01T00:00:00Z' }),
    to: z.coerce.date().optional().meta({ description: 'Only runs created at or before this time (ISO 8601).', example: '2026-12-31T23:59:59Z' }),
});
export type RunQuery = z.infer<typeof RunQuerySchema>;

export const ApprovalQuerySchema = BaseListQuerySchema.extend({
    decision: z.nativeEnum(AutomationApprovalDecision).optional().describe('Only requests with this decision, e.g. `PENDING`.'),
    mine: boolish.describe('`true` limits the list to requests you can decide, even when you hold `automation.runs.read`.'),
});
export type ApprovalQuery = z.infer<typeof ApprovalQuerySchema>;

export const EventQuerySchema = BaseListQuerySchema.extend({
    event_key: z.string().optional().describe('Event key; end it with `*` to match a prefix, e.g. `crm.deal.*`.'),
    module: z.nativeEnum(ModuleKey).optional().describe('Only events published by this module.'),
    source: z.nativeEnum(PlatformEventSource).optional().describe('Where the event came from, e.g. the app (`MODULE`), the REST `API`, `MCP`, an `AUTOMATION` run or an `INBOUND_WEBHOOK`.'),
    entity_id: z.string().optional().describe('Only events about this record ID.'),
    state: z.enum(['matched', 'unmatched', 'failed', 'pending']).optional().describe('`matched`: started at least one workflow run. `unmatched`: processed, no workflow matched. `failed`: processing failed or dead-lettered. `pending`: not processed yet.'),
    from: z.coerce.date().optional().meta({ description: 'Only events that occurred at or after this time (ISO 8601).', example: '2026-12-01T00:00:00Z' }),
    to: z.coerce.date().optional().meta({ description: 'Only events that occurred at or before this time (ISO 8601).', example: '2026-12-31T23:59:59Z' }),
});
export type EventQuery = z.infer<typeof EventQuerySchema>;

export class DecideApprovalDto {
    @ApiProperty({ enum: [AutomationApprovalDecision.APPROVED, AutomationApprovalDecision.REJECTED], description: 'Your decision. The run continues on the matching path.' })
    @IsIn([AutomationApprovalDecision.APPROVED, AutomationApprovalDecision.REJECTED])
    decision: 'APPROVED' | 'REJECTED';

    @ApiProperty({ required: false, description: 'Reason or note stored with the decision and shown in the run history.' }) @IsOptional() @IsString() @MaxLength(2000)
    comment?: string;
}

export class PublishEventDto {
    @ApiProperty({ example: 'custom.lead_scored', description: 'Event key: `custom.` followed by 1–120 lowercase letters, digits, dots, dashes or underscores. Use the same key as the trigger of the workflows it should start.' })
    @Matches(/^custom\.[a-z0-9_.-]{1,120}$/, { message: 'event_key must look like custom.<name>' })
    event_key: string;

    @ApiProperty({ required: false, example: { lead_id: '8b2e4c1a-0d6f-4a5e-9b1c-2f3a4d5e6f70', score: 87 }, description: 'Event data, available to workflows as `{{event.payload.*}}` and sent to webhook subscribers as `data.object`.' }) @IsOptional() @IsObject()
    payload?: Record<string, unknown>;

    @ApiProperty({ required: false, description: 'ID of the record the event is about, if any.' }) @IsOptional() @IsString() @MaxLength(100)
    entity_id?: string;
}

export const PublishEventSchema = z.object({
    event_key: z.string().regex(/^custom\.[a-z0-9_.-]{1,120}$/),
    payload: z.record(z.string(), z.unknown()).optional(),
    entity_id: z.string().max(100).optional(),
});
