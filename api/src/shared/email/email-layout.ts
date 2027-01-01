import { escapeHtml } from '@/shared/utils/html/escape-html.utils';

/**
 * The one HTML layout of every email the system sends: platform email (password reset) and everything an organization
 * sends (invitations, proposals, contracts, signing codes, notifications, digests, reminders, reports, confirmations).
 * Header with the organization logo (or its name), a brand-color accent, the content, one call-to-action button in the
 * brand color and a footer with the organization's details. Each email keeps its own content function; it builds an
 * `EmailContent` and calls `renderEmail(branding, locale, content, cta)`.
 *
 * Email clients ignore classes, theme tokens and most CSS: everything is inline and table-based (Outlook), 600 px wide,
 * fluid below that. Colors are the organization's brand colors on a neutral light card; clients with dark mode that
 * honor `prefers-color-scheme` get the dark variant from the <style> block.
 */

/** Branding of the sender (01 §15 organization branding, §120 branch override, or the platform's). */
export interface EmailBranding {
    /** Name shown in the header (when there is no logo) and in the footer. */
    name: string;
    /** Public URL of the light logo (PNG/JPEG/WebP). Null → the name is shown as a wordmark. */
    logo_url: string | null;
    /** `#rrggbb`: button and accent bar. */
    primary_color: string;
    /** `#rrggbb`: links. Falls back to the primary color. */
    accent_color: string | null;
    /** Footer line (Organization branding `email_footer`, else legal name · address · contact). */
    footer: string | null;
    /** Organization website, linked in the footer. */
    website: string | null;
}

export interface EmailItem {
    title: string;
    body?: string | null;
    url?: string | null;
    when?: string | null;
}

/** What an email says. All strings are plain text (escaped here); line breaks are kept. */
export interface EmailContent {
    /** Hidden preview line shown by inbox lists next to the subject. */
    preheader?: string | null;
    heading?: string | null;
    /** Body paragraphs, in order. */
    paragraphs: (string | null | undefined | false)[];
    /**
     * Ready HTML placed after the paragraphs, NOT escaped: only for content that is already HTML by design (a
     * Communication Center template body with "use branded layout"). Never put user or customer text here.
     */
    html?: string | null;
    /** A personal message (invitation note, comment) shown as a quote under the paragraphs. */
    quote?: string | null;
    /** Highlighted value such as a one-time code. */
    code?: string | null;
    /** Compact list (digest items, report rows). */
    items?: EmailItem[];
    /** Small print under the button (expiry, "ignore this email if …"). */
    note?: string | null;
    /** Why the recipient gets this email (notification settings, subscription). */
    reason?: string | null;
}

export interface EmailCta {
    label: string;
    url: string;
}

const DEFAULT_PRIMARY = '#111827';
/** Used for platform email that belongs to no organization (password reset). */
export const PLATFORM_EMAIL_BRANDING: EmailBranding = {
    name: 'LogiqDev OS',
    logo_url: null,
    primary_color: '#2563eb',
    accent_color: '#2563eb',
    footer: 'LogiqDev · os.logiqdev.com',
    website: 'https://os.logiqdev.com',
};

/** Fixed layout wording in the email's language. Add a language: copy `en` and translate. */
const LAYOUT_LABELS: Record<string, { link_fallback: string; sent_by: string }> = {
    en: { link_fallback: 'If the button does not work, copy this link into your browser:', sent_by: 'Sent by {name}' },
    el: { link_fallback: 'Αν το κουμπί δεν λειτουργεί, αντιγράψτε αυτόν τον σύνδεσμο στον browser σας:', sent_by: 'Από {name}' },
    de: { link_fallback: 'Falls die Schaltfläche nicht funktioniert, kopieren Sie diesen Link in Ihren Browser:', sent_by: 'Gesendet von {name}' },
    fr: { link_fallback: 'Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :', sent_by: 'Envoyé par {name}' },
    es: { link_fallback: 'Si el botón no funciona, copie este enlace en su navegador:', sent_by: 'Enviado por {name}' },
    it: { link_fallback: 'Se il pulsante non funziona, copia questo link nel browser:', sent_by: 'Inviato da {name}' },
    pt: { link_fallback: 'Se o botão não funcionar, copie este link para o seu navegador:', sent_by: 'Enviado por {name}' },
    nl: { link_fallback: 'Werkt de knop niet? Kopieer deze link in uw browser:', sent_by: 'Verzonden door {name}' },
};

