import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AiOperation, AiUsageStatus, AssistantMessage, AssistantMessageStatus, IntegrationProvider, Prisma } from 'generated/prisma';
import { AiCallTrack } from '@/integrations/ai/ai-usage-tracking';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AI_NOT_CONFIGURED_MESSAGE, AI_SPEND_LIMIT_MESSAGE, describeAiError, OrgAiConnection, OrgAiService } from '@/integrations/ai/services/org-ai.service';
import { HelpService } from '@/modules/help/help.service';
import { ASSISTANT_TOOLS, AssistantToolsService } from './assistant-tools.service';
import { McpToolPermissionsService } from '@/core/mcp/mcp-tool-permissions.service';
import { assistantSystemPrompt, userContextLine } from './assistant-prompt';
import { AssistantPageContextService } from './assistant-page-context';
import { digestResult } from './assistant-result.utils';
import { escalateAfterStep, startOnStrongModel } from './assistant-model-router';
import { runAnthropicTurn } from './providers/anthropic.adapter';
import { runOpenAiTurn } from './providers/openai.adapter';
import { AssistantHistoryItem, AssistantPart, AssistantStreamEvent, AssistantToolCallPart, ModelTurnResult } from './assistant.types';
import { ApprovalDecisionDto, SendAssistantMessageDto } from './assistant.dto';

/** Most model responses in one user turn (each tool round is one). */
/** Model calls per user message: building a workflow or an invoice with lines takes reads, a write and corrections. */
const MAX_STEPS = 30;
/** User turns, counted back from the latest, whose tool results stay whole in the history; older ones become digests. */
const WHOLE_RESULT_TURNS = 3;
const PROVIDER_ENUM: Record<OrgAiConnection['provider'], IntegrationProvider> = { openai: IntegrationProvider.OPENAI, anthropic: IntegrationProvider.ANTHROPIC };
const PROVIDER_KEY: Partial<Record<IntegrationProvider, OrgAiConnection['provider']>> = { OPENAI: 'openai', ANTHROPIC: 'anthropic' };

type Emit = (e: AssistantStreamEvent) => void;

interface UserPageContext {
    path?: string | null;
    title?: string | null;
    /** The record the page shows, resolved on the server (AssistantPageContextService), e.g. channel "lunch" (id …). */
    record?: string | null;
    /** The exact context line the model saw with this message (kept so the history never changes). */
    context_line?: string;
}

/**
 * In-app AI assistant (21). A chat belongs to one member and runs on the organization's DEFAULT AI connection (OpenAI or
 * Anthropic — the organization's key pays). The model has four tools (AssistantToolsService): Guide search and read, and
 * find / run any MCP tool the member may use. Reads run at once; every write pauses the turn until the member approves it
 * in the chat. Answers stream to the browser as server-sent events.
 */
