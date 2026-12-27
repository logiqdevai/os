import { createHmac, timingSafeEqual } from 'crypto';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

const BASE = 'https://backend.composio.dev/api/v3.1';

/** Composio toolkits used by the platform (19 §7). */
export type ComposioToolkit = 'googlecalendar' | 'outlook';

export interface ComposioAccount {
    id: string;
    status: string;
    status_reason?: string | null;
    is_disabled?: boolean;
    toolkit?: { slug: string };
    user_id?: string;
    data?: Record<string, unknown>;
}

export interface ComposioProxyRequest {
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    /** Path relative to the toolkit's API base (Google: after /calendar/v3, Microsoft: after /v1.0). */
    endpoint: string;
    query?: Record<string, string | number | boolean | undefined | null>;
    body?: unknown;
    headers?: Record<string, string>;
}

/** Thrown when Composio or the provider behind it answers with an error; `status` is the provider's HTTP status when known. */
export class ComposioError extends Error {
    constructor(message: string, readonly status: number | null, readonly code: string | null = null, readonly details: unknown = null) {
        super(message);
    }
}

/**
 * Thin REST client for Composio (https://docs.composio.dev/reference), the integration broker that runs OAuth for Google
 * Calendar and Microsoft 365 and keeps the tokens. Only the platform key (COMPOSIO_API_KEY) is used; the API stores the
 * connected-account id per connection and calls the provider's own REST API through Composio's proxy.
 */
@Injectable()
export class ComposioClient {
    private readonly logger = new Logger(ComposioClient.name);
    private readonly authConfigIds = new Map<ComposioToolkit, Promise<string>>();

    get configured() {
        return !!process.env.COMPOSIO_API_KEY;
    }

    private key() {
        const key = process.env.COMPOSIO_API_KEY;
        if (!key) throw new ServiceUnavailableException({ message: 'Calendar sync is not set up on this server (COMPOSIO_API_KEY is missing)', code: 'calendar_sync_not_configured' });
        return key;
    }

