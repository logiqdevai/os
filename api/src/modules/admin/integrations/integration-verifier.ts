import { IntegrationProvider } from 'generated/prisma';
import { safeFetch, UnsafeUrlError } from '@/shared/utils/safe-url/safe-url';
import { ProviderError, verifySmtp } from '@/integrations/notifications/email/email-delivery';

export interface VerifyResult {
    ok: boolean;
    /** `null` = this provider cannot be verified automatically; the connection stays PENDING. */
    verified: boolean | null;
    error?: string;
    capabilities?: Record<string, unknown>;
}

const TIMEOUT_MS = 8000;

/** Provider URLs can come from the organization's config (OpenAI base URL), so every call goes through safeFetch (SSRF). */
async function call(url: string, init: { headers?: Record<string, string> }): Promise<{ status: number; body: any }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
        const res = await safeFetch(url, { ...init, signal: controller.signal });
        let body: any = null;
        try {
            body = await res.json();
        } catch {
            body = null;
        }
        return { status: res.status, body };
    } finally {
        clearTimeout(timer);
    }
}

const failed = (status: number, body: any): VerifyResult => ({
    ok: false,
    verified: false,
    error: (body?.error?.message ?? body?.message ?? body?.error ?? `Provider answered ${status}`).toString().slice(0, 300),
});

/**
 * "Test connection" (integration-providers.ts `verify`): one cheap, read-only request per provider that proves
 * the credentials work. Secrets live only in memory for the duration of the call and are never logged.
 */
export async function verifyIntegration(provider: IntegrationProvider, secrets: Record<string, string>, config: Record<string, unknown>): Promise<VerifyResult> {
    try {
        switch (provider) {
            case 'OPENAI': {
                const base = String(config.base_url || 'https://api.openai.com/v1').replace(/\/$/, '');
                const headers: Record<string, string> = { Authorization: `Bearer ${secrets.api_key}` };
                if (config.organization_id) headers['OpenAI-Organization'] = String(config.organization_id);
                if (config.project_id) headers['OpenAI-Project'] = String(config.project_id);
                const { status, body } = await call(`${base}/models`, { headers });
                if (status !== 200) return failed(status, body);
                return { ok: true, verified: true, capabilities: { models: (body?.data ?? []).slice(0, 50).map((m: { id: string }) => m.id) } };
            }
            case 'ANTHROPIC': {
                const { status, body } = await call('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': secrets.api_key, 'anthropic-version': '2023-06-01' } });
                if (status !== 200) return failed(status, body);
                return { ok: true, verified: true, capabilities: { models: (body?.data ?? []).slice(0, 50).map((m: { id: string }) => m.id) } };
            }
            case 'TYPESAFE': {
                const { status, body } = await call('https://api.typesafe.ai/v1/models', { headers: { Authorization: `Bearer ${secrets.api_key}` } });
                if (status !== 200) return failed(status, body);
                const list: unknown[] = Array.isArray(body?.data) ? body.data : Array.isArray(body?.models) ? body.models : Array.isArray(body) ? body : [];
                const models = list.map((m) => (typeof m === 'string' ? m : (m as { id?: string; name?: string })?.id ?? (m as { name?: string })?.name)).filter(Boolean).slice(0, 50);
                return { ok: true, verified: true, capabilities: { models } };
            }
            case 'RESEND': {
                const { status, body } = await call('https://api.resend.com/domains', { headers: { Authorization: `Bearer ${secrets.api_key}` } });
                // A "sending access" key (the recommended least-privilege key) is refused here but can send mail: it is valid.
                if (status === 401 && body?.name === 'restricted_api_key') {
                    return { ok: true, verified: true, capabilities: { send_only: true, domains: null } };
                }
                if (status !== 200) return failed(status, body);
                return { ok: true, verified: true, capabilities: { domains: (body?.data ?? []).map((d: { name: string; status: string }) => ({ name: d.name, status: d.status })) } };
            }
            case 'SENDGRID': {
                // Any valid key can read its own scopes; a key without mail.send cannot send replies.
                const { status, body } = await call('https://api.sendgrid.com/v3/scopes', { headers: { Authorization: `Bearer ${secrets.api_key}` } });
                if (status !== 200) return failed(status, body);
                const scopes: string[] = Array.isArray(body?.scopes) ? body.scopes : [];
                if (!scopes.includes('mail.send')) return { ok: false, verified: false, error: 'This SendGrid API key cannot send email. Create a key with Mail Send access.' };
                return { ok: true, verified: true, capabilities: { mail_send: true } };
            }
            case 'SMTP': {
                // Connect and log in (EHLO + AUTH); nothing is sent.
                await verifySmtp(secrets, config as Record<string, string>);
                return { ok: true, verified: true, capabilities: { host: String(config.host), port: Number(config.port), security: String(config.security ?? 'STARTTLS') } };
            }
            case 'STRIPE': {
                const { status, body } = await call('https://api.stripe.com/v1/account', { headers: { Authorization: `Bearer ${secrets.secret_key}` } });
                if (status !== 200) return failed(status, body);
                return { ok: true, verified: true, capabilities: { account_id: body?.id, account_name: body?.settings?.dashboard?.display_name ?? body?.business_profile?.name ?? null, country: body?.country, livemode: !String(secrets.secret_key).startsWith('sk_test_') } };
            }
            case 'TWILIO': {
                const auth = Buffer.from(`${secrets.account_sid}:${secrets.auth_token}`).toString('base64');
                const { status, body } = await call(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(secrets.account_sid)}.json`, { headers: { Authorization: `Basic ${auth}` } });
                if (status !== 200) return failed(status, body);
                return { ok: true, verified: true, capabilities: { account_name: body?.friendly_name, status: body?.status } };
            }
            case 'FIGMA': {
                const { status, body } = await call('https://api.figma.com/v1/me', { headers: { 'X-Figma-Token': secrets.access_token } });
                if (status !== 200) return failed(status, body);
                return { ok: true, verified: true, capabilities: { handle: body?.handle ?? null } };
            }
            default:
                return { ok: true, verified: null };
        }
    } catch (error) {
        if (error instanceof UnsafeUrlError || error instanceof ProviderError) return { ok: false, verified: false, error: error.message };
        const aborted = (error as Error).name === 'AbortError';
        return { ok: false, verified: false, error: aborted ? 'The provider did not answer in time' : `Could not reach the provider: ${(error as Error).message}`.slice(0, 300) };
    }
}