@Injectable()
export class AssistantService {
    private readonly logger = new Logger(AssistantService.name);
    /** Conversations with a turn in progress on this instance (one at a time per chat). */
    private readonly running = new Set<string>();

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly ai: OrgAiService,
        private readonly help: HelpService,
        private readonly tools: AssistantToolsService,
        private readonly permissions: McpToolPermissionsService,
        private readonly pageContext: AssistantPageContextService,
    ) { }

    // --- Reads ----------------------------------------------------------------------------------------------------------

    private requireMember(ctx: OrgContext) {
        if (!ctx.membership_id || !ctx.user_id) throw new ForbiddenException({ message: 'The AI assistant is for organization members', code: 'assistant_member_required' });
        return { membership_id: ctx.membership_id, user_id: ctx.user_id };
    }

    async status(ctx: OrgContext) {
        const conn = await this.ai.connection(ctx.organization_id);
        return {
            configured: !!conn,
            provider: conn?.provider ?? null,
            model: conn?.model ?? null,
            spend_limit_reached: conn ? await this.ai.spendLimitReached(conn) : false,
            can_manage_integrations: ctx.can('organizations.integrations.manage'),
            can_manage_tool_policy: ctx.can('organizations.mcp_tools.manage'),
            message: conn ? null : AI_NOT_CONFIGURED_MESSAGE,
        };
    }

    async list(ctx: OrgContext, query: { q?: string; limit?: number }) {
        const { membership_id } = this.requireMember(ctx);
        const items = await this.prisma.assistantConversation.findMany({
            where: { organization_id: ctx.organization_id, membership_id, ...(query.q && { title: { contains: query.q, mode: 'insensitive' } }) },
            orderBy: { last_message_at: 'desc' },
            take: query.limit ?? 30,
            select: { id: true, title: true, model: true, provider: true, last_message_at: true, created_at: true },
        });
        return { items };
    }

    private async own(ctx: OrgContext, id: string) {
        const { membership_id } = this.requireMember(ctx);
        // 404 for other members' chats: their existence is not revealed.
        const conv = await this.prisma.assistantConversation.findFirst({ where: { id, organization_id: ctx.organization_id, membership_id } });
        if (!conv) throw new NotFoundException({ message: 'Conversation not found', code: 'assistant_conversation_not_found' });
        return conv;
    }

    async get(ctx: OrgContext, id: string) {
        const conv = await this.own(ctx, id);
        const messages = await this.prisma.assistantMessage.findMany({ where: { conversation_id: id }, orderBy: { created_at: 'asc' } });
        return { ...serializeConversation(conv), messages: messages.map(serializeMessage) };
    }

    async remove(ctx: OrgContext, id: string) {
        const conv = await this.own(ctx, id);
        if (this.running.has(id)) throw new ConflictException({ message: 'Wait for the answer to finish before deleting this chat', code: 'assistant_busy' });
        await this.prisma.assistantConversation.delete({ where: { id: conv.id } });
        await this.audit.record(ctx, 'assistant_conversation.deleted', { resource_type: 'assistant_conversation', resource_id: id, metadata: { title: conv.title } });
        return { ok: true };
    }

    // --- Turns ----------------------------------------------------------------------------------------------------------

    /** Send a message (creating the chat when `conversation_id` is null) and stream the answer. */
    async send(ctx: OrgContext, dto: SendAssistantMessageDto, emit: Emit, signal: AbortSignal) {
        const { membership_id, user_id } = this.requireMember(ctx);
        const conn = await this.connectionOrThrow(ctx);

        let conv = dto.conversation_id ? await this.own(ctx, dto.conversation_id) : null;
        if (!conv) {
            conv = await this.prisma.assistantConversation.create({
                data: { organization_id: ctx.organization_id, membership_id, user_id, title: titleOf(dto.text), provider: PROVIDER_ENUM[conn.provider], model: conn.model, integration_connection_id: conn.id },
            });
            await this.audit.record(ctx, 'assistant_conversation.created', { resource_type: 'assistant_conversation', resource_id: conv.id });
        }
        const conversationId = conv.id;
        emit({ event: 'conversation', data: { id: conv.id, title: conv.title } });

        await this.withLock(conversationId, async () => {
            await this.closeOpenWork(conversationId);
            const [user, record] = await Promise.all([
                this.prisma.user.findUnique({ where: { id: user_id }, select: { timezone: true } }),
                this.pageContext.describe(ctx, dto.page?.path),
            ]);
            const page: UserPageContext = { path: dto.page?.path ?? null, title: dto.page?.title ?? null, record };
            page.context_line = userContextLine(page, user?.timezone ?? null);
            const message = await this.prisma.assistantMessage.create({
                data: { conversation_id: conversationId, organization_id: ctx.organization_id, role: 'USER', status: 'COMPLETE', parts: [{ type: 'text', text: dto.text }] as Prisma.InputJsonValue, page_context: page as Prisma.InputJsonValue },
            });
            await this.prisma.assistantConversation.update({ where: { id: conversationId }, data: { last_message_at: new Date(), ...(!conv!.title && { title: titleOf(dto.text) }) } });
            emit({ event: 'message.created', data: { message: serializeMessage(message) } });
            await this.loop(ctx, conversationId, conn, emit, signal);
        });
    }

    /** Approve or cancel a write the assistant proposed, then let the turn continue. */
    async decide(ctx: OrgContext, conversationId: string, dto: ApprovalDecisionDto, emit: Emit, signal: AbortSignal) {
        await this.own(ctx, conversationId);
        const conn = await this.connectionOrThrow(ctx);
        await this.withLock(conversationId, async () => {
            const message = await this.prisma.assistantMessage.findFirst({ where: { id: dto.message_id, conversation_id: conversationId, status: 'AWAITING_APPROVAL' } });
            const parts = (message?.parts ?? []) as unknown as AssistantPart[];
            const call = parts.find((p): p is AssistantToolCallPart => p.type === 'tool_call' && p.id === dto.call_id && p.status === 'awaiting_approval');
            if (!message || !call) throw new NotFoundException({ message: 'This action is no longer waiting for approval', code: 'assistant_approval_not_found' });
            // "Always allow": checked (sensitive, organization policy) and saved in the member's MCP tool permissions (all
            // their AI agents) before anything runs; this call is then approved like any other. Blocked tools are still
            // refused (McpService checks the current modes on every call).
            if (dto.decision === 'approve' && dto.always_allow && call.target_tool) await this.permissions.setMine(ctx, call.target_tool, 'ALLOW');

            if (dto.decision === 'approve') {
                await this.audit.record(ctx, 'assistant_tool_call.approved', { resource_type: 'assistant_conversation', resource_id: conversationId, metadata: { tool: call.target_tool, call_id: call.id } });
                call.status = 'running';
                await this.saveParts(message.id, parts);
                emit({ event: 'message.updated', data: { message: serializeMessage({ ...message, parts: parts as unknown as Prisma.JsonValue }) } });
                Object.assign(call, await this.tools.execute(ctx, call, { member_approved: true }));
                call.status = call.is_error ? 'failed' : 'done';
            } else {
                await this.audit.record(ctx, 'assistant_tool_call.rejected', { resource_type: 'assistant_conversation', resource_id: conversationId, metadata: { tool: call.target_tool, call_id: call.id } });
                call.status = 'rejected';
                call.result = 'The user cancelled this action. Do not retry it unless they ask; ask what they want instead.';
                call.is_error = true;
            }
            const waiting = parts.some((p) => p.type === 'tool_call' && p.status === 'awaiting_approval');
            const updated = await this.prisma.assistantMessage.update({ where: { id: message.id }, data: { parts: parts as unknown as Prisma.InputJsonValue, status: waiting ? 'AWAITING_APPROVAL' : 'COMPLETE' } });
            emit({ event: 'message.updated', data: { message: serializeMessage(updated) } });
            if (waiting) {
                emit({ event: 'done', data: { status: 'awaiting_approval' } });
                return;
            }
            await this.loop(ctx, conversationId, conn, emit, signal);
        });
    }

    // --- The loop -------------------------------------------------------------------------------------------------------

    private async loop(ctx: OrgContext, conversationId: string, conn: OrgAiConnection, emit: Emit, signal: AbortSignal) {
        const system = await this.systemPrompt(ctx, conversationId);
        // Guide / tool searches already made in this run: a model repeating the same search is stuck (typically using
        // find_tools to look for a record by its name), so the repeat gets a corrective error instead of the same result.
        const searches = new Set<string>();
        // Smart routing: the default (cheap) model unless the request turns out to be hard; see assistant-model-router.
        const routing = conn.strong_model !== conn.model;
        let model = conn.model;
        const track: AiCallTrack = { feature: 'assistant.chat', ctx, record: { type: 'assistant_conversation', id: conversationId } };
        for (let step = 0; step < MAX_STEPS; step++) {
            if (await this.ai.spendLimitReached(conn)) {
                await this.ai.recordBlocked({ id: conn.id, provider: conn.provider, organization_id: ctx.organization_id }, model, track, AiOperation.AGENT_TURN);
                emit({ event: 'error', data: { message: AI_SPEND_LIMIT_MESSAGE, code: 'ai_spend_limit_reached' } });
                emit({ event: 'done', data: { status: 'failed' } });
                return;
            }
            const history = await this.history(conversationId);
            if (routing && step === 0) {
                const why = startOnStrongModel(history, conn.strong_model);
                if (why) model = this.switchModel(conversationId, conn.strong_model, why);
            }
            let message = await this.prisma.assistantMessage.create({
                data: { conversation_id: conversationId, organization_id: ctx.organization_id, role: 'ASSISTANT', status: 'STREAMING', parts: [], provider: PROVIDER_ENUM[conn.provider], model },
            });
            emit({ event: 'message.created', data: { message: serializeMessage(message) } });

            let result: ModelTurnResult;
            const started = Date.now();
            try {
                const run = conn.provider === 'anthropic' ? runAnthropicTurn : runOpenAiTurn;
                result = await run(
                    { apiKey: conn.apiKey, model, system, history, tools: ASSISTANT_TOOLS, openai: { baseUrl: conn.baseUrl, organization: conn.openaiOrganization, project: conn.openaiProject }, signal },
                    {
                        onText: (text) => emit({ event: 'text.delta', data: { message_id: message.id, text } }),
                        onReset: () => emit({ event: 'text.reset', data: { message_id: message.id } }),
                    },
                );
            } catch (error) {
                const stopped = signal.aborted;
                const text = stopped ? 'Stopped.' : describeAiError(error);
                if (!stopped) {
                    this.logger.warn(`Assistant turn failed: ${text}`);
                    await this.ai.recordUsage({ id: conn.id, provider: conn.provider, organization_id: ctx.organization_id }, model, null, { track, operation: AiOperation.AGENT_TURN, status: AiUsageStatus.FAILED, latency_ms: Date.now() - started, error_message: text });
                    await this.ai.providerError(conn.id, error);
                }
                message = await this.prisma.assistantMessage.update({ where: { id: message.id }, data: { status: 'FAILED', error: text } });
                emit({ event: 'message.updated', data: { message: serializeMessage(message) } });
                if (!stopped) emit({ event: 'error', data: { message: text, code: 'ai_provider_error' } });
                emit({ event: 'done', data: { status: 'failed' } });
                return;
            }

            const cost = await this.ai.recordUsage({ id: conn.id, provider: conn.provider, organization_id: ctx.organization_id }, model, result.usage, { track, operation: AiOperation.AGENT_TURN, latency_ms: Date.now() - started });
            // cost_micros starts null (NULL + x stays NULL in SQL): the first priced turn sets it, later ones add to it.
            const costSoFar = cost === null ? null : (await this.prisma.assistantConversation.findUnique({ where: { id: conversationId }, select: { cost_micros: true } }))?.cost_micros ?? null;
            await this.prisma.assistantConversation.update({
                where: { id: conversationId },
                data: {
                    provider: PROVIDER_ENUM[conn.provider], model, integration_connection_id: conn.id, last_message_at: new Date(),
                    input_tokens: { increment: result.usage.input_tokens + (result.usage.cache_read_tokens ?? 0) + (result.usage.cache_write_tokens ?? 0) },
                    output_tokens: { increment: result.usage.output_tokens },
                    ...(cost !== null && { cost_micros: costSoFar === null ? BigInt(cost) : { increment: BigInt(cost) } }),
                },
            });
            const usageData = { input_tokens: result.usage.input_tokens, output_tokens: result.usage.output_tokens, cost_micros: cost === null ? null : BigInt(cost) };

            // Refusals, cut-off answers and broken responses keep their text for the member but leave the model's history.
            if (result.stop === 'max_tokens' || result.stop === 'refusal' || result.stop === 'failed') {
                message = await this.prisma.assistantMessage.update({ where: { id: message.id }, data: { ...usageData, status: 'FAILED', parts: result.parts as unknown as Prisma.InputJsonValue, error: result.stop_message ?? null } });
                emit({ event: 'message.updated', data: { message: serializeMessage(message) } });
                emit({ event: 'done', data: { status: 'failed' } });
                return;
            }

            const parts = result.parts;
            message = await this.prisma.assistantMessage.update({
                where: { id: message.id },
                data: { ...usageData, parts: parts as unknown as Prisma.InputJsonValue, provider_content: (result.provider_content ?? Prisma.DbNull) as Prisma.InputJsonValue },
            });
            emit({ event: 'message.updated', data: { message: serializeMessage(message) } });

            // Tool calls: reads and Guide lookups run now; writes wait for the member (Ask), run at once (Always allow) or are
            // refused (Never) — always by the CURRENT tool modes, whatever the conversation's frozen tool index lists.
            for (const call of parts.filter((p): p is AssistantToolCallPart => p.type === 'tool_call' && p.status === 'pending')) {
                if (call.name === 'run_tool') {
                    const run = await this.tools.describeRun(ctx, call.input);
                    if ('error' in run) {
                        Object.assign(call, { status: 'failed', is_error: true, result: run.error, target_tool: String(call.input.name ?? '') });
                        continue;
                    }
                    Object.assign(call, { target_tool: run.tool.name, target_title: run.title, read_only: run.read_only, sensitive: !!run.tool.sensitive });
                    if (!run.read_only && run.mode === 'ASK') {
                        Object.assign(call, { status: 'awaiting_approval', can_always_allow: run.can_always_allow });
                        continue;
                    }
                    // Always allow: runs now; McpService writes mcp_tool_call.auto_approved for it (as for any of the member's agents).
                    if (!run.read_only) call.auto_approved = true;
                }
                if (call.name === 'find_tools' || call.name === 'search_guide') {
                    const key = `${call.name}:${JSON.stringify(call.input).toLowerCase()}`;
                    if (searches.has(key)) {
                        Object.assign(call, {
                            status: 'failed',
                            is_error: true,
                            result:
                                call.name === 'find_tools'
                                    ? 'You already ran this search. find_tools finds actions, not records. To find a record by its name, run_tool its list tool (for example tasks_tasks_list, crm_deals_list) with a search text, then use the id from the result. If you cannot find it, ask the user.'
                                    : 'You already ran this search. Read one of the articles it returned, or answer with what you have.',
                        });
                        continue;
                    }
                    searches.add(key);
                }
                call.status = 'running';
                await this.saveParts(message.id, parts);
                emit({ event: 'message.updated', data: { message: serializeMessage({ ...message, parts: parts as unknown as Prisma.JsonValue }) } });
                Object.assign(call, await this.tools.execute(ctx, call));
                call.status = call.is_error ? 'failed' : 'done';
            }

            if (routing && model !== conn.strong_model) {
                const why = escalateAfterStep(parts, step, (name) => this.tools.isComplexTool(name));
                if (why) model = this.switchModel(conversationId, conn.strong_model, why);
            }

            const waiting = parts.some((p) => p.type === 'tool_call' && p.status === 'awaiting_approval');
            message = await this.prisma.assistantMessage.update({ where: { id: message.id }, data: { parts: parts as unknown as Prisma.InputJsonValue, status: waiting ? 'AWAITING_APPROVAL' : 'COMPLETE' } });
            emit({ event: 'message.updated', data: { message: serializeMessage(message) } });
            if (waiting) {
                emit({ event: 'done', data: { status: 'awaiting_approval' } });
                return;
            }
            if (result.stop !== 'tool_use') {
                emit({ event: 'done', data: { status: 'complete' } });
                return;
            }
            if (signal.aborted) {
                emit({ event: 'done', data: { status: 'complete' } });
                return;
            }
        }
        // Step limit: the tool results are saved; the member can say "continue".
        const note = await this.prisma.assistantMessage.create({
            data: { conversation_id: conversationId, organization_id: ctx.organization_id, role: 'ASSISTANT', status: 'FAILED', parts: [], error: 'I stopped after many steps. Say "continue" to let me go on.' },
        });
        emit({ event: 'message.created', data: { message: serializeMessage(note) } });
        emit({ event: 'done', data: { status: 'complete' } });
    }

    // --- Helpers --------------------------------------------------------------------------------------------------------

    private async connectionOrThrow(ctx: OrgContext) {
        const conn = await this.ai.connection(ctx.organization_id);
        if (!conn) throw new BadRequestException({ message: AI_NOT_CONFIGURED_MESSAGE, code: 'ai_not_configured' });
        return conn;
    }

    private async withLock(conversationId: string, fn: () => Promise<void>) {
        if (this.running.has(conversationId)) throw new ConflictException({ message: 'The assistant is still answering in this chat', code: 'assistant_busy' });
        this.running.add(conversationId);
        try {
            await fn();
        } finally {
            this.running.delete(conversationId);
        }
    }

    /**
     * Before a new user message: a response left STREAMING (server restart) becomes FAILED, and writes still waiting for
     * approval are cancelled — the model must get a result for every tool call before it sees the next message.
     */
    private async closeOpenWork(conversationId: string) {
        await this.prisma.assistantMessage.updateMany({ where: { conversation_id: conversationId, status: 'STREAMING' }, data: { status: 'FAILED', error: 'Interrupted.' } });
        const waiting = await this.prisma.assistantMessage.findMany({ where: { conversation_id: conversationId, status: 'AWAITING_APPROVAL' } });
        for (const m of waiting) {
            const parts = m.parts as unknown as AssistantPart[];
            for (const p of parts) {
                if (p.type === 'tool_call' && p.status === 'awaiting_approval') Object.assign(p, { status: 'rejected', is_error: true, result: 'The user did not approve this action and sent a new message instead.' });
            }
            await this.prisma.assistantMessage.update({ where: { id: m.id }, data: { parts: parts as unknown as Prisma.InputJsonValue, status: 'COMPLETE' } });
        }
    }

    /** Smart routing moves the rest of this message to the strong model (each step's message records the model it ran on). */
    private switchModel(conversationId: string, model: string, reason: string) {
        this.logger.log(`Assistant ${conversationId}: switching to ${model} (${reason})`);
        return model;
    }

    private saveParts(messageId: string, parts: AssistantPart[]) {
        return this.prisma.assistantMessage.update({ where: { id: messageId }, data: { parts: parts as unknown as Prisma.InputJsonValue } });
    }

    /**
     * The model's view of the chat: COMPLETE messages only, user text with its saved context line. Tool results of the last
     * WHOLE_RESULT_TURNS user turns stay whole; older ones are cut down to a digest (the model can run the tool again).
     */
    private async history(conversationId: string): Promise<AssistantHistoryItem[]> {
        const rows = await this.prisma.assistantMessage.findMany({ where: { conversation_id: conversationId, status: 'COMPLETE' }, orderBy: { created_at: 'asc' } });
        const userIndexes = rows.flatMap((m, i) => (m.role === 'USER' ? [i] : []));
        // Results after the WHOLE_RESULT_TURNS-th user message from the end stay whole (follow-ups such as "try again"
        // need them); older ones are cut to a digest. Deterministic, so the cut history stays a stable prompt-cache prefix.
        const keepFrom = userIndexes.length > WHOLE_RESULT_TURNS ? userIndexes[userIndexes.length - WHOLE_RESULT_TURNS] : -1;
        return rows.map((m, i): AssistantHistoryItem => {
            let parts = m.parts as unknown as AssistantPart[];
            if (m.role === 'ASSISTANT' && i < keepFrom) parts = parts.map((p) => (p.type === 'tool_call' ? { ...p, result: digestResult(p.name, p.input, p.result) } : p));
            if (m.role === 'USER') {
                const text = parts.map((p) => (p.type === 'text' ? p.text : '')).join('\n');
                const line = (m.page_context as UserPageContext | null)?.context_line;
                return { role: 'user', text: line ? `${line}\n${text}` : text };
            }
            return { role: 'assistant', parts, provider_content: m.provider_content, provider: m.provider ? PROVIDER_KEY[m.provider] ?? null : null, model: m.model };
        });
    }

    /**
     * The system prompt, byte-stable within a conversation (prompt cache): the tool index is computed at the first turn and
     * kept on the conversation, so changing a tool to Never mid-chat does not rewrite it. run_tool still enforces the
     * current modes on every call.
     */
    private async systemPrompt(ctx: OrgContext, conversationId: string) {
        const conv = await this.prisma.assistantConversation.findUnique({ where: { id: conversationId }, select: { tool_index: true } });
        let toolIndex = conv?.tool_index ?? null;
        if (toolIndex === null) {
            toolIndex = await this.tools.toolIndex(ctx);
            await this.prisma.assistantConversation.update({ where: { id: conversationId }, data: { tool_index: toolIndex } });
        }
        const [org, user] = await Promise.all([
            this.prisma.organization.findUnique({ where: { id: ctx.organization_id }, select: { display_name: true } }),
            ctx.user_id ? this.prisma.user.findUnique({ where: { id: ctx.user_id }, select: { first_name: true, last_name: true, display_name: true } }) : null,
        ]);
        const memberName = user?.display_name || [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'a member';
        return assistantSystemPrompt({ organizationName: org?.display_name ?? 'the organization', memberName, membershipId: ctx.membership_id, userId: ctx.user_id, screens: this.help.appMapFor(ctx), toolIndex });
    }
}

