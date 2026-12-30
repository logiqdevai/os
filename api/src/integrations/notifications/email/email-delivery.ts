import nodemailer, { Transporter } from 'nodemailer';
import { Resend } from 'resend';
import { resolvePublicHost, UnsafeUrlError } from '@/shared/utils/safe-url/safe-url';

/**
 * Email providers an organization connects in Admin → Integrations (category EMAIL): Resend, SendGrid and SMTP.
 * Provider-agnostic sending used by the delivery layer (communications CommProviderService); the verifier uses `verifySmtp`.
 * Secrets arrive decrypted for the duration of the call only: never log or return them.
 */
export type EmailProviderKind = 'RESEND' | 'SENDGRID' | 'SMTP';

export interface EmailConnectionSettings {
    provider: EmailProviderKind;
    secrets: Record<string, string>;
    config: Record<string, string>;
}

export interface OutgoingEmail {
    from: string;
    to: string;
    /** Copied recipients (plain addresses). */
    cc?: string[];
    subject: string;
    html?: string | null;
    text?: string | null;
    reply_to?: string | null;
    headers?: Record<string, string>;
    tags?: { name: string; value: string }[];
}

/** A provider call failed. `permanent` = retrying will not help (bad credentials, rejected sender). */
export class ProviderError extends Error {
    constructor(message: string, readonly permanent = false) {
        super(message);
    }
}

const FROM_RE = /^(?:\s*"?([^"<>]{0,120}?)"?\s*<\s*([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)\s*>|\s*([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+))\s*$/;

/** `hello@agency.com` or `Agency <hello@agency.com>` → parts, or null when the value is not a from address. */
export function parseFromAddress(value: string): { name: string | null; address: string } | null {
    const m = FROM_RE.exec(value ?? '');
    if (!m) return null;
    return m[3] ? { name: null, address: m[3] } : { name: m[1]?.trim() || null, address: m[2] };
}

