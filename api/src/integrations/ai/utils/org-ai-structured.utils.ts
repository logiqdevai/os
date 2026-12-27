import { Logger } from '@nestjs/common';
import { generateObject } from 'ai';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AI_NOT_CONFIGURED_MESSAGE, describeAiError, openAiModel, OrgAiConnection, resolveOrgAiConnection } from '../services/org-ai.service';
import { anthropicClient } from './anthropic.utils';
import { costMicros, OrgAiTokenUsage } from './org-ai-pricing';

const logger = new Logger('OrgAiStructured');

export const ORG_AI_NOT_CONFIGURED = AI_NOT_CONFIGURED_MESSAGE;

export type OrgAiObjectResult<T> =
    | { available: true; object: T; model: string; connection_id: string; input_tokens: number | null; output_tokens: number | null; cost: number | null; latency_ms: number }
    | { available: false; reason: 'ai_not_configured' | 'ai_provider_error'; message: string };

/** Room for adaptive thinking on top of the JSON answer (Claude models think before answering). */
const ANTHROPIC_MIN_MAX_TOKENS = 16_000;

async function anthropicObject(conn: OrgAiConnection, options: { schema: z.ZodTypeAny; system: string; prompt: string; maxTokens?: number }) {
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
        messages: [{ role: 'user', content: options.prompt }],
        output_config: { format: zodOutputFormat(options.schema as never), effort: 'medium' },
    });
    const usage: OrgAiTokenUsage = {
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

async function openAiObject(conn: OrgAiConnection, options: { schema: z.ZodTypeAny; system: string; prompt: string; maxTokens?: number }) {
    const run = generateObject as unknown as (o: Record<string, unknown>) => Promise<{ object: unknown; usage?: { inputTokens?: number; outputTokens?: number } }>;
    const { object, usage } = await run({
        model: openAiModel(conn),
        schema: options.schema,
        system: options.system,
        prompt: options.prompt,
        maxOutputTokens: options.maxTokens ?? 4000,
        // OpenAI's strict mode (the SDK default) rejects any schema with optional fields; our zod schemas have them,
        // and the result is validated against the zod schema anyway.
        providerOptions: { openai: { strictJsonSchema: false } },
    });
    return { object, usage: { input_tokens: usage?.inputTokens ?? 0, output_tokens: usage?.outputTokens ?? 0 } as OrgAiTokenUsage };
}

/**
 * Structured generation (zod schema → typed object) on the organization's DEFAULT AI connection (01 §157, BYOK): OpenAI
 * or Anthropic, with its encrypted key, never an .env key. Never throws: without a connection or on provider errors it
 * returns `available: false` with a human-readable message (and records `last_error`).
 */
export async function generateOrgAiObject<S extends z.ZodTypeAny>(
    prisma: PrismaService,
    organizationId: string,
    options: { schema: S; system: string; prompt: string; maxTokens?: number },
): Promise<OrgAiObjectResult<z.infer<S>>> {
    const conn = await resolveOrgAiConnection(prisma, organizationId);
    if (!conn) return { available: false, reason: 'ai_not_configured', message: ORG_AI_NOT_CONFIGURED };
    const started = Date.now();
    try {
        const { object, usage } = conn.provider === 'anthropic' ? await anthropicObject(conn, options) : await openAiObject(conn, options);
        const micros = costMicros(conn.provider, conn.model, usage);
        await prisma.integrationConnection.update({ where: { id: conn.id }, data: { last_used_at: new Date(), last_error: null } }).catch(() => undefined);
        return {
            available: true,
            object: object as z.infer<S>,
            model: conn.model,
            connection_id: conn.id,
            input_tokens: usage.input_tokens,
            output_tokens: usage.output_tokens,
            cost: micros === null ? null : micros / 1_000_000,
            latency_ms: Date.now() - started,
        };
    } catch (error) {
        const message = describeAiError(error).slice(0, 500);
        // Schema mismatches carry the model's raw text and the validation issues; log them (never the prompt or key).
        const detail = error as { text?: string; cause?: { message?: string } };
        logger.warn(`AI call failed: ${message}${detail?.cause?.message ? ` | cause: ${String(detail.cause.message).slice(-900)}` : ''}${detail?.text ? ` | output: ${String(detail.text).slice(0, 400)}` : ''}`);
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
