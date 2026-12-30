import { createHash, createHmac, timingSafeEqual } from 'crypto';

/**
 * Email threading helpers for 13 Support EMAIL channels.
 * Outbound replies carry two independent thread markers so inbound replies find their conversation:
 * 1. our own `Message-ID` (stored in SupportMessage.external_message_id) → matched against In-Reply-To / References,
 * 2. a `[#<token>]` tag in the subject.
 * Reply-To stays the plain channel address (forwarding aliases reject `support+tag@`); a `+r<token>` recipient is still
 * recognised on inbound mail, for mail servers that deliver plus-addresses.
 * The reply token = conversation id (hex, no dashes) + 10 hex chars of an HMAC, so it cannot be guessed or forged.
 */
function key(secret: string) {
    return createHash('sha256').update(`logiqdev:support-reply:v1:${secret}`).digest();
}

export function replyToken(conversationId: string, secret: string) {
    const hex = conversationId.replace(/-/g, '').toLowerCase();
    return `${hex}${createHmac('sha256', key(secret)).update(hex).digest('hex').slice(0, 10)}`;
}

/** Conversation id of a valid reply token, or null. */
export function parseReplyToken(token: string, secret: string): string | null {
    const t = token.toLowerCase();
    if (!/^[0-9a-f]{42}$/.test(t)) return null;
    const hex = t.slice(0, 32);
    const expected = replyToken(hex, secret);
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(t))) return null;
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Every token candidate in recipient addresses (`local+r<token>@…`) and the subject (`[#<token>]`). */
export function tokenCandidates(addresses: string[], subject: string | null | undefined): string[] {
    const out: string[] = [];
    for (const a of addresses) for (const m of a.matchAll(/\+r([0-9a-f]{42})@/gi)) out.push(m[1]);
    for (const m of (subject ?? '').matchAll(/\[#([0-9a-f]{42})\]/gi)) out.push(m[1]);
    return out;
}

/** Same mailbox, ignoring case, display names and a `+tag` (so `support+r123@x.com` matches `support@x.com`). */
export function sameMailbox(a: string, b: string) {
    const norm = (v: string) => {
        const [local, domain] = (parseAddress(v).email ?? '').split('@');
        return local && domain ? `${local.split('+')[0]}@${domain}` : '';
    };
    const x = norm(a);
    return !!x && x === norm(b);
}

/** Inbound relays that forward mail to us (never a person to copy on replies). */
const RELAY_DOMAINS = /(^|\.)(resend\.app|resend\.dev|sendgrid\.net|parse\.sendgrid\.net)$/i;

/**
 * People to keep on a thread: the email's To and Cc plus the sender, minus our own channel addresses (with any `+tag`),
 * inbound relays and the conversation's customer. Lower-case, unique, at most `limit`.
 */
export function threadCc(addresses: (string | null | undefined)[], exclude: (string | null | undefined)[], limit = 20): string[] {
    const out: string[] = [];
    for (const raw of addresses) {
        const email = parseAddress(raw).email;
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || RELAY_DOMAINS.test(email.split('@')[1])) continue;
        if (exclude.some((x) => x && sameMailbox(x, email)) || out.includes(email)) continue;
        out.push(email);
        if (out.length >= limit) break;
    }
    return out;
}

/** Recipient addresses from headers that keep the original address when mail is forwarded (To, Cc, Delivered-To, X-Original-To…). */
export function recipientHeaders(headers: unknown): string[] {
    const NAMES = new Set(['to', 'cc', 'delivered-to', 'x-original-to', 'x-forwarded-to', 'x-forwarded-for', 'envelope-to', 'x-envelope-to', 'resent-to']);
    const pairs: [string, unknown][] = Array.isArray(headers)
        ? headers.map((h) => [String((h as { name?: unknown })?.name ?? ''), (h as { value?: unknown })?.value])
        : Object.entries((headers ?? {}) as Record<string, unknown>);
    return pairs
        .filter(([name]) => NAMES.has(name.toLowerCase()))
        .flatMap(([, v]) => (Array.isArray(v) ? v : [v]))
        .filter((v): v is string => typeof v === 'string')
        .flatMap((v) => v.match(/[^\s<>,;"']+@[^\s<>,;"']+/g) ?? []);
}

export const domainOf = (address: string | null | undefined) => address?.split('@')[1]?.toLowerCase() || 'support.local';

/** `<a@b> <c@d>` / `a@b` → ['<a@b>', '<c@d>'] (angle brackets normalized). */
export function messageIds(value: string | string[] | null | undefined): string[] {
    const raw = Array.isArray(value) ? value.join(' ') : value ?? '';
    const ids = raw.match(/<[^<>\s]+>/g) ?? [];
    if (!ids.length && raw.trim() && !/\s/.test(raw.trim())) return [`<${raw.trim().replace(/^<|>$/g, '')}>`];
    return ids;
}

/** Plain address out of `Name <a@b>` / `a@b`, lower-cased. */
export function parseAddress(value: string | null | undefined): { email: string | null; name: string | null } {
    if (!value) return { email: null, name: null };
    const m = value.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
    if (m) return { email: m[2].trim().toLowerCase(), name: m[1].trim() || null };
    return { email: value.trim().toLowerCase(), name: null };
}

/** Drop the quoted history of a reply ("On … wrote:", "-----Original Message-----", "> " lines) — agents see the new text only. */
export function stripQuotedReply(text: string): string {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    const out: string[] = [];
    for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (/^-{2,}\s*Original Message\s*-{2,}/i.test(l) || /^_{5,}$/.test(l.trim())) break;
        if (/^On .{4,200}wrote:\s*$/i.test(l.trim()) || (/^On .{4,200}$/i.test(l.trim()) && /wrote:\s*$/i.test(lines[i + 1] ?? ''))) break;
        if (/^>/.test(l)) continue;
        out.push(l);
    }
    const result = out.join('\n').trim();
    return result || text.trim();
}

/** Very small HTML → text for inbound HTML-only mails. */
export function htmlToPlain(html: string): string {
    return html
        .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

/** Plain text reply → minimal safe HTML (escaped, paragraphs and line breaks). */
export function textToHtml(text: string): string {
    const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return esc.split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px">${p.replace(/\n/g, '<br/>')}</p>`).join('');
}

/** True when a value is HTML (has at least one tag) rather than plain text. */
export const looksLikeHtml = (value: string) => /<([a-z][a-z0-9]*)\b[^>]*>/i.test(value);

/**
 * An email reply body with the inbox signature appended. The signature may be plain text or HTML (links, images, inline
 * styles from a signature generator); scripts, iframes and inline event handlers are removed from HTML ones.
 */
export function withSignature(body: string, signature: string | null | undefined): { text: string; html: string } {
    const sig = signature?.trim();
    if (!sig) return { text: body, html: textToHtml(body) };
    if (!looksLikeHtml(sig)) {
        const text = `${body}\n\n${sig}`;
        return { text, html: textToHtml(text) };
    }
    const safe = sig
        .replace(/<(script|iframe|object|embed|form)\b[\s\S]*?<\/\1\s*>/gi, '')
        .replace(/<(script|iframe|object|embed|form|meta|link|base)\b[^>]*>/gi, '')
        .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
        .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
    return { text: `${body}\n\n${htmlToPlain(safe).trim()}`, html: `${textToHtml(body)}<div class="signature" style="margin-top:16px">${safe}</div>` };
}

/** HMAC signature of the generic inbound format: header `X-Logiq-Signature: t=<unix>,v1=<hex sha256(secret, "<t>.<raw body>")>`. */
export function verifyGenericSignature(secret: string, header: string | undefined, rawBody: string, toleranceSec = 300): boolean {
    if (!header) return false;
    const parts = Object.fromEntries(header.split(',').map((p) => p.trim().split('=') as [string, string]));
    const t = Number(parts.t);
    if (!t || Math.abs(Date.now() / 1000 - t) > toleranceSec || !parts.v1) return false;
    const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
    return expected.length === parts.v1.length && timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
}

/** Svix signature (Resend webhooks): `svix-signature: v1,<base64 hmac>` over "<id>.<timestamp>.<body>" with the base64 part of `whsec_…`. */
export function verifySvixSignature(secret: string, headers: { id?: string; timestamp?: string; signature?: string }, rawBody: string, toleranceSec = 300): boolean {
    if (!headers.id || !headers.timestamp || !headers.signature) return false;
    const ts = Number(headers.timestamp);
    if (!ts || Math.abs(Date.now() / 1000 - ts) > toleranceSec) return false;
    const keyBytes = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
    const expected = createHmac('sha256', keyBytes).update(`${headers.id}.${headers.timestamp}.${rawBody}`).digest('base64');
    return headers.signature.split(' ').some((sig) => {
        const value = sig.split(',')[1] ?? '';
        return value.length === expected.length && timingSafeEqual(Buffer.from(value), Buffer.from(expected));
    });
}

/**
 * Raw header block ("Name: value" lines, folded continuations) → lower-cased name → value. Repeated headers are joined with ", "
 * so recipient headers keep every address. Used for SendGrid Inbound Parse, which posts the headers as one text field.
 */
export function parseHeaderBlock(block: string | null | undefined): Record<string, string> {
    const out: Record<string, string> = {};
    const lines = (block ?? '').replace(/\r\n/g, '\n').replace(/\n[ \t]+/g, ' ').split('\n');
    for (const line of lines) {
        const i = line.indexOf(':');
        if (i <= 0) continue;
        const name = line.slice(0, i).trim().toLowerCase();
        const value = line.slice(i + 1).trim();
        out[name] = out[name] ? `${out[name]}, ${value}` : value;
    }
    return out;
}

/** Constant-time comparison of a URL token with the expected secret. */
export function sameToken(expected: string, given: string | null | undefined): boolean {
    if (!given) return false;
    const a = Buffer.from(expected);
    const b = Buffer.from(given);
    return a.length === b.length && timingSafeEqual(a, b);
}
