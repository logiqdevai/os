import { AiCallTrack } from '@/integrations/ai/ai-usage-tracking';
import { HttpException, Injectable, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { AiOperation, AiUsageStatus, AutomationApprovalDecision, AutomationRule, AutomationRunMode, ModuleKey, Prisma, WebhookDeliveryStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { McpRegistry, isReadOnlyTool } from '@/core/mcp/mcp.registry';
import { McpToolPermissionsService } from '@/core/mcp/mcp-tool-permissions.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { OrgAiService, describeAiError } from '@/integrations/ai/services/org-ai.service';
import { runAnthropicTurn } from '@/modules/assistant/providers/anthropic.adapter';
import { runOpenAiTurn } from '@/modules/assistant/providers/openai.adapter';
import { AssistantHistoryItem, AssistantToolCallPart, ModelTurnResult } from '@/modules/assistant/assistant.types';
import { ResolvedBlock } from '../catalog/block-registry.service';
import { AutomationSettingsService } from '../settings/automation-settings.service';
import { WebhookDeliveryService } from '../webhooks/webhook-delivery.service';
import { evaluateConditions, getPath, resolveConditionValues } from './engine.utils';
import { ConditionGroup, GraphNode, RunScope } from './rule-definition.types';

/** Run data a block may need (null while testing a single block from the builder). */
export interface BlockRun {
    id: string;
    organization_id: string;
    mode: AutomationRunMode;
    rule: AutomationRule;
    trigger_depth: number;
}

/** The step row of this node in this iteration, when the node ran before (resume after a wait / approval). */
export interface ExistingStep {
    id: string;
    status: string;
    output: Prisma.JsonValue;
    branch_taken: string | null;
    wait_until: Date | null;
    approval: { id: string; decision: AutomationApprovalDecision; approver_membership_id: string | null; comment: string | null } | null;
    waiter: { id: string; resolution: string | null; resolved_at: Date | null; expires_at: Date | null; matched_event: Prisma.JsonValue; entity_id: string | null } | null;
}

export interface BlockContext {
    node: GraphNode;
    block: ResolvedBlock;
    /** Inputs after template resolution. Condition inputs keep their paths; only their values are resolved. */
    inputs: Record<string, unknown>;
    scope: RunScope;
    ctx: OrgContext;
    mode: AutomationRunMode;
    run: BlockRun | null;
    stepId: string | null;
    existing: ExistingStep | null;
    /** Single-block test from the builder: writes only when `execute` is set. */
    test?: { execute: boolean };
}

export type BlockOutcome =
    | { kind: 'done'; port: string; output: unknown }
    | { kind: 'waiting'; until: Date | null }
    | { kind: 'awaiting_approval' }
    | { kind: 'stop'; status: 'succeeded' | 'failed'; message: string | null };

export class ActionError extends Error {
    constructor(readonly code: string, message: string, readonly retryable = false) {
        super(message);
    }
}

/** Approval gate requested by the engine (it owns approval rows, audit and notifications). */
export type ApprovalGate = (opts: { approverIds: string[]; message: string; expiresHours: number | null; policyId?: string; escalateAfterHours?: number | null; escalateTo?: string | null }) => Promise<BlockOutcome | null>;
/** Waiter created by the engine for "wait for event" blocks. */
export type WaiterFactory = (opts: { event_keys: string[]; entity_id: string | null; conditions: ConditionGroup | null; expires_at: Date | null }) => Promise<void>;
/** Child run started by the engine for "Run workflow". */
export type ChildRunStarter = (opts: { rule_id: string; payload: Record<string, unknown>; entity_id: string | null }) => Promise<{ id: string } | null>;

export interface EngineHooks {
    approval: ApprovalGate;
    waiter: WaiterFactory;
    startChild: ChildRunStarter;
    policies: { find(orgId: string, id: string): Promise<{ id: string; expires_after_hours: number | null; escalate_after_hours: number | null; escalate_to_membership_id: string | null } | null>; approvers(orgId: string, policy: unknown, ownerId: string | null): Promise<string[]> };
}

const MAX_LOOP_ITEMS = 1000;
const MAX_AGENT_STEPS = 20;

/**
 * 20 §4 — executes one block of a workflow graph: logic (if, switch, filter, summarize, set, stop), flow (wait, wait for
 * event, approval, run workflow), people (task and wait), AI (step, agent), communication and every module action
 * through its MCP tool — under the run-as principal, with the tool's own zod validation and permission. Loops and
 * merges are handled by the graph walker in AutomationEngineService, which persists step rows.
 */
@Injectable()
export class BlockExecutorService {
    private readonly logger = new Logger(BlockExecutorService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly mcp: McpRegistry,
        private readonly toolPermissions: McpToolPermissionsService,
        private readonly deliveries: WebhookDeliveryService,
        private readonly moduleRef: ModuleRef,
        private readonly ai: OrgAiService,
        private readonly settings: AutomationSettingsService,
    ) { }

    async execute(b: BlockContext, hooks: EngineHooks | null): Promise<BlockOutcome> {
        const { block, inputs } = b;
        const def = block.def;

        // Module actions (curated and generated tool blocks).
        if (def.executor.type === 'mcp') {
            const toolName = def.executor.tool;
            const args = def.executor.map ? def.executor.map(inputs) : inputs;
            if (b.mode === AutomationRunMode.DRY_RUN || (b.test && !b.test.execute && !(block.tool && isReadOnlyTool(block.tool)))) {
                return { kind: 'done', port: 'out', output: { dry_run: true, would_run: toolName, arguments: args } };
            }
            if (def.key.startsWith('tool.')) await this.assertNotBlocked(b.ctx, toolName);
            return { kind: 'done', port: 'out', output: await this.callTool(b.ctx, toolName, args) };
        }

        switch (def.key) {
            case 'logic.if': {
                const cond = evaluateConditions(inputs.conditions as ConditionGroup, b.scope as unknown as Record<string, unknown>);
                return { kind: 'done', port: cond.passed ? 'true' : 'false', output: { passed: cond.passed, results: cond.results } };
            }
            case 'logic.switch': {
                const value = inputs.value;
                const cases = Array.isArray(inputs.cases) ? (inputs.cases as { key: string; label?: string; value: unknown }[]) : [];
                const hit = cases.find((c) => looseEq(value, c.value));
                return { kind: 'done', port: hit ? `case:${hit.key}` : 'default', output: { value, matched: hit ? hit.key : 'default' } };
            }
            case 'logic.merge':
                // The walker fills the output with the outputs of the paths that reached the merge.
                return { kind: 'done', port: 'out', output: inputs.__merge ?? {} };
            case 'logic.filter': {
                const items = asList(inputs.items, 'List');
                const kept = items.filter((item, index) => {
                    const itemScope = { ...(b.scope as unknown as Record<string, unknown>), item, index };
                    return evaluateConditions(resolveConditionValues(inputs.conditions as ConditionGroup, itemScope), itemScope).passed;
                });
                return { kind: 'done', port: 'out', output: { items: kept, count: kept.length, total: items.length } };
            }
            case 'logic.aggregate':
                return { kind: 'done', port: 'out', output: aggregate(asList(inputs.items, 'List'), String(inputs.operation ?? 'count'), inputs.field ? String(inputs.field) : '') };
            case 'data.set': {
                const rows = Array.isArray(inputs.fields) ? (inputs.fields as { key?: string; value?: unknown }[]) : [];
                const out: Record<string, unknown> = {};
                for (const r of rows) if (r?.key) out[String(r.key)] = r.value;
                return { kind: 'done', port: 'out', output: out };
            }
            case 'logic.stop':
                return { kind: 'stop', status: inputs.status === 'failed' ? 'failed' : 'succeeded', message: inputs.message ? String(inputs.message) : null };
            case 'flow.wait':
                return this.wait(b);
            case 'flow.wait_event':
                return this.waitForEvent(b, hooks, {
                    event_keys: [String(inputs.event_key ?? '')].filter(Boolean),
                    entity_id: inputs.entity_id ? String(inputs.entity_id) : null,
                    conditions: (inputs.conditions as ConditionGroup) ?? null,
                    timeout_hours: Number(inputs.timeout_hours) || null,
                });
            case 'human.task':
                return this.humanTask(b, hooks);
            case 'flow.approval':
                return this.approval(b, hooks);
            case 'flow.run_workflow':
                return this.runWorkflow(b, hooks);
            case 'ai.step':
                return this.aiStep(b);
            case 'ai.agent':
                return this.aiAgent(b);
            case 'notifications.notify':
                return this.notifyStep(b);
            case 'webhook.call':
                return this.webhookCall(b);
            default:
                throw new ActionError('unknown_action', `No executor for ${def.key}`);
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Flow
    // ---------------------------------------------------------------------------------------------

    private wait(b: BlockContext): BlockOutcome {
        if (b.existing?.wait_until) {
            if (b.existing.wait_until <= new Date()) return { kind: 'done', port: 'out', output: { resumed_at: new Date().toISOString() } };
            return { kind: 'waiting', until: b.existing.wait_until };
        }
        let until: Date;
        if (b.inputs.mode === 'until_date') {
            until = new Date(String(b.inputs.until ?? ''));
            if (Number.isNaN(until.getTime())) throw new ActionError('invalid_input', 'Wait until: the date is empty or not a date');
        } else {
            const amount = Number(b.inputs.amount ?? b.inputs.minutes);
            if (!Number.isFinite(amount) || amount <= 0) throw new ActionError('invalid_input', 'Wait needs a positive amount');
            const unit = String(b.inputs.unit ?? 'minutes');
            const minutes = amount * (unit === 'days' ? 1440 : unit === 'hours' ? 60 : 1);
            until = new Date(Date.now() + Math.min(minutes, 60 * 24 * 365) * 60_000);
        }
        if (b.test || b.mode !== AutomationRunMode.LIVE) return { kind: 'done', port: 'out', output: { skipped_in_test: true, would_wait_until: until.toISOString() } };
        if (until <= new Date()) return { kind: 'done', port: 'out', output: { resumed_at: new Date().toISOString(), date_passed: true } };
        return { kind: 'waiting', until };
    }

    private async waitForEvent(b: BlockContext, hooks: EngineHooks | null, opts: { event_keys: string[]; entity_id: string | null; conditions: ConditionGroup | null; timeout_hours: number | null }, extra: Record<string, unknown> = {}): Promise<BlockOutcome> {
        const w = b.existing?.waiter;
        if (w) {
            if (w.resolution === 'MATCHED') return { kind: 'done', port: 'out', output: { ...extra, event: w.matched_event, timed_out: false } };
            if (w.resolution === 'TIMED_OUT' || (w.expires_at && w.expires_at <= new Date())) {
                if (!w.resolution) await this.prisma.automationRunWaiter.update({ where: { id: w.id }, data: { resolution: 'TIMED_OUT', resolved_at: new Date() } });
                return { kind: 'done', port: 'timeout', output: { ...extra, event: null, timed_out: true } };
            }
            return { kind: 'waiting', until: w.expires_at };
        }
        if (!opts.event_keys.length) throw new ActionError('invalid_input', 'Choose the event to wait for');
        if (b.test || b.mode !== AutomationRunMode.LIVE || !hooks) return { kind: 'done', port: 'out', output: { ...extra, skipped_in_test: true, would_wait_for: opts.event_keys, entity_id: opts.entity_id } };
        const expires = opts.timeout_hours ? new Date(Date.now() + Math.min(opts.timeout_hours, 24 * 365) * 3600_000) : null;
        await hooks.waiter({ event_keys: opts.event_keys, entity_id: opts.entity_id, conditions: opts.conditions, expires_at: expires });
        return { kind: 'waiting', until: expires };
    }

    private async humanTask(b: BlockContext, hooks: EngineHooks | null): Promise<BlockOutcome> {
        const w = b.existing?.waiter;
        if (w) {
            const outcome = await this.waitForEvent(b, hooks, { event_keys: [], entity_id: null, conditions: null, timeout_hours: null }, { task_id: w.entity_id });
            if (outcome.kind === 'done') {
                const ev = (outcome.output as { event?: { occurred_at?: string } }).event;
                return { ...outcome, output: { ...(outcome.output as object), completed_at: ev?.occurred_at ?? null } };
            }
            return outcome;
        }
        const rawAssignees = typeof b.inputs.assignee_ids === 'string' ? [b.inputs.assignee_ids] : b.inputs.assignee_ids;
        const assignees = Array.isArray(rawAssignees) ? (rawAssignees as string[]).filter(Boolean) : [];
        if (!b.inputs.title) throw new ActionError('invalid_input', 'A title is required');
        if (!assignees.length) throw new ActionError('invalid_input', 'Choose at least one assignee');
        const due = Number(b.inputs.due_in_days);
        const args = {
            title: String(b.inputs.title),
            description: b.inputs.description ? String(b.inputs.description) : undefined,
            assignee_ids: assignees,
            project_id: b.inputs.project_id || undefined,
            due_date: Number.isFinite(due) && due > 0 ? new Date(Date.now() + due * 86_400_000).toISOString().slice(0, 10) : undefined,
        };
        if (b.test && !b.test.execute) return { kind: 'done', port: 'out', output: { dry_run: true, would_create_task: args } };
        if (b.mode === AutomationRunMode.DRY_RUN) return { kind: 'done', port: 'out', output: { dry_run: true, would_create_task: args } };
        const task = (await this.callTool(b.ctx, 'tasks_tasks_create', args)) as { id?: string };
        if (!task?.id) throw new ActionError('action_error', 'The task was not created');
        if (b.test || b.mode !== AutomationRunMode.LIVE || !hooks) return { kind: 'done', port: 'out', output: { task_id: task.id, skipped_wait_in_test: true } };
        const hours = Number(b.inputs.timeout_hours) || null;
        const expires = hours ? new Date(Date.now() + Math.min(hours, 24 * 365) * 3600_000) : null;
        await hooks.waiter({ event_keys: ['tasks.task.completed'], entity_id: task.id, conditions: null, expires_at: expires });
        return { kind: 'waiting', until: expires };
    }

    private async approval(b: BlockContext, hooks: EngineHooks | null): Promise<BlockOutcome> {
        const a = b.existing?.approval;
        if (a && a.decision !== AutomationApprovalDecision.PENDING) {
            const approved = a.decision === AutomationApprovalDecision.APPROVED;
            return { kind: 'done', port: approved ? 'approved' : 'rejected', output: { decision: a.decision, approved_by: a.approver_membership_id, comment: a.comment } };
        }
        if (a) return { kind: 'awaiting_approval' };
        if (b.test || b.mode !== AutomationRunMode.LIVE || !hooks || !b.run) return { kind: 'done', port: 'approved', output: { skipped_in_test: true, decision: 'APPROVED' } };
        const message = String(b.inputs.message ?? 'Approval requested');
        if (b.inputs.policy_id) {
            const policy = await hooks.policies.find(b.run.organization_id, String(b.inputs.policy_id));
            if (!policy) throw new ActionError('approval_unavailable', 'The approval policy was not found or is archived');
            const gate = await hooks.approval({
                approverIds: await hooks.policies.approvers(b.run.organization_id, policy, b.run.rule.owner_membership_id),
                message,
                expiresHours: policy.expires_after_hours ?? (Number(b.inputs.expires_after_hours) || null),
                policyId: policy.id,
                escalateAfterHours: policy.escalate_after_hours,
                escalateTo: policy.escalate_to_membership_id,
            });
            return gate ?? { kind: 'awaiting_approval' };
        }
        const gate = await hooks.approval({ approverIds: b.inputs.approver_membership_id ? [String(b.inputs.approver_membership_id)] : [], message, expiresHours: Number(b.inputs.expires_after_hours) || null });
        return gate ?? { kind: 'awaiting_approval' };
    }

    private async runWorkflow(b: BlockContext, hooks: EngineHooks | null): Promise<BlockOutcome> {
        const w = b.existing?.waiter;
        if (w) {
            const childId = w.entity_id;
            if (w.resolution === 'MATCHED' || w.resolution === 'TIMED_OUT') {
                const child = childId ? await this.prisma.automationRun.findUnique({ where: { id: childId }, select: { id: true, status: true, output: true, error_message: true } }) : null;
                return { kind: 'done', port: 'out', output: { run_id: childId, status: child?.status ?? null, output: child?.output ?? null, error: child?.error_message ?? null } };
            }
            return { kind: 'waiting', until: w.expires_at };
        }
        const ruleId = String(b.inputs.rule_id ?? '');
        if (!ruleId) throw new ActionError('invalid_input', 'Choose the workflow to run');
        if (b.run && ruleId === b.run.rule.id) throw new ActionError('invalid_input', 'A workflow cannot run itself');
        const payload = b.inputs.payload && typeof b.inputs.payload === 'object' ? (b.inputs.payload as Record<string, unknown>) : {};
        if (b.test || b.mode !== AutomationRunMode.LIVE || !hooks) return { kind: 'done', port: 'out', output: { skipped_in_test: true, would_run: ruleId, payload } };
        const child = await hooks.startChild({ rule_id: ruleId, payload, entity_id: b.inputs.entity_id ? String(b.inputs.entity_id) : null });
        if (!child) throw new ActionError('run_not_started', 'The workflow was not started (not published, out of scope, or rate limited)');
        if (b.inputs.wait === false || b.inputs.wait === 'false') return { kind: 'done', port: 'out', output: { run_id: child.id, status: 'STARTED' } };
        await hooks.waiter({ event_keys: ['automation.rule_run_completed', 'automation.rule_run_failed'], entity_id: child.id, conditions: null, expires_at: new Date(Date.now() + 7 * 86_400_000) });
        return { kind: 'waiting', until: null };
    }

    // ---------------------------------------------------------------------------------------------
    // AI
    // ---------------------------------------------------------------------------------------------

    /**
     * 20 §4, §9 — AI step on the organization's own AI key (BYOK). Writes an AutomationAiStep row (model, tokens, cost,
     * confidence). Output is data for later blocks only: nothing is sent. CLASSIFY / EXTRACT below the confidence
     * threshold take the "low_confidence" port.
     */
    private async aiStep(b: BlockContext): Promise<BlockOutcome> {
        const inputs = b.inputs;
        const op = String(inputs.operation ?? 'SUMMARIZE').toUpperCase() as 'SUMMARIZE' | 'CLASSIFY' | 'EXTRACT' | 'DRAFT';
        if (!['SUMMARIZE', 'CLASSIFY', 'EXTRACT', 'DRAFT'].includes(op)) throw new ActionError('invalid_input', 'Operation must be summarize, classify, extract or draft');
        const text = (typeof inputs.text === 'string' ? inputs.text : JSON.stringify(inputs.text ?? '')).slice(0, 12_000);
        if (!text.trim()) throw new ActionError('invalid_input', 'The input text is empty');
        const instructions = inputs.instructions ? String(inputs.instructions).slice(0, 2000) : '';
        const labels = String(inputs.labels ?? '').split(',').map((l) => l.trim()).filter(Boolean).slice(0, 30);
        const fields = (Array.isArray(inputs.extract_fields) ? (inputs.extract_fields as { key?: string; description?: string }[]) : []).filter((f) => f?.key).slice(0, 30);
        if (op === 'CLASSIFY' && labels.length < 2) throw new ActionError('invalid_input', 'Classify needs at least two comma-separated labels');
        if (op === 'EXTRACT' && !fields.length) throw new ActionError('invalid_input', 'Extract needs at least one field');
        if (b.mode === AutomationRunMode.DRY_RUN) return { kind: 'done', port: 'out', output: { dry_run: true, operation: op } };
        const orgId = b.ctx.organization_id;
        const settings = await this.settings.forOrganization(orgId);
        const raw = inputs.confidence_threshold;
        const thresholdInput = raw === '' || raw === undefined || raw === null ? NaN : Number(raw);
        const threshold = Number.isFinite(thresholdInput) ? Math.max(0, Math.min(100, thresholdInput)) : Number(settings.ai_default_confidence_threshold);

        const fieldList = fields.map((f) => `- ${f.key}: ${f.description ?? ''}`).join('\n');
        const systems: Record<typeof op, string> = {
            SUMMARIZE: 'You summarize business records for colleagues. Be concise and factual: 2-5 short sentences or bullet points. Never invent facts.',
            CLASSIFY: `You classify text into exactly one of these labels: ${labels.join(' | ')}. Reply with JSON only: {"label": "<one label>", "confidence": <0-100>, "reason": "<short>"}.`,
            EXTRACT: `You extract fields from business text. Fields:\n${fieldList}\nReply with JSON only: {"fields": {<field>: <value or null when not present>}, "confidence": <0-100>}. Never invent values.`,
            DRAFT: 'You draft business text (emails, messages, notes) for a human to review before anything is sent. Match the language of the input. Return only the draft text.',
        };
        const prompt = `${instructions ? `Instructions: ${instructions}\n\n` : ''}Input:\n${text}`;
        const result = await this.ai.generateText(orgId, { system: systems[op], prompt, maxTokens: op === 'CLASSIFY' ? 200 : 800, track: { feature: 'automation.ai_step', ctx: b.ctx, record: b.run ? { type: 'automation_rule', id: b.run.rule.id } : null } });

        const base = { organization_id: orgId, kind: op, prompt_template: instructions || null, input: { text: text.slice(0, 4000), labels, fields } as Prisma.InputJsonValue };
        if (result.available === false) {
            await this.saveAiStep(b, base, { error: result.message });
            throw new ActionError(result.reason, result.message, result.reason === 'ai_provider_error');
        }
        let output: Record<string, unknown>;
        let confidence: number | null = null;
        let passed: boolean | null = null;
        if (op === 'CLASSIFY') {
            const parsed = parseJsonObject(result.text);
            const label = labels.find((l) => l.toLowerCase() === String(parsed?.label ?? '').trim().toLowerCase());
            if (!label) throw new ActionError('ai_invalid_output', `The AI answer did not match one of the labels: ${result.text.slice(0, 200)}`, true);
            confidence = clamp(Number(parsed?.confidence ?? 0));
            passed = confidence >= threshold;
            output = { label, confidence, reason: parsed?.reason ?? null, passed_threshold: passed, threshold };
        } else if (op === 'EXTRACT') {
            const parsed = parseJsonObject(result.text);
            if (!parsed || typeof parsed.fields !== 'object') throw new ActionError('ai_invalid_output', `The AI answer was not the expected JSON: ${result.text.slice(0, 200)}`, true);
            const values = parsed.fields as Record<string, unknown>;
            confidence = clamp(Number(parsed.confidence ?? 0));
            passed = confidence >= threshold;
            output = { fields: Object.fromEntries(fields.map((f) => [f.key as string, values[f.key as string] ?? null])), confidence, passed_threshold: passed, threshold };
        } else {
            output = { text: result.text, ...(op === 'DRAFT' ? { draft: true, sent: false } : {}) };
        }
        await this.saveAiStep(b, base, {
            provider: result.provider, model: result.model, input_tokens: result.input_tokens, output_tokens: result.output_tokens, latency_ms: result.latency_ms, cost_amount: result.cost,
            output: output as Prisma.InputJsonValue, confidence, confidence_threshold: op === 'CLASSIFY' || op === 'EXTRACT' ? threshold : null, passed_threshold: passed, error: null,
            output_schema: op === 'EXTRACT' ? ({ fields: fields.map((f) => f.key) } as Prisma.InputJsonValue) : undefined,
        });
        return { kind: 'done', port: passed === false ? 'low_confidence' : 'out', output: { ...output, model: result.model } };
    }

    /**
     * 20 §4, §9 — AI agent: the model gets a goal and only the allowed MCP tools, calls them as the run-as principal
     * (permissions, module access and the organization's "Never" tool policy apply) and returns its answer. Sensitive
     * tools need destructive actions allowed on the workflow. Tool calls are recorded in the output.
     */
    private async aiAgent(b: BlockContext): Promise<BlockOutcome> {
        const goal = String(b.inputs.goal ?? '').trim();
        if (!goal) throw new ActionError('invalid_input', 'The agent needs a goal');
        const names = (Array.isArray(b.inputs.tools) ? (b.inputs.tools as string[]) : String(b.inputs.tools ?? '').split(',')).map((s) => String(s).trim()).filter(Boolean);
        const tools = names.map((n) => this.mcp.get(n)).filter((t): t is NonNullable<typeof t> => !!t);
        if (!tools.length) throw new ActionError('invalid_input', 'Choose at least one tool the agent may use');
        if (b.mode === AutomationRunMode.DRY_RUN) return { kind: 'done', port: 'out', output: { dry_run: true, tools: names } };
        const readOnlyTest = !!b.test && !b.test.execute;
        const conn = await this.ai.connection(b.ctx.organization_id);
        if (!conn) throw new ActionError('ai_not_configured', 'Connect an AI provider (OpenAI or Anthropic) in Admin → Integrations first');
        const maxSteps = Math.min(Math.max(Number(b.inputs.max_steps) || 8, 1), MAX_AGENT_STEPS);
        const context = typeof b.inputs.context === 'string' ? b.inputs.context : JSON.stringify(b.inputs.context ?? '');
        const system = 'You are an automation agent inside a business operating system. Reach the goal using only the tools given. Look records up with list/get tools before changing them, never guess ids, and do not ask questions: nobody will answer. When done, reply with a short plain-text report of what you did and found.';
        const history: AssistantHistoryItem[] = [{ role: 'user', text: `Goal: ${goal}\n\nContext:\n${context.slice(0, 8000)}` }];
        const toolDefs = tools.map((t) => ({ name: t.name, description: t.description.slice(0, 1000), input_schema: this.mcp.jsonSchema(t) as Record<string, unknown> }));
        const calls: { tool: string; input: unknown; ok: boolean; result: unknown }[] = [];
        let answer = '';
        let inputTokens = 0;
        let outputTokens = 0;
        const started = Date.now();
        const track: AiCallTrack = { feature: 'automation.ai_agent', ctx: b.ctx, record: b.run ? { type: 'automation_rule', id: b.run.rule.id } : null };
        const usageConn = { id: conn.id, provider: conn.provider, organization_id: b.ctx.organization_id };
        for (let step = 0; step <= maxSteps; step++) {
            if (await this.ai.spendLimitReached(conn)) {
                await this.ai.recordBlocked(usageConn, conn.model, track, AiOperation.AGENT_TURN);
                throw new ActionError('ai_spend_limit_reached', 'The AI spend limit of the organization is reached');
            }
            let turn: ModelTurnResult;
            const turnStarted = Date.now();
            try {
                const run = conn.provider === 'anthropic' ? runAnthropicTurn : runOpenAiTurn;
                turn = await run(
                    { apiKey: conn.apiKey, model: conn.model, system, history, tools: step < maxSteps ? toolDefs : [], openai: { baseUrl: conn.baseUrl, organization: conn.openaiOrganization, project: conn.openaiProject } },
                    { onText: () => undefined, onReset: () => undefined },
                );
            } catch (error) {
                await this.ai.recordUsage(usageConn, conn.model, null, { track, operation: AiOperation.AGENT_TURN, status: AiUsageStatus.FAILED, latency_ms: Date.now() - turnStarted, error_message: describeAiError(error) });
                throw new ActionError('ai_provider_error', describeAiError(error), true);
            }
            await this.ai.recordUsage(usageConn, conn.model, turn.usage, { track, operation: AiOperation.AGENT_TURN, latency_ms: Date.now() - turnStarted });
            inputTokens += turn.usage.input_tokens;
            outputTokens += turn.usage.output_tokens;
            const parts = turn.parts;
            answer = parts.filter((p) => p.type === 'text').map((p) => (p as { text: string }).text).join('\n').trim() || answer;
            const pending = parts.filter((p): p is AssistantToolCallPart => p.type === 'tool_call' && p.status === 'pending');
            for (const call of pending) {
                const tool = tools.find((t) => t.name === call.name);
                let ok = false;
                let result: unknown;
                try {
                    if (!tool) throw new ActionError('tool_not_allowed', `Tool ${call.name} is not allowed for this agent`);
                    if (tool.sensitive && !b.run?.rule.allow_destructive_actions && !readOnlyTest) throw new ActionError('destructive_not_allowed', `${tool.name} is sensitive: allow destructive actions on the workflow first`);
                    if (readOnlyTest && !isReadOnlyTool(tool)) throw new ActionError('test_read_only', 'While testing a single step the agent can only use tools that read data');
                    await this.assertNotBlocked(b.ctx, tool.name);
                    result = await this.callTool(b.ctx, tool.name, call.input);
                    ok = true;
                } catch (e) {
                    result = { error: (e as Error).message };
                }
                const text = JSON.stringify(result ?? null);
                Object.assign(call, { status: ok ? 'done' : 'failed', is_error: !ok, result: text.length > 6000 ? `${text.slice(0, 6000)}…` : text });
                calls.push({ tool: call.name, input: call.input, ok, result: summarize(result) });
            }
            history.push({ role: 'assistant', parts, provider_content: turn.provider_content, provider: conn.provider, model: conn.model });
            if (turn.stop !== 'tool_use' || !pending.length) break;
        }
        const output = { answer, tool_calls: calls, model: conn.model };
        await this.saveAiStep(b, { organization_id: b.ctx.organization_id, kind: 'AGENT', prompt_template: goal.slice(0, 2000), input: { goal, tools: names } as Prisma.InputJsonValue }, {
            provider: conn.provider, model: conn.model, input_tokens: inputTokens, output_tokens: outputTokens, latency_ms: Date.now() - started, output: output as unknown as Prisma.InputJsonValue, error: null,
        });
        return { kind: 'done', port: 'out', output };
    }

    private async saveAiStep(b: BlockContext, base: Record<string, unknown>, data: Record<string, unknown>) {
        if (!b.stepId || !b.run) return;
        const row = { ...base, ...data, run_id: b.run.id, step_id: b.stepId } as Prisma.AutomationAiStepUncheckedCreateInput;
        await this.prisma.automationAiStep.upsert({ where: { step_id: b.stepId }, create: row, update: data as Prisma.AutomationAiStepUncheckedUpdateInput }).catch((e) => this.logger.warn(`AI step not recorded: ${(e as Error).message}`));
    }

    // ---------------------------------------------------------------------------------------------
    // Communication
    // ---------------------------------------------------------------------------------------------

    private async notifyStep(b: BlockContext): Promise<BlockOutcome> {
        const ids = Array.isArray(b.inputs.recipient_membership_ids) ? (b.inputs.recipient_membership_ids as string[]).filter(Boolean) : [];
        if (!ids.length) throw new ActionError('invalid_input', 'Choose at least one recipient');
        if (!b.inputs.title) throw new ActionError('invalid_input', 'A title is required');
        if (b.mode === AutomationRunMode.DRY_RUN || (b.test && !b.test.execute)) return { kind: 'done', port: 'out', output: { dry_run: true, recipients: ids.length } };
        const recipients = await this.prisma.membership.findMany({ where: { id: { in: ids }, organization_id: b.ctx.organization_id, status: 'ACTIVE' }, select: { id: true } });
        const service = this.notifications();
        if (!service) throw new ActionError('action_unavailable', 'Notifications are not available');
        const result = await service.notify(b.ctx, {
            recipient_membership_ids: recipients.map((r) => r.id),
            event_key: 'automation.notification',
            module: ModuleKey.AUTOMATION,
            title: String(b.inputs.title),
            body: b.inputs.body ? String(b.inputs.body) : null,
            link: b.inputs.link ? String(b.inputs.link) : null,
            audience_reason: 'recipient',
            data: { rule_id: b.run?.rule.id ?? null, run_id: b.run?.id ?? null },
        });
        return { kind: 'done', port: 'out', output: { recipients: recipients.length, result: summarize(result) } };
    }

    private async webhookCall(b: BlockContext): Promise<BlockOutcome> {
        const orgId = b.ctx.organization_id;
        const hook = await this.prisma.outboundWebhook.findFirst({ where: { id: String(b.inputs.webhook_id ?? ''), organization_id: orgId } });
        if (!hook) throw new ActionError('not_found', 'Webhook endpoint not found');
        if (hook.status !== 'ACTIVE') throw new ActionError('webhook_inactive', `Endpoint is ${hook.status.toLowerCase()}`);
        const ev = b.scope.event;
        const payload = b.inputs.payload && typeof b.inputs.payload === 'object'
            ? b.inputs.payload
            : WebhookDeliveryService.envelope({ id: ev.id, event_key: ev.event_key, organization_id: orgId, occurred_at: ev.occurred_at, entity_type: ev.entity_type, entity_id: ev.entity_id, payload: ev.payload, changes: ev.changes });
        if (b.mode === AutomationRunMode.DRY_RUN || (b.test && !b.test.execute)) return { kind: 'done', port: 'out', output: { dry_run: true, endpoint: hook.name, payload } };
        const delivery = await this.deliveries.deliverNow({ organization_id: orgId, webhook_id: hook.id, event_key: ev.event_key || 'automation.webhook_call', payload, run_step_id: b.stepId, event_id: ev.id });
        if (!delivery || delivery.status !== WebhookDeliveryStatus.SUCCEEDED) throw new ActionError('webhook_failed', delivery?.error_message ?? 'Delivery failed', true);
        return { kind: 'done', port: 'out', output: { delivery_id: delivery.id, status_code: delivery.response_status_code } };
    }

    // ---------------------------------------------------------------------------------------------
    // Tools
    // ---------------------------------------------------------------------------------------------

    /** A direct MCP tool block: the organization's MCP tool policy "Never" applies (01 §75), "Always ask" does not. */
    private async assertNotBlocked(ctx: OrgContext, name: string) {
        const tool = this.mcp.get(name);
        if (tool && this.toolPermissions.effective(tool, await this.toolPermissions.modes(ctx, false)).mode === 'BLOCK') {
            throw new ActionError('tool_blocked', `The organization set "${name}" to Never in Admin → MCP tool permissions`);
        }
    }

    /** Module action through its MCP tool: same zod validation, permission key and service method as REST. */
    async callTool(ctx: OrgContext, name: string, args: unknown) {
        const tool = this.mcp.get(name);
        if (!tool) throw new ActionError('action_unavailable', `The "${name}" action is not available`);
        if (!ctx.effective.modules.includes(tool.module)) throw new ActionError('module_disabled', `The ${tool.module} module is not enabled`);
        if (!ctx.can(tool.permission) && !tool.any_permissions?.some((k) => ctx.can(k))) throw new ActionError('permission_denied', `The run-as principal does not hold ${tool.permission}`);
        // Form inputs leave unset optional fields as empty strings: drop them so module schemas see "not provided".
        const clean = Object.fromEntries(Object.entries((args as Record<string, unknown>) ?? {}).filter(([, v]) => v !== '' && v !== undefined && v !== null));
        const parsed = tool.input.safeParse(clean);
        if (!parsed.success) throw new ActionError('invalid_input', parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; '));
        try {
            return summarize(await tool.handler(ctx, parsed.data));
        } catch (e) {
            throw toActionError(e);
        }
    }

    private notifications(): NotificationsService | null {
        try {
            return this.moduleRef.get(NotificationsService, { strict: false });
        } catch {
            return null;
        }
    }
}

export function toActionError(e: unknown): ActionError {
    if (e instanceof ActionError) return e;
    if (e instanceof HttpException) {
        const status = e.getStatus();
        const body = e.getResponse() as { message?: string | string[]; code?: string } | string;
        const message = typeof body === 'string' ? body : Array.isArray(body.message) ? body.message.join('; ') : body.message ?? e.message;
        const code = typeof body === 'object' && body.code ? body.code : status === 403 ? 'permission_denied' : status === 404 ? 'not_found' : `http_${status}`;
        return new ActionError(code, message, status >= 500 || status === 429);
    }
    return new ActionError('action_error', (e as Error)?.message ?? 'Action failed', true);
}

const clamp = (n: number) => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0));

function looseEq(a: unknown, b: unknown) {
    if (a === b) return true;
    if (a === null || a === undefined || b === null || b === undefined) return false;
    if (typeof a === 'object' || typeof b === 'object') return JSON.stringify(a) === JSON.stringify(b);
    return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

function asList(v: unknown, label: string): unknown[] {
    if (Array.isArray(v)) return v.slice(0, MAX_LOOP_ITEMS);
    if (v && typeof v === 'object') {
        const inner = (v as { data?: unknown; items?: unknown }).data ?? (v as { items?: unknown }).items;
        if (Array.isArray(inner)) return inner.slice(0, MAX_LOOP_ITEMS);
    }
    if (typeof v === 'string' && v.trim().startsWith('[')) {
        try {
            const parsed = JSON.parse(v);
            if (Array.isArray(parsed)) return parsed.slice(0, MAX_LOOP_ITEMS);
        } catch { /* fall through */ }
    }
    if (v === undefined || v === null || v === '') return [];
    throw new ActionError('invalid_input', `${label} is not a list`);
}
export { asList as toList };

function aggregate(items: unknown[], op: string, field: string) {
    const values = field ? items.map((i) => getPath(i, field)) : items;
    const nums = values.map((v) => Number(v)).filter((n) => Number.isFinite(n));
    switch (op) {
        case 'sum': return { result: nums.reduce((s, n) => s + n, 0), count: items.length };
        case 'avg': return { result: nums.length ? nums.reduce((s, n) => s + n, 0) / nums.length : null, count: items.length };
        case 'min': return { result: nums.length ? Math.min(...nums) : null, count: items.length };
        case 'max': return { result: nums.length ? Math.max(...nums) : null, count: items.length };
        case 'unique': {
            const seen = [...new Map(values.map((v) => [JSON.stringify(v), v])).values()];
            return { result: seen, count: seen.length };
        }
        case 'group_count': {
            const groups: Record<string, number> = {};
            for (const v of values) groups[String(v ?? '(empty)')] = (groups[String(v ?? '(empty)')] ?? 0) + 1;
            return { result: groups, count: items.length };
        }
        default: return { result: items.length, count: items.length };
    }
}

function parseJsonObject(text: string): Record<string, unknown> | null {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
        return JSON.parse(match[0]);
    } catch {
        return null;
    }
}

/** Keep step outputs bounded: whole results up to 16 KB, otherwise lists cut to 50 items and top-level scalars. */
export function summarize(result: unknown): unknown {
    if (!result || typeof result !== 'object') return result ?? null;
    const json = JSON.stringify(result);
    if (json.length <= 16_000) return JSON.parse(json);
    if (Array.isArray(result)) return summarize(result.slice(0, 50));
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(result as Record<string, unknown>)) {
        if (v === null || typeof v !== 'object') out[k] = v;
        else if (Array.isArray(v)) out[k] = JSON.parse(JSON.stringify(v.slice(0, 50)));
    }
    const trimmed = JSON.stringify(out);
    return trimmed.length <= 64_000 ? { ...out, truncated: true } : { truncated: true };
}