function titleOf(text: string) {
    const line = text.replace(/\s+/g, ' ').trim();
    return line.length > 80 ? `${line.slice(0, 77)}…` : line;
}

function serializeConversation(c: { id: string; title: string | null; provider: IntegrationProvider | null; model: string | null; input_tokens: number; output_tokens: number; cost_micros: bigint | null; last_message_at: Date; created_at: Date }) {
    return { id: c.id, title: c.title, provider: c.provider, model: c.model, input_tokens: c.input_tokens, output_tokens: c.output_tokens, cost_usd: c.cost_micros === null ? null : Number(c.cost_micros) / 1_000_000, last_message_at: c.last_message_at, created_at: c.created_at };
}

/** A message for the chat UI. Tool results are summarized: the full text was for the model. */
function serializeMessage(m: Pick<AssistantMessage, 'id' | 'role' | 'status' | 'parts' | 'page_context' | 'error' | 'created_at' | 'model'>) {
    const parts = ((m.parts ?? []) as unknown as AssistantPart[]).map((p) =>
        p.type === 'text' ? p : { ...p, result: p.result && p.result.length > 4000 ? `${p.result.slice(0, 4000)}…` : p.result },
    );
    const page = m.page_context as UserPageContext | null;
    return { id: m.id, role: m.role, status: m.status as AssistantMessageStatus, parts, page: page ? { path: page.path ?? null, title: page.title ?? null } : null, error: m.error, model: m.model, created_at: m.created_at };
}
