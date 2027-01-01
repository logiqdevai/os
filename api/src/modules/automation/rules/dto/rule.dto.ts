import { ApiProperty, PartialType, ApiSchema } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { AutomationRuleScopeType, AutomationRuleStatus, AutomationRunMode, AutomationTriggerKind, ModuleKey, RecordEntityType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

// ---------------------------------------------------------------------------------------------------
// Zod: rule definition (shared by REST validation in the service and the MCP tools)
// ---------------------------------------------------------------------------------------------------
const OPERATORS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'not_contains', 'starts_with', 'ends_with', 'in', 'not_in', 'exists', 'not_exists', 'changed'] as const;

export const ConditionPredicateSchema = z.object({
    path: z.string().min(1).max(200),
    operator: z.enum(OPERATORS),
    value: z.unknown().optional(),
});

export type ConditionNodeInput = z.infer<typeof ConditionPredicateSchema> | { all?: ConditionNodeInput[]; any?: ConditionNodeInput[]; not?: ConditionNodeInput[] };

export const ConditionGroupSchema: z.ZodType<{ all?: ConditionNodeInput[]; any?: ConditionNodeInput[]; not?: ConditionNodeInput[] }> = z.lazy(() =>
    z.object({
        all: z.array(z.union([ConditionPredicateSchema, ConditionGroupSchema])).max(50).optional(),
        any: z.array(z.union([ConditionPredicateSchema, ConditionGroupSchema])).max(50).optional(),
        not: z.array(z.union([ConditionPredicateSchema, ConditionGroupSchema])).max(50).optional(),
    }),
);

export const GraphNodeSchema = z.object({
    id: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'block id: start with a letter, then lowercase letters, digits and _'),
    type: z.string().min(1).max(160),
    name: z.string().max(120).optional(),
    inputs: z.record(z.string(), z.unknown()).default({}),
    position: z.object({ x: z.number(), y: z.number() }).optional(),
    on_error: z.enum(['stop', 'continue', 'route']).optional(),
    disabled: z.boolean().optional(),
    sample: z.unknown().optional(),
});

export const GraphEdgeSchema = z.object({
    id: z.string().min(1).max(120),
    source: z.string().min(1).max(40),
    source_port: z.string().max(80).optional(),
    target: z.string().min(1).max(40),
});

/** 20 §2, §4 — the workflow graph: blocks (nodes) and connections (edges). Node `trigger` is the start. */
export const GraphSchema = z.object({
    nodes: z.array(GraphNodeSchema).min(1).max(200),
    edges: z.array(GraphEdgeSchema).max(400),
});

export const TriggerConfigSchema = z.object({
    cron: z.string().max(120).optional(),
    timezone: z.string().max(60).optional(),
    interval_seconds: z.number().int().min(60).max(31 * 86400).optional(),
    slug: z.string().max(80).optional(),
    entity_type: z.nativeEnum(RecordEntityType).optional(),
}).passthrough();

const ruleFields = {
    name: z.string().min(1).max(160),
    description: z.string().max(2000).nullish(),
    module: z.nativeEnum(ModuleKey).nullish(),
    trigger_kind: z.nativeEnum(AutomationTriggerKind),
    trigger_key: z.string().min(1).max(160),
    trigger_config: TriggerConfigSchema.nullish(),
    entity_type: z.nativeEnum(RecordEntityType).nullish(),
    conditions: ConditionGroupSchema.nullish(),
    graph: GraphSchema,
    scope_type: z.nativeEnum(AutomationRuleScopeType).optional(),
    branch_id: z.string().uuid().nullish(),
    team_id: z.string().uuid().nullish(),
    project_type_id: z.string().uuid().nullish(),
    project_id: z.string().uuid().nullish(),
    owner_membership_id: z.string().uuid().nullish(),
    run_as_service_account_id: z.string().uuid().nullish(),
    serialize_per_record: z.boolean().optional(),
    max_retries: z.number().int().min(0).max(20).nullish(),
    retry_backoff_seconds: z.number().int().min(5).max(86400).nullish(),
    rate_limit_per_hour: z.number().int().min(1).max(1_000_000).nullish(),
    max_trigger_depth: z.number().int().min(1).max(10).nullish(),
    allow_destructive_actions: z.boolean().optional(),
    require_approval_for_destructive: z.boolean().optional(),
    timeout_seconds: z.number().int().min(10).max(86400).nullish(),
    template_id: z.string().max(120).nullish(),
};

