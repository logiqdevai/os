import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { randomUUID } from 'crypto';
import {
    AutomationActionKind,
    AutomationApprovalDecision,
    AutomationRule,
    AutomationRunMode,
    AutomationRunStatus,
    AutomationStepStatus,
    AutomationTriggerKind,
    ModuleKey,
    PlatformEvent,
    Prisma,
    RecordEntityType,
} from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { EventsService, PublishedEvent } from '@/shared/events/events.service';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { BlockRegistryService } from '../catalog/block-registry.service';
import { portsOf } from '../catalog/block-catalog';
import { JobHandlerContext, JobHandlerRegistry } from '../jobs/job-handler.registry';
import { AutomationSettingsService } from '../settings/automation-settings.service';
import { ApprovalPoliciesService } from '../approval-policies/approval-policies.service';
import { ActionError, BlockExecutorService, BlockOutcome, EngineHooks, ExistingStep, summarize, toActionError, toList } from './block-executor.service';
import { automationRunStorage, backoffSeconds, evaluateConditions, resolveConditionValues, resolveTemplates } from './engine.utils';
import { LOOP_TYPE, indexGraph, GraphIndex, portOf, scopeNodeIds, topoOrder } from './graph.utils';
import { ConditionGroup, GraphEdge, GraphNode, RuleDefinition, RunScope, TRIGGER_NODE_ID, WorkflowGraph } from './rule-definition.types';

type Settings = Awaited<ReturnType<AutomationSettingsService['forOrganization']>>;

/** Event snapshot stored on the run (`AutomationRun.input.event`) and exposed to templates as `event`. */
export type EventSnapshot = RunScope['event'];

interface StartRunOptions {
    mode: AutomationRunMode;
    event: EventSnapshot;
    depth?: number;
    parent_run_id?: string | null;
    idempotency_key?: string;
    actor_membership_id?: string | null;
    scheduled_job_run_id?: string | null;
    /** "Run workflow" step of the parent run that waits for this run. */
    parent_run_step_id?: string | null;
    /** TEST / DRY_RUN of an unpublished draft. */
    definition?: RuleDefinition;
}

type LoadedRun = Prisma.AutomationRunGetPayload<{ include: { rule: true; steps: { include: { approval: true; waiter: true } } } }>;
type ExistingStepRow = LoadedRun['steps'][number];

interface WalkState {
    run: LoadedRun;
    ctx: OrgContext;
    settings: Settings;
    idx: GraphIndex;
    /** `${node id}|${iteration}` → step row. */
    existing: Map<string, ExistingStepRow>;
    nextIndex: number;
    executions: number;
}

/** A block paused the run (wait, approval, event). */
class Suspend {
    constructor(readonly status: AutomationRunStatus, readonly until: Date | null) { }
}
/** A Stop block ended the run. */
class StopRun {
    constructor(readonly status: 'succeeded' | 'failed', readonly message: string | null, readonly nodeId: string) { }
}
/** A block failed with on_error "stop". */
class NodeFailure {
    constructor(readonly nodeId: string, readonly error: ActionError) { }
}

const MAX_EXECUTIONS = 2000;
const MAX_LOOP_ITEMS = 1000;

const RESUMABLE: AutomationRunStatus[] = [AutomationRunStatus.PENDING, AutomationRunStatus.RETRY_SCHEDULED, AutomationRunStatus.WAITING, AutomationRunStatus.AWAITING_APPROVAL];
const LOCK_SECONDS = 600;

export const eventSnapshot = (e: Pick<PlatformEvent, 'id' | 'event_key' | 'entity_type' | 'entity_kind' | 'entity_id' | 'payload' | 'changes' | 'actor_membership_id' | 'occurred_at'>): EventSnapshot => ({
    id: e.id,
    event_key: e.event_key,
    entity_type: e.entity_type ?? e.entity_kind ?? null,
    entity_id: e.entity_id ?? null,
    payload: (e.payload as Record<string, unknown>) ?? {},
    changes: (e.changes as Record<string, unknown>) ?? null,
    actor_membership_id: e.actor_membership_id ?? null,
    occurred_at: e.occurred_at.toISOString(),
});

/**
 * 20 §2, §6 — the rule engine. Consumes the event bus, matches PUBLISHED + enabled rules, and executes runs:
 * trigger filter → graph of blocks (module actions through their MCP tools under the run-as principal built with
 * `AuthorizationService.contextFor`, never with elevated rights) → retries with backoff → dead letter.
 * Loop protection uses `trigger_depth` (AsyncLocalStorage links events published by a run back to it);
 * idempotency keys, per-rule / per-organization rate limits and per-record serialization guard execution.
 */
