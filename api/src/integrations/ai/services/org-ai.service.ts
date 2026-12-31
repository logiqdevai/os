import { Injectable, Logger } from '@nestjs/common';
import { createOpenAI } from '@ai-sdk/openai';
import { embedMany, generateText } from 'ai';
import Anthropic from '@anthropic-ai/sdk';
import { AiOperation, AiUsageStatus, IntegrationProvider, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { decryptJson } from '@/shared/utils/crypto/secret-box.utils';
import { ANTHROPIC_DEFAULT_MODEL, ANTHROPIC_STRONG_MODEL, OPENAI_DEFAULT_MODEL, OPENAI_STRONG_MODEL } from '@/shared/constants/integration-providers';
import { AiTokenUsage, modelPrices } from '../pricing/model-pricing.service';

/** Providers whose usage is priced (models.dev provider ids, plus TypeSafe's local rate card). */
export type PricedAiProvider = 'openai' | 'anthropic' | 'typesafe';
import { anthropicClient } from '../utils/anthropic.utils';
import { integrationUsageEvents, monthToDateUsage } from '../../integration-usage.utils';
import { AI_FEATURES } from '../ai-features';
import { aiCallActor, AiCallOutcome, AiCallTrack } from '../ai-usage-tracking';

export type OrgAiProvider = 'openai' | 'anthropic';

/** The organization's own AI connection (01 §157, BYOK). Secrets never leave the integration layer. */
export interface OrgAiConnection {
    id: string;
    provider: OrgAiProvider;
    model: string;
    /** The assistant's model for hard requests (smart routing); equal to `model` when the connection never switches. */
    strong_model: string;
    /** OpenAI only (Anthropic has no embeddings API). */
    embedding_model: string;
    apiKey: string;
    /** OpenAI only: proxy / Azure base URL, organization and project headers from the connection config. */
    baseUrl?: string;
    openaiOrganization?: string;
    openaiProject?: string;
    usage_limits: { monthly_spend_limit_usd?: number | null } | null;
}

export type OrgAiUnavailableReason = 'ai_not_configured' | 'ai_provider_error' | 'ai_spend_limit_reached';

export type OrgAiTextResult =
    | { available: true; text: string; model: string; provider: OrgAiProvider; input_tokens: number | null; output_tokens: number | null; cost: number | null; latency_ms: number }
    | { available: false; reason: OrgAiUnavailableReason; message: string };

export type OrgAiEmbedResult =
    | { available: true; vectors: number[][]; model: string; input_tokens: number | null }
    | { available: false; reason: OrgAiUnavailableReason; message: string };

export const AI_NOT_CONFIGURED_MESSAGE = 'No AI provider connected. Connect your OpenAI or Anthropic key in Admin → Integrations.';
export const AI_EMBEDDINGS_NOT_CONFIGURED_MESSAGE = 'Semantic search needs an OpenAI connection in Admin → Integrations (Anthropic has no embeddings).';
export const AI_KEY_UNREADABLE_MESSAGE = 'The saved AI key cannot be read on this server: it was encrypted with a different server secret (for example, saved on another environment). Enter the key again in Admin → Integrations.';
export const AI_SPEND_LIMIT_MESSAGE = 'The monthly AI spend limit of this connection is reached. An admin can raise it in Admin → Integrations.';

const PROVIDER_KEY: Record<string, OrgAiProvider> = { OPENAI: 'openai', ANTHROPIC: 'anthropic' };
const PROVIDER_ENUM: Record<PricedAiProvider, IntegrationProvider> = { openai: IntegrationProvider.OPENAI, anthropic: IntegrationProvider.ANTHROPIC, typesafe: IntegrationProvider.TYPESAFE };

/**
 * Resolve the organization's AI connection: the DEFAULT connection of the AI category (any provider), else the oldest
 * active one. `provider` narrows the search (embeddings need OpenAI). Returns null without a usable key.
 */
export async function resolveOrgAiConnection(prisma: PrismaService, organizationId: string, opts: { provider?: IntegrationProvider } = {}): Promise<OrgAiConnection | null> {
    return (await lookupOrgAiConnection(prisma, organizationId, opts)).conn;
}

/**
 * Like resolveOrgAiConnection, and says why there is no usable connection: `none` (nothing connected, or no key) or
 * `unreadable` (a key is saved but cannot be decrypted here, e.g. it was saved where the server secret differs). The
 * AI calls use it to tell "connect a provider" apart from "enter the key again".
 */
export async function lookupOrgAiConnection(prisma: PrismaService, organizationId: string, opts: { provider?: IntegrationProvider } = {}): Promise<{ conn: OrgAiConnection; missing?: never } | { conn: null; missing: 'none' | 'unreadable' }> {
    const conn = await prisma.integrationConnection.findFirst({
        where: {
            organization_id: organizationId,
            category: 'AI',
            provider: opts.provider ?? { in: [IntegrationProvider.OPENAI, IntegrationProvider.ANTHROPIC] },
            status: 'ACTIVE',
            disconnected_at: null,
        },
        orderBy: [{ is_default: 'desc' }, { created_at: 'asc' }],
    });
    if (!conn?.secret_ciphertext) return { conn: null, missing: 'none' };
    const provider = PROVIDER_KEY[conn.provider];
    if (!provider) return { conn: null, missing: 'none' };
    let secret: Record<string, string>;
    try {
        secret = decryptJson(conn.secret_ciphertext);
    } catch {
        return { conn: null, missing: 'unreadable' };
    }
    if (!secret.api_key) return { conn: null, missing: 'none' };
    const config = (conn.config ?? {}) as Record<string, unknown>;
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
    return { conn: {
        id: conn.id,
        provider,
        apiKey: secret.api_key,
        model: text(config.default_model) ?? (provider === 'anthropic' ? ANTHROPIC_DEFAULT_MODEL : OPENAI_DEFAULT_MODEL),
        strong_model: text(config.strong_model) ?? (provider === 'anthropic' ? ANTHROPIC_STRONG_MODEL : OPENAI_STRONG_MODEL),
        embedding_model: text(config.embedding_model) ?? 'text-embedding-3-small',
        baseUrl: text(config.base_url),
        openaiOrganization: text(config.organization_id),
        openaiProject: text(config.project_id),
        usage_limits: (conn.usage_limits ?? null) as OrgAiConnection['usage_limits'],
    } };
}

/**
 * The connection with its provider's low-cost model (gpt-6-luna / claude-haiku-5-5) instead of the chosen default: for
 * high-volume background work such as classifying every incoming message.
 */
export function withCheapModel(conn: OrgAiConnection): OrgAiConnection {
    return { ...conn, model: conn.provider === 'anthropic' ? ANTHROPIC_DEFAULT_MODEL : OPENAI_DEFAULT_MODEL };
}

/** Vercel AI SDK model of an OpenAI connection. */
export function openAiModel(conn: OrgAiConnection, model = conn.model) {
    const openai = createOpenAI({ apiKey: conn.apiKey, baseURL: conn.baseUrl, organization: conn.openaiOrganization, project: conn.openaiProject });
    return openai(model);
}

/**
 * Shared AI layer for module features that run on the organization's own key (Product Specification §6, BYOK). Text
 * generation runs on the organization's DEFAULT AI connection (OpenAI or Anthropic); embeddings need an OpenAI connection.
 * Every call degrades gracefully: without a connection, when the monthly spend limit is reached, or when the provider
 * fails, it returns `available: false` with a reason instead of throwing, so callers can fall back. Usage (requests,
 * tokens, estimated cost) is added to IntegrationUsageDaily and every call (blocked ones included) leaves an AiUsageEvent
 * naming its feature, actor and record (Admin → AI usage); provider errors are written to the connection's `last_error`.
 */
@Injectable()
export class OrgAiService {
    private readonly logger = new Logger(OrgAiService.name);

    constructor(private readonly prisma: PrismaService) { }

    /** The organization's default AI connection (OpenAI or Anthropic). */
    connection(organizationId: string): Promise<OrgAiConnection | null> {
        return resolveOrgAiConnection(this.prisma, organizationId);
    }

    /** The OpenAI connection used for embeddings (the default one when it is OpenAI). */
    async embeddingConnection(organizationId: string): Promise<OrgAiConnection | null> {
        const conn = await this.connection(organizationId);
        if (conn?.provider === 'openai') return conn;
        return resolveOrgAiConnection(this.prisma, organizationId, { provider: IntegrationProvider.OPENAI });
    }

    async isConfigured(organizationId: string) {
        return !!(await this.connection(organizationId));
    }

    /** Whether this month's estimated spend on the connection has reached its `monthly_spend_limit_usd`. */
    async spendLimitReached(conn: Pick<OrgAiConnection, 'id' | 'usage_limits'>) {
        const limit = Number(conn.usage_limits?.monthly_spend_limit_usd ?? 0);
        if (!limit || limit <= 0) return false;
        return (await monthToDateUsage(this.prisma, conn.id)).cost_micros >= limit * 1_000_000;
    }

    /**
     * Record one AI call: an AiUsageEvent (feature, actor, channel, record, tokens, cost, latency, outcome) and, unless the
     * call was BLOCKED before reaching the provider, one request on the connection's daily rollup (tokens and estimated
     * cost by model, read by the spend limit) plus `last_used_at`. A priced call then checks the 80% / 100% spend-limit
     * alerts in the background. Returns the estimated cost in micro-USD (null for models without a known price).
     */
    async recordUsage(conn: { id: string; provider: PricedAiProvider; organization_id: string }, model: string, usage: AiTokenUsage | null, outcome: AiCallOutcome): Promise<number | null> {
        const status = outcome.status ?? AiUsageStatus.SUCCEEDED;
        const failed = status !== AiUsageStatus.SUCCEEDED;
        const cost = usage ? modelPrices.costMicros(conn.provider, model, usage) : null;
        try {
            await this.prisma.aiUsageEvent.create({
                data: {
                    organization_id: conn.organization_id,
                    integration_connection_id: conn.id,
                    provider: PROVIDER_ENUM[conn.provider],
                    model,
                    feature: outcome.track.feature,
                    module: AI_FEATURES[outcome.track.feature].module,
                    operation: outcome.operation,
                    status,
                    error_message: outcome.error_message?.slice(0, 500) ?? null,
                    ...aiCallActor(outcome.track.ctx),
                    record_type: outcome.track.record?.type ?? null,
                    record_id: outcome.track.record?.id ?? null,
                    input_tokens: usage?.input_tokens ?? 0,
                    output_tokens: usage?.output_tokens ?? 0,
                    cache_read_tokens: usage?.cache_read_tokens ?? 0,
                    cache_write_tokens: usage?.cache_write_tokens ?? 0,
                    cost_micros: cost === null ? null : BigInt(cost),
                    latency_ms: outcome.latency_ms ?? null,
                },
            });
        } catch (error) {
            this.logger.warn(`Could not record the AI usage event: ${(error as Error).message}`);
        }
        if (status === AiUsageStatus.BLOCKED) return null;
        const tokens = usage ? usage.input_tokens + (usage.cache_write_tokens ?? 0) + (usage.cache_read_tokens ?? 0) + usage.output_tokens : 0;
        const now = new Date();
        const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        try {
            const row = await this.prisma.integrationUsageDaily.upsert({
                where: { integration_connection_id_date: { integration_connection_id: conn.id, date } },
                create: { organization_id: conn.organization_id, integration_connection_id: conn.id, date, requests: 1, failures: failed ? 1 : 0, units: BigInt(tokens), cost_micros: cost === null ? null : BigInt(cost), cost_currency: 'USD', breakdown: {} },
                update: { requests: { increment: 1 }, failures: { increment: failed ? 1 : 0 }, units: { increment: BigInt(tokens) }, ...(cost !== null && { cost_micros: { increment: BigInt(cost) }, cost_currency: 'USD' }) },
                select: { id: true, breakdown: true, cost_micros: true },
            });
            // cost_micros starts null when the first call of the day had no known price; set it instead of incrementing null.
            const breakdown = ((row.breakdown ?? {}) as Record<string, { input_tokens?: number; output_tokens?: number; requests?: number }>);
            const m = breakdown[model] ?? {};
            breakdown[model] = { input_tokens: (m.input_tokens ?? 0) + (usage?.input_tokens ?? 0) + (usage?.cache_write_tokens ?? 0) + (usage?.cache_read_tokens ?? 0), output_tokens: (m.output_tokens ?? 0) + (usage?.output_tokens ?? 0), requests: (m.requests ?? 0) + 1 };
            await this.prisma.integrationUsageDaily.update({
                where: { id: row.id },
                data: { breakdown: breakdown as Prisma.InputJsonValue, ...(cost !== null && row.cost_micros === null && { cost_micros: BigInt(cost) }) },
            });
            await this.prisma.integrationConnection.update({ where: { id: conn.id }, data: { last_used_at: now, ...(!failed && { last_error: null }) } });
            if (cost) integrationUsageEvents.emit('cost_recorded', conn.id);
        } catch (error) {
            this.logger.warn(`Could not record AI usage: ${(error as Error).message}`);
        }
        return cost;
    }

    /** Record a call refused because the connection's monthly spend limit is reached (AiUsageEvent BLOCKED only). */
    async recordBlocked(conn: { id: string; provider: PricedAiProvider; organization_id: string }, model: string, track: AiCallTrack, operation: AiOperation, message = AI_SPEND_LIMIT_MESSAGE) {
        await this.recordUsage(conn, model, null, { track, operation, status: AiUsageStatus.BLOCKED, error_message: message });
    }

    /** `model`: a model of the connection's provider to use instead of its default (a module's preferred model, e.g. SupportSettings.ai_model). */
    async generateText(organizationId: string, options: { system: string; prompt: string; maxTokens?: number; model?: string | null; track: AiCallTrack }): Promise<OrgAiTextResult> {
        const found = await lookupOrgAiConnection(this.prisma, organizationId);
        const missing = found.missing;
        const conn = found.conn && options.model ? { ...found.conn, model: options.model } : found.conn;
        if (!conn) return missing === 'unreadable' ? { available: false, reason: 'ai_provider_error', message: AI_KEY_UNREADABLE_MESSAGE } : { available: false, reason: 'ai_not_configured', message: AI_NOT_CONFIGURED_MESSAGE };
        const meta = { id: conn.id, provider: conn.provider, organization_id: organizationId };
        if (await this.spendLimitReached(conn)) {
            await this.recordBlocked(meta, conn.model, options.track, AiOperation.TEXT);
            return { available: false, reason: 'ai_spend_limit_reached', message: AI_SPEND_LIMIT_MESSAGE };
        }
        const started = Date.now();
        try {
            let text: string;
            let usage: AiTokenUsage;
            if (conn.provider === 'anthropic') {
                const response = await anthropicClient(conn.apiKey).messages.create({
                    model: conn.model,
                    // Short outputs here (drafts, summaries, classifications), so 16K is ample head-room; callers' maxTokens are minimums.
                    max_tokens: Math.max(options.maxTokens ?? 800, 16000),
                    system: options.system,
                    messages: [{ role: 'user', content: options.prompt }],
                });
                if (response.stop_reason === 'refusal') throw new Error('The model declined this request.');
                text = response.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim();
                usage = { input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens, cache_write_tokens: response.usage.cache_creation_input_tokens ?? 0, cache_read_tokens: response.usage.cache_read_input_tokens ?? 0 };
            } else {
                const result = await generateText({ model: openAiModel(conn), system: options.system, prompt: options.prompt, maxOutputTokens: options.maxTokens ?? 800 });
                text = result.text;
                usage = { input_tokens: result.usage?.inputTokens ?? 0, output_tokens: result.usage?.outputTokens ?? 0 };
            }
            const latency = Date.now() - started;
            const cost = await this.recordUsage(meta, conn.model, usage, { track: options.track, operation: AiOperation.TEXT, latency_ms: latency });
            return { available: true, text, model: conn.model, provider: conn.provider, input_tokens: usage.input_tokens, output_tokens: usage.output_tokens, cost: cost === null ? null : cost / 1_000_000, latency_ms: latency };
        } catch (error) {
            await this.recordUsage(meta, conn.model, null, { track: options.track, operation: AiOperation.TEXT, status: AiUsageStatus.FAILED, latency_ms: Date.now() - started, error_message: describeAiError(error) });
            return this.providerError(conn.id, error);
        }
    }

    /** Embeddings on the OpenAI connection. Usage is recorded like text calls (operation EMBEDDING), spend limit included. */
    async embed(organizationId: string, texts: string[], track: AiCallTrack): Promise<OrgAiEmbedResult> {
        const conn = await this.embeddingConnection(organizationId);
        if (!conn) {
            const { missing } = await lookupOrgAiConnection(this.prisma, organizationId, { provider: IntegrationProvider.OPENAI });
            return missing === 'unreadable' ? { available: false, reason: 'ai_provider_error', message: AI_KEY_UNREADABLE_MESSAGE } : { available: false, reason: 'ai_not_configured', message: AI_EMBEDDINGS_NOT_CONFIGURED_MESSAGE };
        }
        if (!texts.length) return { available: true, vectors: [], model: conn.embedding_model, input_tokens: 0 };
        const meta = { id: conn.id, provider: conn.provider, organization_id: organizationId };
        if (await this.spendLimitReached(conn)) {
            await this.recordBlocked(meta, conn.embedding_model, track, AiOperation.EMBEDDING);
            return { available: false, reason: 'ai_spend_limit_reached', message: AI_SPEND_LIMIT_MESSAGE };
        }
        const started = Date.now();
        try {
            const openai = createOpenAI({ apiKey: conn.apiKey, baseURL: conn.baseUrl, organization: conn.openaiOrganization, project: conn.openaiProject });
            const { embeddings, usage } = await embedMany({ model: openai.embedding(conn.embedding_model), values: texts });
            await this.recordUsage(meta, conn.embedding_model, { input_tokens: usage?.tokens ?? 0, output_tokens: 0 }, { track, operation: AiOperation.EMBEDDING, latency_ms: Date.now() - started });
            return { available: true, vectors: embeddings, model: conn.embedding_model, input_tokens: usage?.tokens ?? null };
        } catch (error) {
            await this.recordUsage(meta, conn.embedding_model, null, { track, operation: AiOperation.EMBEDDING, status: AiUsageStatus.FAILED, latency_ms: Date.now() - started, error_message: describeAiError(error) });
            return this.providerError(conn.id, error);
        }
    }

    /** Record a provider failure on the connection and turn it into an `available: false` result. */
    async providerError(connectionId: string, error: unknown): Promise<{ available: false; reason: 'ai_provider_error'; message: string }> {
        const message = describeAiError(error);
        this.logger.warn(`AI provider call failed: ${message}`);
        await this.prisma.integrationConnection.update({ where: { id: connectionId }, data: { last_error: message, last_error_at: new Date() } }).catch(() => undefined);
        return { available: false, reason: 'ai_provider_error', message: `The AI provider returned an error: ${message}` };
    }
}

/** Short, key-free description of a provider error. */
export function describeAiError(error: unknown): string {
    if (error instanceof Anthropic.AuthenticationError) return 'The Anthropic API key was rejected (check it in Admin → Integrations).';
    if (error instanceof Anthropic.PermissionDeniedError) return 'The Anthropic API key has no access to this model.';
    if (error instanceof Anthropic.NotFoundError) return 'The model in the AI connection does not exist (check "Default model" in Admin → Integrations).';
    if (error instanceof Anthropic.RateLimitError) return 'The AI provider rate limit was reached; try again in a minute.';
    if (error instanceof Anthropic.APIError) return `Anthropic error ${error.status ?? ''}: ${error.message}`.slice(0, 500);
    return ((error as Error)?.message ?? 'AI provider error').slice(0, 500);
}

/** Cosine similarity of two equal-length vectors (0 when either is empty). */
export function cosineSimilarity(a: number[], b: number[]) {
    if (!a.length || a.length !== b.length) return 0;
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
    }
    return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}