export const CreateRuleSchema = z.object(ruleFields);
export const UpdateRuleSchema = z.object(ruleFields).partial();
export type RuleInput = z.infer<typeof UpdateRuleSchema>;

// ---------------------------------------------------------------------------------------------------
// class-validator DTOs (REST); structure of conditions / actions is validated with the zod schema above.
// ---------------------------------------------------------------------------------------------------
export class CreateRuleDto {
    @ApiProperty({ example: 'Deal won → kick-off task', description: 'Workflow name, unique in the organization.' }) @IsString() @MinLength(1) @MaxLength(160)
    name: string;

    @ApiProperty({ required: false, nullable: true, description: 'What the workflow does and why.' }) @IsOptional() @IsString() @MaxLength(2000)
    description?: string | null;

    @ApiProperty({ enum: ModuleKey, required: false, nullable: true, description: 'Module the workflow is grouped under in lists.' }) @IsOptional() @IsEnum(ModuleKey)
    module?: ModuleKey | null;

    @ApiProperty({ enum: AutomationTriggerKind, description: 'What starts the workflow: an event on the bus, a schedule, a date on records, a person (manual) or an inbound webhook.' }) @IsEnum(AutomationTriggerKind)
    trigger_kind: AutomationTriggerKind;

    @ApiProperty({ example: 'crm.deal.won', description: 'Trigger key matching `trigger_kind`: an event key for `EVENT` (e.g. `crm.deal.won`, `custom.lead_scored`), `schedule.cron` for `SCHEDULE`, `manual` for `MANUAL`, `inbound_webhook.<slug>` for `INBOUND_WEBHOOK`, or a date trigger key (e.g. `date.tasks.task.due_date`) for `DATE_RELATIVE`.' }) @IsString() @MaxLength(160)
    trigger_key: string;

    @ApiProperty({ required: false, nullable: true, example: { cron: '0 9 * * 1', timezone: 'Europe/Athens' }, description: 'Trigger settings. `SCHEDULE`: `{ cron, timezone }` or `{ interval_seconds }` (at least 60). `DATE_RELATIVE`: `{ offset_days, direction }` with direction `before`, `after` or `on` and 0–365 days. `MANUAL`: `{ entity_type }` to offer the workflow on records of that type.' }) @IsOptional() @IsObject()
    trigger_config?: Record<string, unknown> | null;

    @ApiProperty({ enum: RecordEntityType, required: false, nullable: true, description: 'Record type the workflow works on, when the trigger does not imply it.' }) @IsOptional() @IsEnum(RecordEntityType)
    entity_type?: RecordEntityType | null;

    @ApiProperty({ required: false, nullable: true, example: { all: [{ path: 'event.payload.amount', operator: 'gte', value: 10000 }] }, description: 'Conditions the trigger event must meet before the graph runs: groups `all`, `any` and `not` of predicates `{ path, operator, value }` (nestable). Operators: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `not_contains`, `starts_with`, `ends_with`, `in`, `not_in`, `exists`, `not_exists`, `changed`.' }) @IsOptional() @IsObject()
    conditions?: Record<string, unknown> | null;

    @ApiProperty({ description: 'The workflow graph: `{ nodes: [{ id, type, name?, inputs, position?, on_error?, disabled? }], edges: [{ id, source, source_port?, target }] }`. Node `trigger` is the start. Node ids start with a letter and use lowercase letters, digits and `_`. `type` is a block key from the block library (e.g. `logic.if`, `flow.approval`) or `tool.<mcp_tool_name>`. `on_error` is `stop`, `continue` or `route`. Up to 200 nodes and 400 edges.' }) @IsObject()
    graph: Record<string, unknown>;

    @ApiProperty({ enum: AutomationRuleScopeType, required: false, description: 'Limits which events start the workflow: `ORGANIZATION` (default, all) or only events of one `BRANCH`, `TEAM`, `PROJECT_TYPE` or `PROJECT` (set the matching id). Also limits who can see the workflow.' }) @IsOptional() @IsEnum(AutomationRuleScopeType)
    scope_type?: AutomationRuleScopeType;

