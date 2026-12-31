import { Logger } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { decryptJson } from '@/shared/utils/crypto/secret-box.utils';
import { TYPESAFE_DEFAULT_MODEL } from '@/shared/constants/integration-providers';
import { AiOperation, AiUsageStatus } from 'generated/prisma';
import { OrgAiService } from '../services/org-ai.service';
import { AiCallTrack } from '../ai-usage-tracking';

const logger = new Logger('TypeSafe');
const BASE_URL = 'https://api.typesafe.ai';
const TIMEOUT_MS = 15_000;

/**
 * TypeSafe Jev (https://docs.typesafe.ai): a classifier, not a text model. One endpoint, POST /v1/systemone, takes a `state`
 * (the text to judge) and named, typed questions, and returns typed answers with probabilities:
 * - `noul`   yes / no → `noul` (0–1, how true the statement is)
 * - `choice` one of the named options → `choice`, `confidence`, `probabilities`
 * - `score`  an ordered scale → `score` (0…n-1, probability-weighted), `confidence`, `probabilities`
 * Only input tokens are billed. The organization's own key (Admin → Integrations, provider TYPESAFE) is used, never an .env key.
 */
export type TypesafeQuestion =
    | { type: 'noul'; instructions: string; criteria?: { true: string; false: string } }
    | { type: 'choice'; instructions: string; criteria: Record<string, string> }
    | { type: 'score'; instructions: string; criteria: string[] };

export type TypesafeAnswer =
    | { type: 'noul'; noul: number }
    | { type: 'choice'; choice: string; confidence: number; probabilities: Record<string, number> }
    | { type: 'score'; score: number; confidence: number; probabilities: Record<string, number> };

export type TypesafeResult =
    | { available: true; answers: Record<string, TypesafeAnswer>; model: string; input_tokens: number; latency_ms: number }
    | { available: false; reason: 'not_configured' | 'unreadable' | 'spend_limit' | 'provider_error'; message: string };

interface TypesafeConnection {
    id: string;
    apiKey: string;
    model: string;
    usage_limits: { monthly_spend_limit_usd?: number | null } | null;
}

/** The organization's active TypeSafe connection, or why there is none. */
async function lookupTypesafe(prisma: PrismaService, organizationId: string): Promise<{ conn: TypesafeConnection; missing?: never } | { conn: null; missing: 'none' | 'unreadable' }> {
    const row = await prisma.integrationConnection.findFirst({
        where: { organization_id: organizationId, provider: 'TYPESAFE', status: 'ACTIVE', disconnected_at: null },
        orderBy: { created_at: 'asc' },
    });
    if (!row?.secret_ciphertext) return { conn: null, missing: 'none' };
    let secret: Record<string, string>;
    try {
        secret = decryptJson(row.secret_ciphertext);
    } catch {
        return { conn: null, missing: 'unreadable' };
    }
    if (!secret.api_key) return { conn: null, missing: 'none' };
    const config = (row.config ?? {}) as Record<string, unknown>;
    const model = typeof config.default_model === 'string' && config.default_model.trim() ? config.default_model.trim() : TYPESAFE_DEFAULT_MODEL;
    return { conn: { id: row.id, apiKey: secret.api_key, model, usage_limits: (row.usage_limits ?? null) as TypesafeConnection['usage_limits'] } };
}

/** Whether the organization has an active TypeSafe connection (no key is decrypted). For UI hints. */
export async function typesafeConfigured(prisma: PrismaService, organizationId: string) {
    return !!(await prisma.integrationConnection.findFirst({ where: { organization_id: organizationId, provider: 'TYPESAFE', status: 'ACTIVE', disconnected_at: null }, select: { id: true } }));
}

/** Short, key-free description of a TypeSafe error response. */
function describe(status: number, body: unknown): string {
    const detail = (body as { detail?: unknown })?.detail;
    const text = typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map((d: { msg?: string }) => d?.msg).filter(Boolean).join('; ') : (detail as { message?: string })?.message;
    if (status === 401) return 'The TypeSafe API key was rejected (check it in Admin → Integrations).';
    if (status === 429) return 'The TypeSafe rate limit was reached; try again in a minute.';
    if (status === 529) return 'TypeSafe is overloaded right now; try again shortly.';
    return `TypeSafe error ${status}${text ? `: ${text}` : ''}`.slice(0, 500);
}

/**
 * Ask Jev typed questions about `state` on the organization's TypeSafe key. Never throws: without a connection, over the
 * monthly spend limit or on errors it returns `available: false`. Retries once on 429 / 529 / network errors. Usage
 * (requests, input tokens, cost) is added to the connection's IntegrationUsageDaily; failures set its last_error.
 */
export async function typesafeJudge(prisma: PrismaService, organizationId: string, input: { state: string | Record<string, unknown> | unknown[]; questions: Record<string, TypesafeQuestion>; track: AiCallTrack }): Promise<TypesafeResult> {
    const { conn, missing } = await lookupTypesafe(prisma, organizationId);
    if (!conn) return missing === 'unreadable'
        ? { available: false, reason: 'unreadable', message: 'The saved TypeSafe key cannot be read on this server. Enter it again in Admin → Integrations.' }
        : { available: false, reason: 'not_configured', message: 'No TypeSafe connection.' };
    const ai = new OrgAiService(prisma);
    const meta = { id: conn.id, provider: 'typesafe' as const, organization_id: organizationId };
    if (await ai.spendLimitReached(conn)) {
        const message = 'The monthly spend limit of the TypeSafe connection is reached.';
        await ai.recordBlocked(meta, conn.model, input.track, AiOperation.JUDGE, message);
        return { available: false, reason: 'spend_limit', message };
    }
    const started = Date.now();
    let lastError = 'TypeSafe did not answer.';
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const res = await fetch(`${BASE_URL}/v1/systemone`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${conn.apiKey}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ model: conn.model, state: input.state, questions: input.questions }),
                signal: AbortSignal.timeout(TIMEOUT_MS),
            });
            const body = (await res.json().catch(() => null)) as { model?: string; answers?: Record<string, TypesafeAnswer>; usage?: { input_tokens?: number } } | null;
            if (res.ok && body?.answers) {
                const inputTokens = body.usage?.input_tokens ?? 0;
                await ai.recordUsage(meta, conn.model, { input_tokens: inputTokens, output_tokens: 0 }, { track: input.track, operation: AiOperation.JUDGE, latency_ms: Date.now() - started });
                return { available: true, answers: body.answers, model: body.model ?? conn.model, input_tokens: inputTokens, latency_ms: Date.now() - started };
            }
            lastError = describe(res.status, body);
            if (res.status !== 429 && res.status !== 529) break;
            const wait = Math.min(Number(res.headers.get('retry-after')) * 1000 || 1500, 5000);
            await new Promise((r) => setTimeout(r, wait));
        } catch (error) {
            lastError = `TypeSafe request failed: ${(error as Error).message}`.slice(0, 500);
        }
    }
    logger.warn(lastError);
    await ai.recordUsage(meta, conn.model, null, { track: input.track, operation: AiOperation.JUDGE, status: AiUsageStatus.FAILED, latency_ms: Date.now() - started, error_message: lastError });
    await prisma.integrationConnection.update({ where: { id: conn.id }, data: { last_error: lastError, last_error_at: new Date() } }).catch(() => undefined);
    return { available: false, reason: 'provider_error', message: lastError };
}
