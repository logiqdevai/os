import { Logger } from '@nestjs/common';
import { generateObject } from 'ai';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AI_NOT_CONFIGURED_MESSAGE, AI_SPEND_LIMIT_MESSAGE, describeAiError, openAiModel, withCheapModel, OrgAiConnection, OrgAiProvider, OrgAiService, lookupOrgAiConnection, AI_KEY_UNREADABLE_MESSAGE } from '../services/org-ai.service';
import { anthropicClient } from './anthropic.utils';
import { AiTokenUsage } from '../pricing/model-pricing.service';
import { AiOperation, AiUsageStatus } from 'generated/prisma';
import { AiCallTrack } from '../ai-usage-tracking';

const logger = new Logger('OrgAiStructured');

export const ORG_AI_NOT_CONFIGURED = AI_NOT_CONFIGURED_MESSAGE;

export type OrgAiObjectResult<T> =
    | { available: true; object: T; model: string; provider: OrgAiProvider; connection_id: string; input_tokens: number | null; output_tokens: number | null; cost: number | null; latency_ms: number }
    | { available: false; reason: 'ai_not_configured' | 'ai_provider_error' | 'ai_spend_limit_reached'; message: string };

/** A file the model reads next to the prompt: a PDF (document) or an image (PNG, JPEG, GIF, WebP). */
export interface OrgAiFile {
    data: Buffer;
    mediaType: string;
    filename?: string;
}

/** Media types both providers read as input files (Anthropic document / image blocks, OpenAI file parts). */
export const ORG_AI_FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const;
export const isOrgAiFileType = (mediaType: string) => (ORG_AI_FILE_TYPES as readonly string[]).includes(mediaType.toLowerCase());

type ObjectOptions = { schema: z.ZodTypeAny; system: string; prompt: string; maxTokens?: number; files?: OrgAiFile[] };