    @ApiProperty({ required: false, nullable: true, description: 'Branch for `scope_type: BRANCH` (UUID).' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID()
    branch_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Team for `scope_type: TEAM` (UUID).' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID()
    team_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Project type for `scope_type: PROJECT_TYPE` (UUID).' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID()
    project_type_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Project for `scope_type: PROJECT` (UUID).' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID()
    project_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Member responsible for the workflow (membership UUID). Defaults to you.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID()
    owner_membership_id?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Service account the workflow runs as (UUID); its permissions apply to every step. Setting or changing it needs `automation.service_accounts.manage`, and the account must be active. Without it, the organization default service account is used.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID()
    run_as_service_account_id?: string | null;

    @ApiProperty({ required: false, description: 'Run live runs for the same record one at a time: a run that finds another run of this workflow busy on the record waits and is retried shortly after.' }) @IsOptional() @IsBoolean()
    serialize_per_record?: boolean;

    @ApiProperty({ required: false, nullable: true, description: 'Retries after a failed live run (0–20). Empty uses the organization default.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(20)
    max_retries?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Delay before the first retry in seconds (5–86400), doubling per attempt up to 6 hours. Empty uses the organization default.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(5) @Max(86400)
    retry_backoff_seconds?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Maximum live runs per hour for this workflow; further runs are recorded as `SKIPPED` (`rate_limited`). Empty uses the organization default.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1)
    rate_limit_per_hour?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Loop protection (1–10): how many workflow-caused events deep a chain may go before runs are skipped with `loop_depth_exceeded`. Empty uses the organization default.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(10)
    max_trigger_depth?: number | null;

    @ApiProperty({ required: false, description: 'Allow destructive or customer-facing blocks (deletes, emails to customers, sensitive tools). Turning it on needs `automation.actions.destructive.enable`. At run time the organization setting `destructive_actions_enabled` must also be on, or the step fails.' }) @IsOptional() @IsBoolean()
    allow_destructive_actions?: boolean;

    @ApiProperty({ required: false, description: 'Before each destructive step of a live run, ask the workflow owner for approval (only while the organization setting `destructive_requires_approval` is on). Defaults to `true` when the workflow is published.' }) @IsOptional() @IsBoolean()
    require_approval_for_destructive?: boolean;

    @ApiProperty({ required: false, nullable: true, description: 'Intended maximum run duration in seconds (10–86400). Stored with each version but not enforced by the engine yet.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(10) @Max(86400)
    timeout_seconds?: number | null;

    @ApiProperty({ required: false, nullable: true, description: 'Start from a template: a system template key or an organization template ID. When `graph` is omitted, the template\'s trigger, conditions and graph are used.' }) @IsOptional() @IsString() @MaxLength(120)
    template_id?: string | null;
}

export class UpdateRuleDto extends PartialType(CreateRuleDto) { }

export class PublishRuleDto {
    @ApiProperty({ required: false, example: 'Added a wait step', description: 'Short note stored with the new version.' }) @IsOptional() @IsString() @MaxLength(500)
    change_summary?: string;
}

export class RunRuleDto {
    @ApiProperty({ required: false, example: { deal_id: '3f1c2a7e-5b4d-4c8e-9a1f-0e2d3c4b5a69', amount: 12000 }, description: 'Event payload, available to blocks as `{{event.payload.*}}`. Defaults to the trigger\'s sample payload.' }) @IsOptional() @IsObject()
    payload?: Record<string, unknown>;

    @ApiProperty({ required: false, description: 'ID of the record the event is about, exposed as `{{event.entity_id}}`.' }) @IsOptional() @IsString() @MaxLength(100)
    entity_id?: string;
}

export class TestRuleDto extends RunRuleDto {
    @ApiProperty({ enum: [AutomationRunMode.TEST, AutomationRunMode.DRY_RUN], default: AutomationRunMode.DRY_RUN, description: '`DRY_RUN` evaluates the workflow without executing actions; `TEST` executes the steps (needs `automation.rules.update`).' }) @IsOptional() @IsIn([AutomationRunMode.TEST, AutomationRunMode.DRY_RUN])
    mode?: AutomationRunMode;

    @ApiProperty({ required: false, default: true, description: 'Test the unpublished draft when there is one; `false` tests the live version.' }) @IsOptional() @IsBoolean()
    use_draft?: boolean;
}

export class TestNodeDto {
    @ApiProperty({ required: false, description: 'Sample trigger payload (`{{event.payload.*}}`). Defaults to the trigger\'s sample payload.' }) @IsOptional() @IsObject()
    payload?: Record<string, unknown>;

    @ApiProperty({ required: false, description: 'Sample `{{item}}` for a block inside a For each loop. Defaults to the first item of the loop\'s list.' }) @IsOptional()
    item?: unknown;

    @ApiProperty({ required: false, description: 'Sample record ID, exposed as `{{event.entity_id}}`.' }) @IsOptional() @IsString() @MaxLength(100)
    entity_id?: string;

    @ApiProperty({ required: false, default: false, description: 'Really run blocks that write (create, update, send). Needs `automation.rules.update`. Reads always run.' }) @IsOptional() @IsBoolean()
    execute?: boolean;

    @ApiProperty({ required: false, default: true, description: 'Test the block as it is in the unpublished draft; `false` uses the live version.' }) @IsOptional() @IsBoolean()
    use_draft?: boolean;
}

export class RunForRecordDto {
    @ApiProperty({ example: 'CRM_DEAL', description: 'Type of the record; must match the workflow\'s `trigger_config.entity_type`.' }) @IsEnum(RecordEntityType)
    entity_type: RecordEntityType;

    @ApiProperty({ description: 'ID of the record to run the workflow for.' }) @IsString() @MaxLength(100)
    entity_id: string;
}

export class DatePreviewDto {
    @ApiProperty({ example: 'date.tasks.task.due_date', description: 'Date trigger key from the trigger catalog.' }) @IsString() @MaxLength(160)
    trigger_key: string;

    @ApiProperty({ required: false, example: { offset_days: 3, direction: 'before' }, description: '`offset_days` (0–365) and `direction` (`before`, `after` or `on`) relative to the watched date.' }) @IsOptional() @IsObject()
    trigger_config?: Record<string, unknown>;
}

export class ImportRuleDto {
    @ApiProperty({ description: 'The document returned by the export endpoint (or just its `rule` object).' }) @IsObject()
    rule: Record<string, unknown>;
}

@ApiSchema({ name: 'AutomationCreateTemplateDto' })
export class CreateTemplateDto {
    @ApiProperty({ description: 'Workflow whose live definition becomes the template (UUID).' }) @IsUUID()
    from_rule_id: string;

    @ApiProperty({ example: 'Hand over won deals', description: 'Template name shown in the template gallery.' }) @IsString() @MinLength(1) @MaxLength(160)
    name: string;

    @ApiProperty({ required: false, description: 'What the template does.' }) @IsOptional() @IsString() @MaxLength(2000)
    description?: string;

    @ApiProperty({ required: false, example: 'Sales', description: 'Category used to group and filter templates.' }) @IsOptional() @IsString() @MaxLength(60)
    category?: string;
}

/** Zod twins of DatePreviewDto, ImportRuleDto and CreateTemplateDto (MCP inputs). */
export const DatePreviewSchema = z.object({
    trigger_key: z.string().max(160).describe('Date trigger key from the trigger catalog, e.g. date.tasks.task.due_date'),
    trigger_config: z.record(z.string(), z.unknown()).optional().describe('{ offset_days (0–365), direction: before | after | on }'),
});
export const ImportRuleSchema = z.object({ rule: z.record(z.string(), z.unknown()).describe('The document returned by automation_rules_export (or just its rule object)') });
export const CreateTemplateSchema = z.object({
    from_rule_id: z.string().uuid().describe('Workflow whose live definition becomes the template'),
    name: z.string().min(1).max(160),
    description: z.string().max(2000).optional(),
    category: z.string().max(60).optional(),
});

export const RuleQuerySchema =BaseListQuerySchema.extend({
    status: z.nativeEnum(AutomationRuleStatus).optional().describe('Only workflows in this status. Archived workflows are excluded unless you ask for `ARCHIVED`.'),
    enabled: boolish.describe('`true` for workflows that are on, `false` for those that are off.'),
    module: z.nativeEnum(ModuleKey).optional().describe('Only workflows grouped under this module.'),
    trigger_kind: z.nativeEnum(AutomationTriggerKind).optional().describe('Only workflows with this kind of trigger.'),
    trigger_key: z.string().optional().describe('Only workflows with exactly this trigger key, e.g. `crm.deal.won`.'),
    archived: boolish.describe('`true` lists archived workflows only (overrides `status`).'),
});
export type RuleQuery = z.infer<typeof RuleQuerySchema>;