/** Base language of a locale ("el-GR" → "el"); unknown → "en". */
export function emailLanguage(locale: string | null | undefined): string {
    const base = (locale ?? 'en').toLowerCase().split(/[-_]/)[0];
    return LAYOUT_LABELS[base] ? base : 'en';
}

const HEX = /^#[0-9a-f]{6}$/i;
export const isHexColor = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);

/** White or near-black text, whichever reads better on `hex` (WCAG relative luminance). */
function textOn(hex: string): string {
    const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // Contrast against white vs. #111827 (relative luminance ≈ 0.0093).
    return 1.05 / (l + 0.05) >= (l + 0.05) / 0.0593 ? '#ffffff' : '#111827';
}

const esc = (s: string) => escapeHtml(s);
const lines = (s: string) => esc(s).replace(/\r?\n/g, '<br>');
const safeUrl = (url: string) => (/^(https?:|mailto:)/i.test(url.trim()) ? url.trim() : '#');
const FONT = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`;

/** The email as HTML and as plain text (multipart alternative). */
export function renderEmail(branding: EmailBranding, locale: string | null | undefined, content: EmailContent, cta?: EmailCta | null): { html: string; text: string } {
    const lang = emailLanguage(locale);
    const l = LAYOUT_LABELS[lang];
    const primary = isHexColor(branding.primary_color) ? branding.primary_color : DEFAULT_PRIMARY;
    const link = isHexColor(branding.accent_color) ? branding.accent_color : primary;
    const onPrimary = textOn(primary);
    const paragraphs = content.paragraphs.filter((p): p is string => typeof p === 'string' && p.trim().length > 0);
    const ctaUrl = cta ? safeUrl(cta.url) : null;

    const header = branding.logo_url
        ? `<img src="${esc(branding.logo_url)}" alt="${esc(branding.name)}" height="36" style="display:block;height:36px;max-height:36px;width:auto;max-width:220px;border:0;outline:none;text-decoration:none">`
        : `<span style="font-size:18px;font-weight:700;letter-spacing:-0.01em;color:#111827" class="lq-fg">${esc(branding.name)}</span>`;

    const body = [
        content.heading ? `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:700;color:#111827" class="lq-fg">${lines(content.heading)}</h1>` : '',
        ...paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151" class="lq-body">${lines(p)}</p>`),
        content.html ? `<div style="font-size:15px;line-height:1.6;color:#374151" class="lq-body">${content.html}</div>` : '',
        content.quote ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px"><tr><td style="border-left:3px solid ${primary};padding:10px 14px;background:#f9fafb;font-size:14px;line-height:1.6;color:#374151;border-radius:0 6px 6px 0" class="lq-soft lq-body">${lines(content.quote)}</td></tr></table>` : '',
        content.code ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="padding:14px 22px;background:#f3f4f6;border-radius:8px;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:28px;font-weight:700;letter-spacing:0.3em;color:#111827" class="lq-soft lq-fg">${esc(content.code)}</td></tr></table>` : '',
        content.items?.length
            ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px;border-collapse:collapse">${content.items.map((i) => `<tr><td style="padding:12px 0;border-top:1px solid #e5e7eb" class="lq-line"><div style="font-size:14px;font-weight:600;line-height:1.4;color:#111827" class="lq-fg">${i.url ? `<a href="${esc(safeUrl(i.url))}" style="color:#111827;text-decoration:none" class="lq-fg">${esc(i.title)}</a>` : esc(i.title)}</div>${i.body ? `<div style="margin-top:2px;font-size:14px;line-height:1.5;color:#4b5563" class="lq-body">${lines(i.body)}</div>` : ''}${i.when ? `<div style="margin-top:4px;font-size:12px;color:#9ca3af">${esc(i.when)}</div>` : ''}</td></tr>`).join('')}</table>`
            : '',
        cta && ctaUrl
            ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 8px"><tr><td style="border-radius:8px;background:${primary}" bgcolor="${primary}"><a href="${esc(ctaUrl)}" style="display:inline-block;padding:12px 24px;font-size:15px;font-weight:600;line-height:1.2;color:${onPrimary};text-decoration:none;border-radius:8px">${esc(cta.label)}</a></td></tr></table>`
              + `<p style="margin:12px 0 0;font-size:12px;line-height:1.5;color:#6b7280" class="lq-muted">${esc(l.link_fallback)}<br><a href="${esc(ctaUrl)}" style="color:${link};word-break:break-all">${esc(ctaUrl)}</a></p>`
            : '',
        content.note ? `<p style="margin:18px 0 0;font-size:13px;line-height:1.55;color:#6b7280" class="lq-muted">${lines(content.note)}</p>` : '',
    ].join('');

    const footer = [
        `<div style="font-weight:600;color:#4b5563" class="lq-body">${esc(l.sent_by.replace('{name}', branding.name))}</div>`,
        branding.footer ? `<div style="margin-top:4px">${lines(branding.footer)}</div>` : '',
        branding.website ? `<div style="margin-top:4px"><a href="${esc(safeUrl(branding.website))}" style="color:#6b7280;text-decoration:underline" class="lq-muted">${esc(branding.website.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a></div>` : '',
        content.reason ? `<div style="margin-top:12px">${lines(content.reason)}</div>` : '',
    ].join('');

    const preheader = content.preheader ?? paragraphs[0] ?? '';
    const html = `<!DOCTYPE html>
<html lang="${lang}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(content.heading ?? branding.name)}</title>
<style>
body{margin:0;padding:0;width:100%!important;-webkit-text-size-adjust:100%}
@media (max-width:620px){.lq-card{padding:24px 20px!important}.lq-outer{padding:12px 8px!important}}
@media (prefers-color-scheme:dark){
.lq-bg{background:#0b0d12!important}.lq-card{background:#161a22!important;border-left-color:#262b36!important;border-right-color:#262b36!important;border-bottom-color:#262b36!important}
.lq-fg{color:#f3f4f6!important}.lq-body{color:#d1d5db!important}.lq-muted{color:#9ca3af!important}
.lq-soft{background:#1f2430!important}.lq-line{border-color:#262b36!important}
}
</style>
</head>
<body style="margin:0;padding:0;background:#f3f4f6" class="lq-bg">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(preheader.slice(0, 180))}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6" class="lq-bg">
<tr><td align="center" style="padding:32px 16px" class="lq-outer">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;font-family:${FONT}">
<tr><td style="padding:0 4px 16px">${header}</td></tr>
<tr><td style="background:#ffffff;border:1px solid #e5e7eb;border-top:4px solid ${primary};border-radius:12px;padding:32px 36px" class="lq-card">${body}</td></tr>
<tr><td style="padding:20px 4px 0;font-size:12px;line-height:1.6;color:#6b7280" class="lq-muted">${footer}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

    const text = [
        content.heading ?? '',
        ...paragraphs,
        content.quote ? content.quote.split('\n').map((q) => `> ${q}`).join('\n') : '',
        content.code ?? '',
        ...(content.items ?? []).map((i) => `- ${i.title}${i.body ? `: ${i.body}` : ''}${i.url ? `\n  ${i.url}` : ''}`),
        cta && ctaUrl ? `${cta.label}: ${ctaUrl}` : '',
        content.note ?? '',
        `--\n${l.sent_by.replace('{name}', branding.name)}${branding.footer ? `\n${branding.footer}` : ''}${branding.website ? `\n${branding.website}` : ''}`,
        content.reason ?? '',
    ].filter(Boolean).join('\n\n');

    return { html, text };
}