@Injectable()
export class AutomationEngineService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(AutomationEngineService.name);
    private readonly listener = (event: PublishedEvent) => void this.onBusEvent(event);

    constructor(
        private readonly prisma: PrismaService,
        private readonly events: EventsService,
        private readonly authorization: AuthorizationService,
        private readonly audit: AuditService,
        private readonly settings: AutomationSettingsService,
        private readonly jobHandlers: JobHandlerRegistry,
        private readonly moduleRef: ModuleRef,
        private readonly policies: ApprovalPoliciesService,
        private readonly blocks: BlockRegistryService,
        private readonly executor: BlockExecutorService,
    ) { }

    onModuleInit() {
        this.events.bus.on('event', this.listener);
        this.jobHandlers.register({
            key: 'automation.rule.schedule',
            module: ModuleKey.AUTOMATION,
            name: 'Run a scheduled workflow',
            description: 'Starts the workflow linked to this job (SCHEDULE trigger).',
            run: (ctx) => this.runScheduledRule(ctx),
        });
        this.jobHandlers.register({
            key: 'automation.event.publish',
            module: ModuleKey.AUTOMATION,
            name: 'Publish a schedule event',
            description: 'Publishes `schedule.<name>` on the event bus so workflows, notifications and webhooks can react.',
            user_creatable: true,
            run: (ctx) => this.publishScheduleEvent(ctx),
        });
    }

    onModuleDestroy() {
        this.events.bus.off('event', this.listener);
    }

    // ---------------------------------------------------------------------------------------------
    // Event bus consumer
    // ---------------------------------------------------------------------------------------------

    private async onBusEvent(event: PublishedEvent) {
        try {
            const cause = automationRunStorage.getStore();
            if (cause) {
                await this.prisma.platformEvent.update({ where: { id: event.id }, data: { causation_run_id: cause.run_id, trigger_depth: cause.trigger_depth + 1 } });
            }
            await this.processEvent(event.id);
            await this.resumeWaiters(event.id);
        } catch (error) {
            this.logger.warn(`rule matching failed for ${event.event_key}: ${(error as Error).message}`);
            await this.prisma.platformEvent.update({ where: { id: event.id }, data: { processing_attempts: { increment: 1 }, processing_error: (error as Error).message.slice(0, 500), next_processing_at: new Date(Date.now() + 60_000) } }).catch(() => undefined);
        }
    }

    /** Match rules for one stored event and start their runs. Idempotent: a rule never runs twice for one event. */
    async processEvent(eventId: string) {
        const event = await this.prisma.platformEvent.findUnique({ where: { id: eventId } });
        if (!event?.organization_id) return 0;
        // An inbound endpoint may be linked to one workflow (20 §12): that workflow runs too, whatever its trigger key.
        const linkedRuleId = event.inbound_webhook_id
            ? (await this.prisma.automationInboundWebhook.findUnique({ where: { id: event.inbound_webhook_id }, select: { rule_id: true } }))?.rule_id ?? null
            : null;
        const match: Prisma.AutomationRuleWhereInput[] = [{ trigger_key: event.event_key, trigger_kind: { in: [AutomationTriggerKind.EVENT, AutomationTriggerKind.INBOUND_WEBHOOK] } }];
        if (linkedRuleId) match.push({ id: linkedRuleId });
        const rules = await this.prisma.automationRule.findMany({
            where: { organization_id: event.organization_id, status: 'PUBLISHED', enabled: true, archived_at: null, OR: match },
        });
        let started = 0;
        for (const rule of rules) {
            const run = await this.startRun(rule, {
                mode: AutomationRunMode.LIVE,
                event: eventSnapshot(event),
                depth: event.trigger_depth,
                parent_run_id: event.causation_run_id,
                idempotency_key: `event:${event.id}`,
            });
            if (run) started++;
        }
        await this.prisma.platformEvent.update({
            where: { id: event.id },
            data: { rules_processed_at: new Date(), rules_matched_count: started, processing_error: null, next_processing_at: null },
        });
        return started;
    }

    // ---------------------------------------------------------------------------------------------
    // Starting runs
    // ---------------------------------------------------------------------------------------------

    /** Create a run (or return null when out of scope); execution continues in the background. */
    async startRun(rule: AutomationRule, opts: StartRunOptions) {
        const settings = await this.settings.forOrganization(rule.organization_id);
        if (opts.mode === AutomationRunMode.LIVE && !this.inRuleScope(rule, opts.event)) return null;

        const depth = opts.depth ?? 0;
        const maxDepth = rule.max_trigger_depth ?? settings.max_trigger_depth;
        let skip: { code: string; message: string } | null = null;
        if (depth > maxDepth) {
            skip = { code: 'loop_depth_exceeded', message: `Loop protection: trigger depth ${depth} is above the limit of ${maxDepth}` };
        } else if (opts.mode === AutomationRunMode.LIVE) {
            const hourAgo = new Date(Date.now() - 3600_000);
            const [ruleCount, orgCount] = await Promise.all([
                this.prisma.automationRun.count({ where: { rule_id: rule.id, created_at: { gte: hourAgo }, mode: AutomationRunMode.LIVE, status: { not: AutomationRunStatus.SKIPPED } } }),
                this.prisma.automationRun.count({ where: { organization_id: rule.organization_id, created_at: { gte: hourAgo }, mode: AutomationRunMode.LIVE, status: { not: AutomationRunStatus.SKIPPED } } }),
            ]);
            const ruleLimit = rule.rate_limit_per_hour ?? settings.default_rule_rate_limit_per_hour;
            if (ruleCount >= ruleLimit) skip = { code: 'rate_limited', message: `Rule rate limit of ${ruleLimit} runs per hour reached` };
            else if (orgCount >= settings.org_rate_limit_per_hour) skip = { code: 'rate_limited', message: `Organization rate limit of ${settings.org_rate_limit_per_hour} runs per hour reached` };
        }

        const versionRow = opts.mode === AutomationRunMode.LIVE && rule.current_version > 0
            ? await this.prisma.automationRuleVersion.findUnique({ where: { rule_id_version: { rule_id: rule.id, version: rule.current_version } }, select: { id: true } })
            : null;
        const maxAttempts = opts.mode === AutomationRunMode.LIVE ? (rule.max_retries ?? settings.default_max_retries) + 1 : 1;
        const isTest = opts.mode !== AutomationRunMode.LIVE;
        const now = new Date();
        try {
            const run = await this.prisma.automationRun.create({
                data: {
                    organization_id: rule.organization_id,
                    rule_id: rule.id,
                    rule_version_id: versionRow?.id ?? null,
                    rule_version: rule.current_version,
                    mode: opts.mode,
                    status: skip ? AutomationRunStatus.SKIPPED : AutomationRunStatus.PENDING,
                    trigger_kind: rule.trigger_kind,
                    trigger_key: opts.event.event_key,
                    event_id: opts.event.id,
                    scheduled_job_run_id: opts.scheduled_job_run_id ?? null,
                    idempotency_key: isTest ? `${opts.mode.toLowerCase()}:${randomUUID()}` : opts.idempotency_key ?? `manual:${randomUUID()}`,
                    entity_type: toEntityType(opts.event.entity_type),
                    entity_kind: toEntityType(opts.event.entity_type) ? null : opts.event.entity_type,
                    entity_id: opts.event.entity_id,
                    input: { event: opts.event, ...(opts.definition ? { definition: opts.definition } : {}) } as unknown as Prisma.InputJsonValue,
                    actor_type: opts.actor_membership_id ? 'USER' : 'SYSTEM',
                    actor_membership_id: opts.actor_membership_id ?? null,
                    run_as_service_account_id: rule.run_as_service_account_id ?? settings.default_service_account_id ?? null,
                    parent_run_id: opts.parent_run_id ?? null,
                    parent_run_step_id: opts.parent_run_step_id ?? null,
                    trigger_depth: depth,
                    max_attempts: maxAttempts,
                    ...(skip ? { error_code: skip.code, error_message: skip.message, finished_at: now, started_at: now, duration_ms: 0 } : {}),
                },
            });
            if (!skip) setImmediate(() => void this.execute(run.id));
            return run;
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return null; // same idempotency key: already handled
            throw error;
        }
    }

    /** 20 §5 — branch / team / project scope: the event must carry the matching id. */
    private inRuleScope(rule: AutomationRule, event: EventSnapshot) {
        const p = event.payload ?? {};
        switch (rule.scope_type) {
            case 'BRANCH': return !!rule.branch_id && p.branch_id === rule.branch_id;
            case 'TEAM': return !!rule.team_id && (p.team_id === rule.team_id || (Array.isArray(p.team_ids) && p.team_ids.includes(rule.team_id)));
            case 'PROJECT': return !!rule.project_id && (p.project_id === rule.project_id || (event.entity_type === 'PROJECT' && event.entity_id === rule.project_id));
            case 'PROJECT_TYPE': return !!rule.project_type_id && p.project_type_id === rule.project_type_id;
            default: return true;
        }
    }

    private async runScheduledRule(job: JobHandlerContext) {
        const ruleId = (job.payload.rule_id as string) ?? job.job.rule_id;
        const rule = ruleId ? await this.prisma.automationRule.findUnique({ where: { id: ruleId } }) : null;
        if (!rule || rule.status !== 'PUBLISHED' || !rule.enabled) return { skipped: true, reason: 'workflow is not published and enabled' };
        const run = await this.startRun(rule, {
            mode: AutomationRunMode.LIVE,
            event: { id: null, event_key: 'schedule.cron', entity_type: null, entity_id: null, payload: { scheduled_for: job.scheduled_for.toISOString(), job_id: job.job.id }, changes: null, actor_membership_id: null, occurred_at: new Date().toISOString() },
            idempotency_key: `schedule:${job.job.id}:${job.scheduled_for.toISOString()}:${job.run_id}`,
            scheduled_job_run_id: job.run_id,
        });
        return { run_id: run?.id ?? null };
    }

    private async publishScheduleEvent(job: JobHandlerContext) {
        if (!job.job.organization_id) throw new Error('Organization job required');
        const key = String(job.payload.event_key ?? `schedule.${job.job.key}`);
        if (!/^(schedule|custom)\.[a-z0-9_.-]+$/.test(key)) throw Object.assign(new Error('event_key must start with schedule. or custom.'), { code: 'invalid_event_key' });
        const ctx = await this.systemContext(job.job.organization_id);
        this.events.publish(ctx, { event_key: key, module: ModuleKey.AUTOMATION, entity_kind: 'scheduled_job', entity_id: job.job.id, payload: { ...((job.payload.payload as Record<string, unknown>) ?? {}), scheduled_for: job.scheduled_for.toISOString() } });
        return { published: key };
    }

    async systemContext(organizationId: string): Promise<OrgContext> {
        const ctx = await this.authorization.contextFor({ organization_id: organizationId, channel: 'automation' });
        ctx.actor_type = 'SYSTEM';
        return ctx;
    }

    // ---------------------------------------------------------------------------------------------
    // Executing runs — graph walker (20 §2, §4, §6)
    // ---------------------------------------------------------------------------------------------

    /**
     * Execute (or resume) a run. Claims it atomically so two workers never execute the same run. The graph is walked
     * from the trigger in topological order; a block runs when at least one connection into it fired. Every block run
     * is a step row keyed by node id and loop iteration; on resume (after a wait, approval, event or retry) the walk
     * replays from the start and blocks that already succeeded return their stored output, so pauses inside loops and
     * branches resume exactly where they stopped.
     */
    async execute(runId: string) {
        const claimed = await this.prisma.automationRun.updateMany({ where: { id: runId, status: { in: RESUMABLE } }, data: { status: AutomationRunStatus.RUNNING, next_retry_at: null, wait_until: null } });
        if (!claimed.count) return;
        const run = await this.prisma.automationRun.findUnique({ where: { id: runId }, include: { rule: true, steps: { include: { approval: true, waiter: true } } } });
        if (!run) return;
        if (!run.started_at) await this.prisma.automationRun.update({ where: { id: run.id }, data: { started_at: new Date() } });
        const startedAt = run.started_at ?? new Date();
        // The to-one `rule` include is not trash-filtered: a workflow in the trash never runs (resumed delays, retries).
        if (run.rule.deleted_at) return this.finish(run.id, AutomationRunStatus.CANCELLED, { code: 'rule_trashed', message: 'The workflow is in the trash' }, startedAt);

        const topSteps: Record<string, { output: unknown }> = { ...(((run.output as Record<string, { output: unknown }>) ?? {})) };
        let ctx: OrgContext | null = null;
        let settings: Settings | null = null;
        try {
            await automationRunStorage.run({ run_id: run.id, rule_id: run.rule_id, trigger_depth: run.trigger_depth }, async () => {
                settings = await this.settings.forOrganization(run.organization_id);
                const input = (run.input as unknown as { event: EventSnapshot; definition?: RuleDefinition }) ?? { event: null };
                const definition = input.definition ?? (await this.definitionFor(run.rule, run.rule_version_id));
                ctx = await this.principalContext(run.rule, settings);
                if (!ctx) return void (await this.finish(run.id, AutomationRunStatus.FAILED, { code: 'no_principal', message: 'The workflow has no active owner or service account to run as' }, startedAt));

                if (run.rule.serialize_per_record && run.entity_id && run.mode === AutomationRunMode.LIVE) {
                    if (!(await this.acquireLock(run))) {
                        await this.prisma.automationRun.update({ where: { id: run.id }, data: { status: AutomationRunStatus.RETRY_SCHEDULED, next_retry_at: new Date(Date.now() + 15_000) } });
                        return;
                    }
                }

                const scope: RunScope = {
                    event: input.event,
                    rule: { id: run.rule.id, name: run.rule.name, version: run.rule_version },
                    run: { id: run.id, mode: run.mode },
                    steps: topSteps,
                    now: new Date().toISOString(),
                };

                if (run.conditions_passed === null) {
                    if (run.mode === AutomationRunMode.LIVE && run.attempt === 1) this.publishRunEvent(ctx, run.id, run.rule, 'automation.rule_run_started', {});
                    const cond = evaluateConditions(resolveConditionValues(definition.conditions as ConditionGroup, scope), scope as unknown as Record<string, unknown>);
                    await this.prisma.automationRun.update({ where: { id: run.id }, data: { conditions_result: cond.results as unknown as Prisma.InputJsonValue, conditions_passed: cond.passed } });
                    if (!cond.passed) return void (await this.finish(run.id, AutomationRunStatus.SKIPPED, { code: 'conditions_not_met', message: 'Conditions did not match' }, startedAt, scope.steps));
                }

                const graph = definition.graph ?? { nodes: [], edges: [] };
                const idx = indexGraph(graph);
                const state: WalkState = {
                    run, ctx, settings, idx,
                    existing: new Map(run.steps.map((s) => [`${s.step_key}|${s.iteration}`, s])),
                    nextIndex: run.steps.reduce((m, s) => Math.max(m, s.step_index + 1), 0),
                    executions: 0,
                };
                await this.walk(state, null, idx.outgoing.get(TRIGGER_NODE_ID) ?? [], '', scope);
                await this.finish(run.id, AutomationRunStatus.SUCCEEDED, null, startedAt, scope.steps, ctx, settings);
            });
        } catch (signal) {
            if (signal instanceof Suspend) {
                await this.releaseLock(run.id);
                await this.prisma.automationRun.update({
                    where: { id: run.id },
                    data: { status: signal.status, wait_until: signal.until, output: topSteps as unknown as Prisma.InputJsonValue },
                });
                return;
            }
            if (signal instanceof StopRun) {
                const failed = signal.status === 'failed';
                return this.finish(run.id, failed ? AutomationRunStatus.FAILED : AutomationRunStatus.SUCCEEDED, failed ? { code: 'stopped', message: signal.message ?? 'Stopped by a Stop block', step_key: signal.nodeId } : null, startedAt, topSteps, ctx ?? undefined, settings ?? undefined);
            }
            if (signal instanceof NodeFailure) {
                const err = signal.error;
                if (err.retryable && run.attempt < run.max_attempts) {
                    await this.releaseLock(run.id);
                    const base = run.rule.retry_backoff_seconds ?? (settings as Settings | null)?.default_retry_backoff_seconds ?? 60;
                    await this.prisma.automationRun.update({
                        where: { id: run.id },
                        data: { status: AutomationRunStatus.RETRY_SCHEDULED, attempt: { increment: 1 }, next_retry_at: new Date(Date.now() + backoffSeconds(base, run.attempt) * 1000), error_code: err.code, error_message: err.message, output: topSteps as unknown as Prisma.InputJsonValue },
                    });
                    return;
                }
                const status = err.retryable && run.max_attempts > 1 ? AutomationRunStatus.DEAD_LETTERED : AutomationRunStatus.FAILED;
                return this.finish(run.id, status, { code: err.code, message: err.message, step_key: signal.nodeId }, startedAt, topSteps, ctx ?? undefined, settings ?? undefined);
            }
            this.logger.error(`run ${run.id} crashed: ${(signal as Error).message}`);
            await this.finish(run.id, AutomationRunStatus.FAILED, { code: 'engine_error', message: (signal as Error).message }, startedAt);
        }
    }

    /** Walk one scope (top level or one loop iteration) in topological order. */
    private async walk(state: WalkState, loopId: string | null, entry: GraphEdge[], iteration: string, scope: RunScope) {
        const ids = scopeNodeIds(state.idx, loopId);
        const order = topoOrder(state.idx, ids);
        if (!order) throw new NodeFailure(loopId ?? TRIGGER_NODE_ID, new ActionError('graph_cycle', 'The workflow has a cycle'));
        const fired = new Set(entry.map((e) => e.id));
        for (const id of order) {
            const node = state.idx.nodes.get(id) as GraphNode;
            const incoming = (state.idx.incoming.get(id) ?? []).filter((e) => fired.has(e.id));
            if (!incoming.length) continue;
            const result = node.type === LOOP_TYPE ? await this.runLoop(state, node, iteration, scope) : await this.runNode(state, node, incoming, iteration, scope);
            scope.steps[id] = { output: result.output };
            for (const e of state.idx.outgoing.get(id) ?? []) if (portOf(e) === result.port) fired.add(e.id);
        }
    }

    private async runLoop(state: WalkState, node: GraphNode, iteration: string, scope: RunScope): Promise<{ port: string; output: unknown }> {
        const cached = state.existing.get(`${node.id}|${iteration}`);
        if (cached?.status === AutomationStepStatus.SUCCEEDED) return { port: 'done', output: cached.output };
        const inputs = resolveTemplates(node.inputs ?? {}, scope) as Record<string, unknown>;
        let items: unknown[];
        try {
            items = toList(inputs.items, 'List');
        } catch (e) {
            const row = await this.stepRow(state, node, iteration, AutomationActionKind.LOOP, inputs, false);
            return this.nodeError(state, node, row.id, toActionError(e));
        }
        const max = Math.min(Math.max(Number(inputs.max_items) || 100, 1), MAX_LOOP_ITEMS);
        const list = items.slice(0, max);
        const row = await this.stepRow(state, node, iteration, AutomationActionKind.LOOP, { ...inputs, items: `${items.length} items` }, false);
        const bodyIds = scopeNodeIds(state.idx, node.id);
        const each = (state.idx.outgoing.get(node.id) ?? []).filter((e) => portOf(e) === 'each');
        const results: Record<string, unknown>[] = [];
        for (let i = 0; i < list.length; i++) {
            const child: RunScope = { ...scope, steps: { ...scope.steps }, item: list[i], index: i, loop: { id: node.id, count: list.length } };
            await this.walk(state, node.id, each, `${iteration ? `${iteration}/` : ''}${node.id}:${i}`, child);
            results.push(Object.fromEntries(bodyIds.filter((id) => child.steps[id]).map((id) => [id, child.steps[id].output])));
        }
        const output = summarize({ count: list.length, total: items.length, results });
        await this.completeStep(row.id, AutomationStepStatus.SUCCEEDED, { output: output as Prisma.InputJsonValue, branch_taken: 'done' });
        return { port: 'done', output };
    }

    private async runNode(state: WalkState, node: GraphNode, incoming: GraphEdge[], iteration: string, scope: RunScope): Promise<{ port: string; output: unknown }> {
        const key = `${node.id}|${iteration}`;
        const cached = state.existing.get(key);
        if (cached?.status === AutomationStepStatus.SUCCEEDED) return { port: cached.branch_taken ?? 'out', output: cached.output };
        if (cached?.status === AutomationStepStatus.FAILED && cached.branch_taken && node.on_error && node.on_error !== 'stop') return { port: cached.branch_taken, output: cached.output };
        if (++state.executions > MAX_EXECUTIONS) throw new NodeFailure(node.id, new ActionError('execution_limit', `The run stopped after ${MAX_EXECUTIONS} block executions`));

        const block = this.blocks.resolve(node.type);
        const ports = block ? portsOf(block.def, node.inputs ?? {}) : ['out'];
        if (node.disabled) {
            const output = null;
            const row = await this.stepRow(state, node, iteration, block?.def.kind ?? AutomationActionKind.CUSTOM, {}, false);
            await this.completeStep(row.id, AutomationStepStatus.SKIPPED, { skipped_reason: 'Block is disabled', branch_taken: ports[0] ?? 'out' });
            state.existing.set(key, { ...(state.existing.get(key) as ExistingStepRow), status: AutomationStepStatus.SUCCEEDED, output, branch_taken: ports[0] ?? 'out' });
            return { port: ports[0] ?? 'out', output };
        }

        const inputs = this.resolveInputs(node, scope);
        if (node.type === 'logic.merge') inputs.__merge = { inputs: Object.fromEntries(incoming.map((e) => [e.source, scope.steps[e.source]?.output ?? null])) };
        const destructive = !!block?.destructive;
        const row = await this.stepRow(state, node, iteration, block?.def.kind ?? AutomationActionKind.CUSTOM, inputs, destructive);
        const existing = state.existing.get(key) ?? null;
        const { run, ctx, settings } = state;

        try {
            if (!block) throw new ActionError('unknown_action', `Unknown block "${node.type}"`);
            const dryRun = run.mode === AutomationRunMode.DRY_RUN;
            if (destructive && !dryRun) {
                if (!settings.destructive_actions_enabled || !run.rule.allow_destructive_actions) {
                    throw new ActionError('destructive_not_allowed', 'This block is destructive or customer-facing; destructive actions are not enabled for the organization or this workflow');
                }
                if (run.rule.require_approval_for_destructive && settings.destructive_requires_approval && run.mode === AutomationRunMode.LIVE) {
                    const gate = await this.approvalGate(run, row.id, existing?.approval ?? null, { approverIds: run.rule.owner_membership_id ? [run.rule.owner_membership_id] : [], message: `${block.def.name}: ${JSON.stringify(inputs).slice(0, 300)}`, expiresHours: 48 }, ctx, true);
                    if (gate) {
                        await this.completeStep(row.id, AutomationStepStatus.AWAITING_APPROVAL, {});
                        throw new Suspend(AutomationRunStatus.AWAITING_APPROVAL, null);
                    }
                }
            }
            if (block.def.required_permission && !ctx.can(block.def.required_permission)) {
                throw new ActionError('permission_denied', `The run-as principal does not hold ${block.def.required_permission}`);
            }
            const outcome = await this.executor.execute(
                { node, block, inputs, scope, ctx, mode: run.mode, run: { id: run.id, organization_id: run.organization_id, mode: run.mode, rule: run.rule, trigger_depth: run.trigger_depth }, stepId: row.id, existing },
                this.hooks(run, row.id, ctx),
            );
            if (outcome.kind === 'waiting') {
                await this.completeStep(row.id, AutomationStepStatus.WAITING, { wait_until: outcome.until });
                throw new Suspend(AutomationRunStatus.WAITING, outcome.until);
            }
            if (outcome.kind === 'awaiting_approval') {
                await this.completeStep(row.id, AutomationStepStatus.AWAITING_APPROVAL, {});
                throw new Suspend(AutomationRunStatus.AWAITING_APPROVAL, null);
            }
            if (outcome.kind === 'stop') {
                await this.completeStep(row.id, AutomationStepStatus.SUCCEEDED, { output: { stopped: outcome.status, message: outcome.message } as Prisma.InputJsonValue, branch_taken: 'stop' });
                throw new StopRun(outcome.status, outcome.message, node.id);
            }
            await this.completeStep(row.id, AutomationStepStatus.SUCCEEDED, { output: (outcome.output ?? null) as Prisma.InputJsonValue, branch_taken: outcome.port });
            state.existing.set(key, { ...(state.existing.get(key) as ExistingStepRow), status: AutomationStepStatus.SUCCEEDED, output: (outcome.output ?? null) as Prisma.JsonValue, branch_taken: outcome.port });
            if (destructive && !dryRun) {
                await this.prisma.automationRun.update({ where: { id: run.id }, data: { performed_destructive_action: true } });
                await this.audit.record(ctx, 'automation.run.destructive_action', { resource_type: 'automation_run', resource_id: run.id, metadata: { rule_id: run.rule.id, node_id: node.id, block: node.type, tool: block.tool?.name ?? null } });
            }
            return { port: outcome.port, output: outcome.output };
        } catch (e) {
            if (e instanceof Suspend || e instanceof StopRun || e instanceof NodeFailure) throw e;
            return this.nodeError(state, node, row.id, toActionError(e), block?.def.retryable);
        }
    }

    /** on_error: stop → the run fails (retries apply) · continue → main output with { error } · route → "error" output. */
    private async nodeError(state: WalkState, node: GraphNode, stepId: string, err: ActionError, retryable?: boolean): Promise<{ port: string; output: unknown }> {
        const mode = node.on_error ?? 'stop';
        const block = this.blocks.resolve(node.type);
        const port = mode === 'route' ? 'error' : mode === 'continue' ? (block ? portsOf(block.def, node.inputs ?? {})[0] ?? 'out' : 'out') : null;
        const output = { error: err.message, code: err.code };
        await this.completeStep(stepId, AutomationStepStatus.FAILED, { error_code: err.code, error_message: err.message.slice(0, 1000), ...(port ? { branch_taken: port, output } : {}) });
        if (!port) throw new NodeFailure(node.id, new ActionError(err.code, err.message, err.retryable && retryable !== false));
        return { port, output };
    }

    /** Resolve templates in a node's inputs; condition trees keep their paths (filters resolve per item). */
    resolveInputs(node: GraphNode, scope: RunScope): Record<string, unknown> {
        const raw = node.inputs ?? {};
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(raw)) {
            if (k === 'conditions') out[k] = node.type === 'logic.filter' ? v : resolveConditionValues(v as ConditionGroup, scope);
            else out[k] = resolveTemplates(v, scope);
        }
        return out;
    }

    /** Create (first visit) or reuse the step row of a node in an iteration. */
    private async stepRow(state: WalkState, node: GraphNode, iteration: string, kind: AutomationActionKind, inputs: Record<string, unknown>, destructive: boolean) {
        const key = `${node.id}|${iteration}`;
        const existing = state.existing.get(key);
        const now = new Date();
        if (existing) {
            await this.prisma.automationRunStep.update({ where: { id: existing.id }, data: { status: AutomationStepStatus.RUNNING, input: inputs as Prisma.InputJsonValue, attempt: state.run.attempt, error_code: null, error_message: null, ...(existing.started_at ? {} : { started_at: now }) } });
            return existing;
        }
        const row = await this.prisma.automationRunStep.create({
            data: {
                run_id: state.run.id, step_index: state.nextIndex++, step_key: node.id, iteration, action_key: node.type, kind,
                status: AutomationStepStatus.RUNNING, input: inputs as Prisma.InputJsonValue, idempotency_key: `${state.run.id}:${node.id}:${iteration}`,
                attempt: state.run.attempt, max_attempts: state.run.max_attempts, started_at: now, is_destructive: destructive,
            },
            include: { approval: true, waiter: true },
        });
        state.existing.set(key, row);
        return row;
    }

    private async completeStep(id: string, status: AutomationStepStatus, data: Prisma.AutomationRunStepUncheckedUpdateInput) {
        const finished = new Date();
        const row = await this.prisma.automationRunStep.findUnique({ where: { id }, select: { started_at: true } });
        const terminal = status !== AutomationStepStatus.WAITING && status !== AutomationStepStatus.AWAITING_APPROVAL && status !== AutomationStepStatus.RUNNING;
        await this.prisma.automationRunStep.update({
            where: { id },
            data: { status, ...(terminal ? { finished_at: finished, duration_ms: row?.started_at ? finished.getTime() - row.started_at.getTime() : null } : {}), ...data },
        });
    }

    /** Engine services a block may call for the current run and step. */
    private hooks(run: LoadedRun, stepId: string, ctx: OrgContext): EngineHooks {
        return {
            approval: (opts) => this.approvalGate(run, stepId, null, opts, ctx, false),
            waiter: async (opts) => {
                await this.prisma.automationRunWaiter.create({
                    data: {
                        organization_id: run.organization_id, run_id: run.id, step_id: stepId, event_keys: opts.event_keys, entity_id: opts.entity_id,
                        conditions: (opts.conditions ?? undefined) as Prisma.InputJsonValue | undefined, expires_at: opts.expires_at,
                    },
                });
            },
            startChild: async (opts) => {
                const rule = await this.prisma.automationRule.findFirst({ where: { id: opts.rule_id, organization_id: run.organization_id, status: 'PUBLISHED', deleted_at: null } });
                if (!rule) return null;
                return this.startRun(rule, {
                    mode: AutomationRunMode.LIVE,
                    event: { id: null, event_key: rule.trigger_key === 'manual' ? 'manual' : 'automation.workflow_called', entity_type: null, entity_id: opts.entity_id, payload: { ...opts.payload, called_by: { rule_id: run.rule.id, run_id: run.id } }, changes: null, actor_membership_id: null, occurred_at: new Date().toISOString() },
                    depth: run.trigger_depth + 1,
                    parent_run_id: run.id,
                    parent_run_step_id: stepId,
                    idempotency_key: `parent:${run.id}:${stepId}`,
                });
            },
            policies: {
                find: (orgId, id) => this.policies.findForEngine(orgId, id),
                approvers: (orgId, policy, ownerId) => this.policies.resolveApprovers(orgId, policy as Parameters<ApprovalPoliciesService['resolveApprovers']>[1], ownerId),
            },
        };
    }

    private async definitionFor(rule: AutomationRule, versionId: string | null): Promise<RuleDefinition> {
        if (versionId) {
            const v = await this.prisma.automationRuleVersion.findUnique({ where: { id: versionId } });
            if (v) return { trigger_kind: v.trigger_kind, trigger_key: v.trigger_key, trigger_config: v.trigger_config as RuleDefinition['trigger_config'], conditions: v.conditions as ConditionGroup, graph: v.graph as unknown as WorkflowGraph };
        }
        return { trigger_kind: rule.trigger_kind, trigger_key: rule.trigger_key, trigger_config: rule.trigger_config as RuleDefinition['trigger_config'], conditions: rule.conditions as ConditionGroup, graph: rule.graph as unknown as WorkflowGraph };
    }

    /** 20 §4, §14 — run-as service account (rule → organization default) or the rule owner. Null when none is active. */
    async principalContext(rule: AutomationRule, settings: Settings): Promise<OrgContext | null> {
        const saId = rule.run_as_service_account_id ?? settings.default_service_account_id;
        if (saId) {
            const sa = await this.prisma.serviceAccount.findFirst({ where: { id: saId, organization_id: rule.organization_id } });
            if (sa && sa.status === 'ACTIVE' && (!sa.expires_at || sa.expires_at > new Date())) {
                return this.authorization.contextFor({ organization_id: rule.organization_id, service_account_id: sa.id, channel: 'automation' });
            }
            if (rule.run_as_service_account_id) return null;
        }
        if (!rule.owner_membership_id) return null;
        const m = await this.prisma.membership.findFirst({ where: { id: rule.owner_membership_id, organization_id: rule.organization_id, status: 'ACTIVE' } });
        if (!m) return null;
        return this.authorization.contextFor({ organization_id: rule.organization_id, membership_id: m.id, channel: 'automation' });
    }

    /**
     * Returns null when approved (continue), otherwise the outcome. Creates the request on first visit. `gate` = the
     * implicit destructive-step approval: a rejection fails the step (an Approval block routes it instead).
     */
    private async approvalGate(
        run: { id: string; organization_id: string; rule: AutomationRule },
        stepId: string,
        approval: { id: string; decision: AutomationApprovalDecision } | null,
        opts: { approverIds: string[]; message: string; expiresHours: number | null; policyId?: string; escalateAfterHours?: number | null; escalateTo?: string | null },
        ctx: OrgContext,
        gate: boolean,
    ): Promise<BlockOutcome | null> {
        if (approval) {
            if (approval.decision === AutomationApprovalDecision.APPROVED) return null;
            if (approval.decision === AutomationApprovalDecision.PENDING) return { kind: 'awaiting_approval' };
            if (gate) throw new ActionError(`approval_${approval.decision.toLowerCase()}`, `Approval ${approval.decision.toLowerCase()}`);
            return null;
        }
        if (!opts.approverIds.length) throw new ActionError('approval_unavailable', opts.policyId ? 'The approval policy has no active approver right now' : 'No approver: set an approver, a policy or a workflow owner');
        const active = await this.prisma.membership.findMany({ where: { id: { in: opts.approverIds }, organization_id: run.organization_id, status: 'ACTIVE' }, select: { id: true } });
        const activeSet = new Set(active.map((m) => m.id));
        const approvers = opts.approverIds.filter((id) => activeSet.has(id));
        if (!approvers.length) throw new ActionError('approval_unavailable', 'The approver is not an active member');
        const created = await this.prisma.automationApproval.create({
            data: {
                organization_id: run.organization_id,
                run_id: run.id,
                step_id: stepId,
                requested_from_membership_id: approvers[0],
                requested_from: { membership_ids: approvers, escalate_after_hours: opts.escalateAfterHours ?? null, escalate_to_membership_id: opts.escalateTo ?? null } as Prisma.InputJsonValue,
                policy_id: opts.policyId ?? null,
                context: { message: opts.message, rule_id: run.rule.id, rule_name: run.rule.name } as Prisma.InputJsonValue,
                expires_at: opts.expiresHours ? new Date(Date.now() + opts.expiresHours * 3600_000) : null,
            },
        });
        await this.audit.record(ctx, 'automation.approval.requested', { resource_type: 'automation_approval', resource_id: created.id, metadata: { run_id: run.id, approver_membership_ids: approvers, policy_id: opts.policyId ?? null } });
        void this.notify(ctx, approvers, 'automation.approval.requested', `Approval needed: ${run.rule.name}`, opts.message, `/automation/approvals`);
        return { kind: 'awaiting_approval' };
    }

    // ---------------------------------------------------------------------------------------------
    // Waiters (20 §4 — wait for event, task and wait, run workflow)
    // ---------------------------------------------------------------------------------------------

    /** Resume runs waiting for this event. */
    private async resumeWaiters(eventId: string) {
        const event = await this.prisma.platformEvent.findUnique({ where: { id: eventId } });
        if (!event?.organization_id) return;
        const waiters = await this.prisma.automationRunWaiter.findMany({
            where: { organization_id: event.organization_id, resolved_at: null, event_keys: { has: event.event_key }, OR: [{ entity_id: null }, { entity_id: event.entity_id ?? '' }] },
            take: 100,
        });
        if (!waiters.length) return;
        const snapshot = eventSnapshot(event);
        for (const w of waiters) {
            if (w.conditions && !evaluateConditions(w.conditions as unknown as ConditionGroup, { event: snapshot }).passed) continue;
            const res = await this.prisma.automationRunWaiter.updateMany({
                where: { id: w.id, resolved_at: null },
                data: { resolved_at: new Date(), resolution: 'MATCHED', matched_event_id: event.id, matched_event: snapshot as unknown as Prisma.InputJsonValue },
            });
            if (res.count) setImmediate(() => void this.execute(w.run_id));
        }
    }

    /** Single-block test from the builder: runs one block with sample data as the caller (writes only with execute). */
    async testNode(ctx: OrgContext, rule: AutomationRule, graph: WorkflowGraph, nodeId: string, sample: { event: EventSnapshot; item?: unknown; execute: boolean }) {
        const node = graph.nodes.find((n) => n.id === nodeId);
        if (!node) throw new ActionError('not_found', 'Block not found');
        const steps: Record<string, { output: unknown }> = {};
        for (const n of graph.nodes) if (n.sample !== undefined && n.id !== nodeId) steps[n.id] = { output: n.sample };
        const idx = indexGraph(graph);
        const loop = idx.owner.get(nodeId);
        let item = sample.item;
        if (loop && item === undefined) {
            const loopNode = idx.nodes.get(loop) as GraphNode;
            const items = (() => { try { return toList(resolveTemplates(loopNode.inputs?.items, { event: sample.event, steps }), 'List'); } catch { return []; } })();
            item = items[0];
        }
        const scope: RunScope = { event: sample.event, rule: { id: rule.id, name: rule.name, version: rule.current_version }, run: { id: 'test', mode: 'TEST' }, steps, now: new Date().toISOString(), ...(loop ? { item, index: 0, loop: { id: loop, count: 1 } } : {}) };
        if (node.type === 'trigger') return { port: 'out', output: sample.event, inputs: {} };
        if (node.type === LOOP_TYPE) {
            const inputs = resolveTemplates(node.inputs ?? {}, scope) as Record<string, unknown>;
            const items = toList(inputs.items, 'List');
            return { port: 'each', output: { count: items.length, first_item: items[0] ?? null }, inputs };
        }
        const block = this.blocks.resolve(node.type);
        if (!block) throw new ActionError('unknown_action', `Unknown block "${node.type}"`);
        const inputs = this.resolveInputs(node, scope);
        if (node.type === 'logic.merge') inputs.__merge = { inputs: {} };
        const outcome = await this.executor.execute({ node, block, inputs, scope, ctx, mode: AutomationRunMode.TEST, run: null, stepId: null, existing: null, test: { execute: sample.execute } }, null);
        if (outcome.kind === 'done') return { port: outcome.port, output: outcome.output, inputs };
        if (outcome.kind === 'stop') return { port: 'stop', output: { stopped: outcome.status, message: outcome.message }, inputs };
        return { port: null, output: { pending: outcome.kind }, inputs };
    }

    private async finish(
        runId: string,
        status: AutomationRunStatus,
        error: { code: string; message: string; step_key?: string } | null,
        startedAt: Date,
        outputs?: Record<string, unknown>,
        ctx?: OrgContext,
        settings?: Settings,
    ) {
        const now = new Date();
        const run = await this.prisma.automationRun.update({
            where: { id: runId },
            data: {
                status,
                finished_at: now,
                duration_ms: now.getTime() - startedAt.getTime(),
                ...(outputs ? { output: outputs as Prisma.InputJsonValue } : {}),
                error_code: error?.code ?? null,
                error_message: error?.message ?? null,
                error: (error ?? undefined) as Prisma.InputJsonValue | undefined,
                ...(status === AutomationRunStatus.DEAD_LETTERED ? { dead_lettered_at: now, dead_letter_reason: error?.message ?? null } : {}),
            },
            include: { rule: true },
        });
        await this.releaseLock(runId);
        if (run.mode !== AutomationRunMode.LIVE) return;
        const failed = status === AutomationRunStatus.FAILED || status === AutomationRunStatus.DEAD_LETTERED;
        await this.prisma.automationRule.update({
            where: { id: run.rule_id },
            data: { last_run_at: now, last_run_status: status, run_count: { increment: 1 }, ...(failed ? { failure_count: { increment: 1 } } : {}) },
        });
        const publishCtx = ctx ?? (await this.systemContext(run.organization_id));
        if (status === AutomationRunStatus.SUCCEEDED) this.publishRunEvent(publishCtx, run.id, run.rule, 'automation.rule_run_completed', {});
        if (failed) {
            this.publishRunEvent(publishCtx, run.id, run.rule, 'automation.rule_run_failed', { error_code: error?.code, error_message: error?.message, status });
            const s = settings ?? (await this.settings.forOrganization(run.organization_id));
            if (s.dead_letter_alerts_enabled && status === AutomationRunStatus.DEAD_LETTERED) {
                const ids = new Set(s.dead_letter_alert_membership_ids);
                if (s.dead_letter_alert_notify_rule_owner && run.rule.owner_membership_id) ids.add(run.rule.owner_membership_id);
                void this.notify(publishCtx, [...ids], 'automation.rule_run_failed', `Workflow failed: ${run.rule.name}`, error?.message ?? 'The run was dead-lettered after its retries.', `/automation/runs/${run.id}`);
            }
        }
    }

    private publishRunEvent(ctx: OrgContext, runId: string, rule: AutomationRule, key: string, extra: Record<string, unknown>) {
        this.events.publish(ctx, {
            event_key: key,
            module: ModuleKey.AUTOMATION,
            entity_type: RecordEntityType.AUTOMATION_RUN,
            entity_id: runId,
            payload: { rule_id: rule.id, rule_name: rule.name, ...extra },
        });
    }

    private notifications(): NotificationsService | null {
        try {
            return this.moduleRef.get(NotificationsService, { strict: false });
        } catch {
            return null;
        }
    }

    private async notify(ctx: OrgContext, ids: string[], eventKey: string, title: string, body: string, link: string) {
        if (!ids.length) return;
        try {
            await this.notifications()?.notify(ctx, { recipient_membership_ids: ids, event_key: eventKey, module: ModuleKey.AUTOMATION, title, body, link, requires_action: eventKey.includes('approval') });
        } catch (error) {
            this.logger.warn(`notification ${eventKey} not sent: ${(error as Error).message}`);
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Serialization locks (20 §6)
    // ---------------------------------------------------------------------------------------------

    private async acquireLock(run: { id: string; organization_id: string; rule_id: string; entity_id: string | null; entity_type: RecordEntityType | null; entity_kind: string | null }) {
        const lockKey = `${run.rule_id}:${run.entity_id}`;
        const data = { organization_id: run.organization_id, rule_id: run.rule_id, run_id: run.id, entity_id: run.entity_id as string, entity_type: run.entity_type, entity_kind: run.entity_kind, lock_key: lockKey, expires_at: new Date(Date.now() + LOCK_SECONDS * 1000) };
        try {
            await this.prisma.automationRunLock.create({ data });
            return true;
        } catch {
            const existing = await this.prisma.automationRunLock.findUnique({ where: { organization_id_lock_key: { organization_id: run.organization_id, lock_key: lockKey } } });
            if (existing && (existing.run_id === run.id || existing.expires_at < new Date())) {
                await this.prisma.automationRunLock.update({ where: { id: existing.id }, data: { run_id: run.id, expires_at: data.expires_at, acquired_at: new Date() } });
                return true;
            }
            return false;
        }
    }

    private releaseLock(runId: string) {
        return this.prisma.automationRunLock.deleteMany({ where: { run_id: runId } }).catch(() => undefined);
    }

    // ---------------------------------------------------------------------------------------------
    // Worker hooks
    // ---------------------------------------------------------------------------------------------

    /** Resume runs whose wait or retry time has passed, expire approvals, and pick up events the bus missed. */
    async tick() {
        const now = new Date();
        const due = await this.prisma.automationRun.findMany({
            where: { OR: [{ status: AutomationRunStatus.WAITING, wait_until: { lte: now } }, { status: AutomationRunStatus.RETRY_SCHEDULED, next_retry_at: { lte: now } }] },
            select: { id: true },
            take: 25,
            orderBy: { updated_at: 'asc' },
        });
        for (const r of due) await this.execute(r.id);

        // Waiters past their timeout: resolve as TIMED_OUT and resume (the block takes its "timeout" output).
        const timedOut = await this.prisma.automationRunWaiter.findMany({ where: { resolved_at: null, expires_at: { lte: now } }, select: { id: true, run_id: true }, take: 25 });
        for (const w of timedOut) {
            const res = await this.prisma.automationRunWaiter.updateMany({ where: { id: w.id, resolved_at: null }, data: { resolved_at: now, resolution: 'TIMED_OUT' } });
            if (res.count) await this.execute(w.run_id);
        }

        const expired = await this.prisma.automationApproval.findMany({ where: { decision: AutomationApprovalDecision.PENDING, expires_at: { lte: now } }, select: { id: true, run_id: true }, take: 25 });
        for (const a of expired) {
            const res = await this.prisma.automationApproval.updateMany({ where: { id: a.id, decision: AutomationApprovalDecision.PENDING }, data: { decision: AutomationApprovalDecision.EXPIRED, decided_at: now } });
            if (res.count) await this.execute(a.run_id);
        }

        // Policy escalation: re-send pending requests to the escalation approver once (20 §4).
        const escalate = await this.prisma.automationApproval.findMany({
            where: { decision: AutomationApprovalDecision.PENDING, escalated_at: null, policy_id: { not: null }, policy: { escalate_after_hours: { not: null }, escalate_to_membership_id: { not: null } } },
            select: { id: true, organization_id: true, requested_at: true, requested_from: true, context: true, policy: { select: { escalate_after_hours: true, escalate_to_membership_id: true } } },
            take: 50,
        });
        for (const a of escalate) {
            const hours = a.policy?.escalate_after_hours ?? 0;
            const to = a.policy?.escalate_to_membership_id;
            if (!to || a.requested_at.getTime() + hours * 3600_000 > now.getTime()) continue;
            const from = (a.requested_from as { membership_ids?: string[] } | null) ?? {};
            const res = await this.prisma.automationApproval.updateMany({
                where: { id: a.id, escalated_at: null, decision: AutomationApprovalDecision.PENDING },
                data: { escalated_at: now, escalated_to_membership_id: to, requested_from: { ...from, membership_ids: [...new Set([...(from.membership_ids ?? []), to])] } as Prisma.InputJsonValue },
            });
            if (!res.count) continue;
            const ctx = await this.systemContext(a.organization_id);
            const context = (a.context as { message?: string; rule_name?: string } | null) ?? {};
            await this.audit.record(ctx, 'automation.approval.escalated', { resource_type: 'automation_approval', resource_id: a.id, metadata: { escalated_to_membership_id: to } });
            void this.notify(ctx, [to], 'automation.approval.requested', `Escalated approval: ${context.rule_name ?? 'workflow'}`, context.message ?? 'An approval request was escalated to you.', '/automation/approvals');
        }

        // At-least-once: events stored but never matched (crash between write and emit, or a failed attempt).
        const missed = await this.prisma.platformEvent.findMany({
            where: {
                rules_processed_at: null,
                dead_lettered_at: null,
                organization_id: { not: null },
                occurred_at: { gte: new Date(now.getTime() - 6 * 3600_000), lte: new Date(now.getTime() - 120_000) },
                OR: [{ next_processing_at: null }, { next_processing_at: { lte: now } }],
            },
            select: { id: true, processing_attempts: true },
            take: 50,
            orderBy: { occurred_at: 'asc' },
        });
        for (const e of missed) {
            try {
                await this.processEvent(e.id);
            } catch (error) {
                const attempts = e.processing_attempts + 1;
                await this.prisma.platformEvent.update({
                    where: { id: e.id },
                    data: { processing_attempts: attempts, processing_error: (error as Error).message.slice(0, 500), ...(attempts >= 5 ? { dead_lettered_at: now } : { next_processing_at: new Date(now.getTime() + backoffSeconds(60, attempts) * 1000) }) },
                });
            }
        }
        return { resumed: due.length, expired: expired.length, events: missed.length };
    }
}

function toEntityType(value: string | null | undefined): RecordEntityType | null {
    return value && (Object.values(RecordEntityType) as string[]).includes(value) ? (value as RecordEntityType) : null;
}