/** Anthropic user content: document / image blocks (base64) before the text, as the API recommends. */
function anthropicContent(options: ObjectOptions) {
    if (!options.files?.length) return options.prompt;
    return [
        ...options.files.map((f) => {
            const data = f.data.toString('base64');
            return f.mediaType === 'application/pdf'
                ? { type: 'document' as const, source: { type: 'base64' as const, media_type: 'application/pdf' as const, data }, ...(f.filename && { title: f.filename }) }
                : { type: 'image' as const, source: { type: 'base64' as const, media_type: f.mediaType.toLowerCase() as 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp', data } };
        }),
        { type: 'text' as const, text: options.prompt },
    ];
}

/** Room for adaptive thinking on top of the JSON answer (Claude models think before answering). */
const ANTHROPIC_MIN_MAX_TOKENS = 16_000;

async function anthropicObject(conn: OrgAiConnection, options: ObjectOptions) {
    const client = anthropicClient(conn.apiKey);
    // Loosely typed on purpose: inferring parse()'s generics from arbitrary zod schemas is very expensive for tsc.
    const parse = client.messages.parse.bind(client.messages) as unknown as (p: Record<string, unknown>) => Promise<{
        stop_reason: string | null;
        parsed_output: unknown;
        usage: { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null };
    }>;
    const message = await parse({
        model: conn.model,
        max_tokens: Math.max(options.maxTokens ?? 4000, ANTHROPIC_MIN_MAX_TOKENS),
        system: options.system,
        messages: [{ role: 'user', content: anthropicContent(options) }],
        output_config: { format: zodOutputFormat(options.schema as never), effort: 'medium' },
    });
    const usage: AiTokenUsage = {
        input_tokens: message.usage.input_tokens,
        output_tokens: message.usage.output_tokens,
        cache_write_tokens: message.usage.cache_creation_input_tokens ?? 0,
        cache_read_tokens: message.usage.cache_read_input_tokens ?? 0,
    };
    if (message.stop_reason === 'refusal') throw new Error('The AI model declined this request.');
    if (message.stop_reason === 'max_tokens') throw new Error('The answer was too long and was cut off.');
    if (message.stop_reason !== 'end_turn' || message.parsed_output == null) throw new Error(`The AI model did not return a valid answer (${message.stop_reason ?? 'unknown'}).`);
    // Validate again: the API enforces the JSON shape, zod enforces lengths, ranges and refinements.
    return { object: options.schema.parse(message.parsed_output), usage };
}

async function openAiObject(conn: OrgAiConnection, options: ObjectOptions) {
    const run = generateObject as unknown as (o: Record<string, unknown>) => Promise<{ object: unknown; usage?: { inputTokens?: number; outputTokens?: number } }>;
    const { object, usage } = await run({
        model: openAiModel(conn),
        schema: options.schema,
        system: options.system,
        // Files go in as AI SDK file parts (PDFs and images) in one user message before the text.
        ...(options.files?.length
            ? { messages: [{ role: 'user', content: [...options.files.map((f) => ({ type: 'file', data: f.data, mediaType: f.mediaType, filename: f.filename })), { type: 'text', text: options.prompt }] }] }
            : { prompt: options.prompt }),
        maxOutputTokens: options.maxTokens ?? 4000,
        // OpenAI's strict mode (the SDK default) rejects any schema with optional fields; our zod schemas have them,
        // and the result is validated against the zod schema anyway.
        providerOptions: { openai: { strictJsonSchema: false } },
    });
    return { object, usage: { input_tokens: usage?.inputTokens ?? 0, output_tokens: usage?.outputTokens ?? 0 } as AiTokenUsage };
}

/**
 * Structured generation (zod schema → typed object) on the organization's DEFAULT AI connection (01 §157, BYOK): OpenAI
 * or Anthropic, with its encrypted key, never an .env key. `files` (PDFs, images) are sent to the model with the prompt.
 * Respects the connection's monthly spend limit and adds every call to its usage (requests, tokens, estimated cost), like
 * OrgAiService. Never throws: without a connection, over the limit or on provider errors it returns `available: false`
 * with a human-readable message (and records `last_error`).
 */
export async function generateOrgAiObject<S extends z.ZodTypeAny>(
    prisma: PrismaService,
    organizationId: string,
    options: { schema: S; system: string; prompt: string; maxTokens?: number; files?: OrgAiFile[]; /** Use the provider's low-cost model instead of the connection's default. */ cheap?: boolean; /** A model of the connection's provider to use instead of its default (a module's preferred model); ignored with `cheap`. */ model?: string | null; /** Feature, person and record of the call (AiUsageEvent). */ track: AiCallTrack },
): Promise<OrgAiObjectResult<z.infer<S>>> {
    const found = await lookupOrgAiConnection(prisma, organizationId);
    const missing = found.missing;
    let conn = found.conn && options.cheap ? withCheapModel(found.conn) : found.conn && options.model ? { ...found.conn, model: options.model } : found.conn;
    if (!conn) return missing === 'unreadable' ? { available: false, reason: 'ai_provider_error', message: AI_KEY_UNREADABLE_MESSAGE } : { available: false, reason: 'ai_not_configured', message: ORG_AI_NOT_CONFIGURED };
    const ai = new OrgAiService(prisma);
    const meta = { id: conn.id, provider: conn.provider, organization_id: organizationId };
    if (await ai.spendLimitReached(conn)) {
        await ai.recordBlocked(meta, conn.model, options.track, AiOperation.OBJECT);
        return { available: false, reason: 'ai_spend_limit_reached', message: AI_SPEND_LIMIT_MESSAGE };
    }
    const started = Date.now();
    try {
        const call = (c: typeof conn) => (c.provider === 'anthropic' ? anthropicObject(c, options) : openAiObject(c, options));
        let result: Awaited<ReturnType<typeof call>>;
        try {
            result = await call(conn);
        } catch (error) {
            // Providers retire low-cost model names (e.g. gpt-5-mini): fall back once to the connection's own default model.
            const own = found.conn!;
            if (!options.cheap || own.model === conn.model || !/model|deprecat|not.?found|does not exist|not supported/i.test(describeAiError(error))) throw error;
            logger.warn(`Low-cost model ${conn.model} rejected (${describeAiError(error).slice(0, 200)}); using the connection's default ${own.model}`);
            conn = own;
            result = await call(own);
        }
        const { object, usage } = result;
        const latency = Date.now() - started;
        const micros = await ai.recordUsage(meta, conn.model, usage, { track: options.track, operation: AiOperation.OBJECT, latency_ms: latency });
        return {
            available: true,
            object: object as z.infer<S>,
            model: conn.model,
            provider: conn.provider,
            connection_id: conn.id,
            input_tokens: usage.input_tokens,
            output_tokens: usage.output_tokens,
            cost: micros === null ? null : micros / 1_000_000,
            latency_ms: latency,
        };
    } catch (error) {
        const message = describeAiError(error).slice(0, 500);
        // Schema mismatches carry the model's raw text and the validation issues; log them (never the prompt or key).
        const detail = error as { text?: string; cause?: { message?: string } };
        logger.warn(`AI call failed: ${message}${detail?.cause?.message ? ` | cause: ${String(detail.cause.message).slice(-900)}` : ''}${detail?.text ? ` | output: ${String(detail.text).slice(0, 400)}` : ''}`);
        await ai.recordUsage(meta, conn.model, null, { track: options.track, operation: AiOperation.OBJECT, status: AiUsageStatus.FAILED, latency_ms: Date.now() - started, error_message: message });
        await prisma.integrationConnection.update({ where: { id: conn.id }, data: { last_error: message } }).catch(() => undefined);
        return { available: false, reason: 'ai_provider_error', message: `The AI provider returned an error: ${message}` };
    }
}

/** Whether the organization has an ACTIVE AI connection (OpenAI or Anthropic) — for UI hints; no key is decrypted. */
export async function orgAiConfigured(prisma: PrismaService, organizationId: string) {
    return !!(await prisma.integrationConnection.findFirst({
        where: { organization_id: organizationId, category: 'AI', provider: { in: ['OPENAI', 'ANTHROPIC'] }, status: 'ACTIVE', disconnected_at: null },
        select: { id: true },
    }));
}