/** The connection's from address, with `name` as display name when the configured value has none. */
export function formatFrom(configured: string, name?: string | null): string {
    const parsed = parseFromAddress(configured);
    if (!parsed) return configured;
    const display = (parsed.name ?? name ?? '').replace(/["<>\r\n]/g, '').trim();
    return display ? `"${display}" <${parsed.address}>` : parsed.address;
}

export async function deliverEmail(settings: EmailConnectionSettings, mail: OutgoingEmail): Promise<{ provider_message_id: string | null }> {
    if (settings.provider === 'SMTP') return sendSmtp(settings, mail);
    if (settings.provider === 'SENDGRID') return sendSendgrid(settings, mail);
    return sendResend(settings, mail);
}

/** "Test connection" for SMTP: connect and log in, send nothing. */
export async function verifySmtp(secrets: Record<string, string>, config: Record<string, string>): Promise<void> {
    const transport = await smtpTransport(secrets, config);
    try {
        await transport.verify();
    } finally {
        transport.close();
    }
}

async function sendResend({ secrets }: EmailConnectionSettings, mail: OutgoingEmail) {
    if (!secrets.api_key) throw new ProviderError('The Resend connection has no API key. Update it in Admin → Integrations.', true);
    const client = new Resend(secrets.api_key);
    const { data, error } = await client.emails.send({
        from: mail.from,
        to: [mail.to],
        ...(mail.cc?.length ? { cc: mail.cc } : {}),
        subject: mail.subject,
        html: mail.html ?? undefined,
        text: mail.text ?? undefined,
        replyTo: mail.reply_to ?? undefined,
        headers: mail.headers,
        tags: mail.tags,
    } as Parameters<typeof client.emails.send>[0]);
    if (error) {
        const permanent = ['validation_error', 'invalid_from_address', 'invalid_access', 'restricted_api_key', 'missing_api_key', 'invalid_api_key'].includes((error as { name?: string }).name ?? '');
        throw new ProviderError(`Resend: ${error.message}`, permanent);
    }
    return { provider_message_id: data?.id ?? null };
}

/** SendGrid v3 Mail Send. The from address must be a verified sender or on an authenticated domain in SendGrid. */
async function sendSendgrid({ secrets }: EmailConnectionSettings, mail: OutgoingEmail) {
    if (!secrets.api_key) throw new ProviderError('The SendGrid connection has no API key. Update it in Admin → Integrations.', true);
    const from = parseFromAddress(mail.from);
    if (!from) throw new ProviderError(`SendGrid: "${mail.from}" is not a valid from address.`, true);
    const replyTo = mail.reply_to ? parseFromAddress(mail.reply_to) : null;
    const content = [
        ...(mail.text ? [{ type: 'text/plain', value: mail.text }] : []),
        ...(mail.html ? [{ type: 'text/html', value: mail.html }] : []),
    ];
    if (!content.length) content.push({ type: 'text/plain', value: ' ' });
    const body = {
        personalizations: [{ to: [{ email: mail.to }], ...(mail.cc?.length ? { cc: mail.cc.map((email) => ({ email })) } : {}) }],
        from: { email: from.address, ...(from.name ? { name: from.name } : {}) },
        ...(replyTo ? { reply_to: { email: replyTo.address, ...(replyTo.name ? { name: replyTo.name } : {}) } } : {}),
        subject: mail.subject,
        content,
        ...(mail.headers && Object.keys(mail.headers).length ? { headers: mail.headers } : {}),
        ...(mail.tags?.length ? { custom_args: Object.fromEntries(mail.tags.map((t) => [t.name, t.value])) } : {}),
    };
    let res: Response;
    try {
        res = await fetch('https://api.sendgrid.com/v3/mail/send', {
            method: 'POST',
            headers: { Authorization: `Bearer ${secrets.api_key}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(20_000),
        });
    } catch (error) {
        throw new ProviderError(`SendGrid: ${(error as Error).message}`);
    }
    if (res.status === 202 || res.ok) return { provider_message_id: res.headers.get('x-message-id') };
    const detail = await res.json().catch(() => null) as { errors?: { message?: string }[] } | null;
    const message = detail?.errors?.map((e) => e.message).filter(Boolean).join('; ') || `HTTP ${res.status}`;
    // 4xx (bad key, unverified sender, invalid request) does not get better by retrying, except 429 (rate limit).
    throw new ProviderError(`SendGrid: ${message}`, res.status >= 400 && res.status < 500 && res.status !== 429);
}

async function sendSmtp({ secrets, config }: EmailConnectionSettings, mail: OutgoingEmail) {
    let transport: Transporter;
    try {
        transport = await smtpTransport(secrets, config);
    } catch (error) {
        throw new ProviderError(`SMTP: ${(error as Error).message}`, error instanceof UnsafeUrlError || error instanceof ProviderError);
    }
    try {
        const info = await transport.sendMail({
            from: mail.from,
            to: mail.to,
            ...(mail.cc?.length ? { cc: mail.cc } : {}),
            subject: mail.subject,
            html: mail.html ?? undefined,
            text: mail.text ?? undefined,
            replyTo: mail.reply_to ?? undefined,
            headers: mail.headers,
        });
        return { provider_message_id: info.messageId ?? null };
    } catch (error) {
        const e = error as { message?: string; code?: string; responseCode?: number };
        // 5xx replies and failed logins do not get better by retrying; network errors and 4xx do.
        const permanent = e.code === 'EAUTH' || e.code === 'EENVELOPE' || (typeof e.responseCode === 'number' && e.responseCode >= 500);
        throw new ProviderError(`SMTP: ${e.message ?? 'sending failed'}`, permanent);
    } finally {
        transport.close();
    }
}

async function smtpTransport(secrets: Record<string, string>, config: Record<string, string>) {
    const host = (config.host ?? '').trim();
    const port = Number(config.port);
    if (!host || !Number.isInteger(port) || !config.username || !secrets.password) {
        throw new ProviderError('The SMTP connection is missing its host, port, username or password. Update it in Admin → Integrations.', true);
    }
    const security = config.security ?? 'STARTTLS';
    // Connect to the checked IP, keep the hostname for TLS: the organization controls the host (SSRF, DNS rebinding).
    const address = await resolvePublicHost(host);
    return nodemailer.createTransport({
        host: address,
        port,
        secure: security === 'TLS',
        requireTLS: security === 'STARTTLS',
        ignoreTLS: security === 'NONE',
        auth: { user: config.username, pass: secrets.password },
        tls: { servername: host },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 30_000,
    });
}