    private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
        let res: Response;
        try {
            res = await fetch(`${BASE}${path}`, {
                method,
                headers: { 'x-api-key': this.key(), 'content-type': 'application/json', accept: 'application/json' },
                body: body === undefined ? undefined : JSON.stringify(body),
                signal: AbortSignal.timeout(30_000),
            });
        } catch (err) {
            throw new ComposioError(`Composio could not be reached: ${(err as Error).message}`, null, 'composio_unreachable');
        }
        const text = await res.text();
        const json = text ? safeJson(text) : null;
        if (!res.ok) {
            const e = (json as { error?: { message?: string; slug?: string } } | null)?.error;
            throw new ComposioError(e?.message ?? `Composio answered ${res.status}`, res.status, e?.slug ?? null, json);
        }
        return json as T;
    }

    // ------------------------------------------------------------------ auth configs and connected accounts

    /**
     * Composio-hosted auth only (Composio's own Google / Microsoft OAuth apps): no OAuth client of ours and no configured
     * auth config ids. The project's Composio-managed config for the toolkit is reused, or created once.
     */
    authConfigId(toolkit: ComposioToolkit): Promise<string> {
        let pending = this.authConfigIds.get(toolkit);
        if (!pending) {
            pending = (async () => {
                const list = await this.request<{ items?: { id: string; is_composio_managed?: boolean; status?: string; toolkit?: { slug?: string } }[] }>('GET', `/auth_configs?toolkit_slug=${toolkit}&limit=50`);
                const found = (list.items ?? []).find((c) => c.toolkit?.slug?.toLowerCase() === toolkit && c.is_composio_managed && c.status !== 'DISABLED');
                if (found) return found.id;
                const created = await this.request<{ auth_config?: { id: string }; id?: string }>('POST', '/auth_configs', { toolkit: { slug: toolkit }, auth_config: { type: 'use_composio_managed_auth' } });
                const id = created.auth_config?.id ?? created.id;
                if (!id) throw new ComposioError('Composio did not return an auth config id', null);
                return id;
            })();
            pending.catch(() => this.authConfigIds.delete(toolkit));
            this.authConfigIds.set(toolkit, pending);
        }
        return pending;
    }

    /** Start an OAuth connection: the user opens `redirect_url`; Composio sends them back to `callbackUrl`. */
    async createLink(toolkit: ComposioToolkit, userId: string, callbackUrl: string) {
        const auth_config_id = await this.authConfigId(toolkit);
        const res = await this.request<{ redirect_url: string; connected_account_id: string }>('POST', '/connected_accounts/link', { auth_config_id, user_id: userId, callback_url: callbackUrl });
        return { redirect_url: res.redirect_url, connected_account_id: res.connected_account_id };
    }

    getAccount(id: string) {
        return this.request<ComposioAccount>('GET', `/connected_accounts/${encodeURIComponent(id)}`);
    }

    async deleteAccount(id: string) {
        try {
            await this.request('DELETE', `/connected_accounts/${encodeURIComponent(id)}`);
        } catch (err) {
            if (err instanceof ComposioError && err.status === 404) return;
            throw err;
        }
    }

    // ------------------------------------------------------------------ provider REST through the proxy

    /**
     * Call the provider's REST API with the connected account's credentials (Composio adds the token). Provider errors
     * come back as ComposioError with the provider status (404 / 410 are meaningful for sync).
     */
    async proxy<T = unknown>(connectedAccountId: string, req: ComposioProxyRequest): Promise<T> {
        const parameters = [
            ...Object.entries(req.query ?? {}).filter(([, v]) => v !== undefined && v !== null).map(([name, value]) => ({ name, value: String(value), type: 'query' })),
            ...Object.entries(req.headers ?? {}).map(([name, value]) => ({ name, value, type: 'header' })),
        ];
        const res = await this.request<{ data?: unknown; status?: number; status_code?: number; successful?: boolean; error?: unknown }>('POST', '/tools/execute/proxy', {
            endpoint: req.endpoint,
            method: req.method,
            connected_account_id: connectedAccountId,
            ...(parameters.length && { parameters }),
            ...(req.body !== undefined && { body: req.body }),
        });
        const status = res.status ?? res.status_code ?? 200;
        if (status >= 400 || res.successful === false) {
            const data = res.data as { error?: { message?: string; code?: string | number } } | undefined;
            const message = data?.error?.message ?? (typeof res.error === 'string' ? res.error : `Provider answered ${status}`);
            throw new ComposioError(message, status, data?.error?.code != null ? String(data.error.code) : null, res.data);
        }
        return (res.data ?? null) as T;
    }

    // ------------------------------------------------------------------ triggers and webhooks

    /** Subscribe to a trigger for one connected account; returns the trigger instance id, or null when Composio refuses. */
    /** Trigger on a connected account; `userId` is the Composio user the account belongs to (required when the project has 2FA). */
    async upsertTrigger(slug: string, connectedAccountId: string, userId: string, config: Record<string, unknown> = {}): Promise<string | null> {
        try {
            const res = await this.request<{ trigger_id?: string; id?: string }>('POST', `/trigger_instances/${encodeURIComponent(slug)}/upsert`, { connected_account_id: connectedAccountId, user_id: userId, trigger_config: config });
            return res.trigger_id ?? res.id ?? null;
        } catch (err) {
            this.logger.warn(`trigger ${slug}: ${(err as Error).message}`);
            return null;
        }
    }

    async deleteTrigger(id: string) {
        await this.request('DELETE', `/trigger_instances/manage/${encodeURIComponent(id)}`).catch((err) => this.logger.warn(`delete trigger ${id}: ${(err as Error).message}`));
    }

    /**
     * Verify a Composio webhook (Standard Webhooks): HMAC-SHA256 of `{webhook-id}.{webhook-timestamp}.{raw body}` with the
     * subscription secret, base64, sent as `v1,<sig>` (several space-separated allowed). Timestamps older than 5 minutes fail.
     */
    verifyWebhook(headers: Record<string, string | string[] | undefined>, rawBody: Buffer | string): boolean {
        const secret = process.env.COMPOSIO_WEBHOOK_SECRET;
        if (!secret) return false;
        const h = (k: string) => { const v = headers[k]; return Array.isArray(v) ? v[0] : v; };
        const id = h('webhook-id');
        const ts = h('webhook-timestamp');
        const sig = h('webhook-signature');
        if (!id || !ts || !sig) return false;
        if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
        const key = secret.startsWith('whsec_') ? Buffer.from(secret.slice(6), 'base64') : Buffer.from(secret, 'utf8');
        const expected = createHmac('sha256', key).update(`${id}.${ts}.${typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8')}`).digest();
        return sig.split(' ').some((part) => {
            const given = Buffer.from(part.includes(',') ? part.split(',')[1] : part, 'base64');
            return given.length === expected.length && timingSafeEqual(given, expected);
        });
    }
}

function safeJson(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return { raw: text };
    }
}
