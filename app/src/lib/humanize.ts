/** Words that stay upper case when a key is turned into a label ("ai_review_run" → "AI review run"). */
const ACRONYMS = new Set([
    "ai", "api", "b2b", "bcc", "cc", "crm", "csat", "csv", "dkim", "dmarc", "dns", "eta", "hr", "iban", "ics", "id", "ip", "jwt", "kpi",
    "mcp", "mfa", "nda", "nps", "oidc", "otp", "pdf", "pto", "qr", "raid", "roi", "saml", "scim", "sla", "sms", "sow", "spf", "sso",
    "totp", "url", "utm", "vat", "vip", "2fa",
]);

const words = (s: string) => s.split(/[_\s-]+/).filter(Boolean).map((w) => w.toLowerCase());

const sentence = (parts: string[]) =>
    parts
        .map((w, i) => (ACRONYMS.has(w) ? w.toUpperCase() : i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
        .join(" ");

/** True for machine keys: `snake_case`, `dotted.keys` or `SCREAMING` enum values (4+ letters, so "EUR" / "GR" stay). */
export function isMachineKey(value: string): boolean {
    return /^[A-Za-z0-9]+([._-][A-Za-z0-9]+)+$/.test(value) || /^[A-Z][A-Z0-9]{3,}$/.test(value);
}

/**
 * Readable label for an enum value or key that has no catalog label (fallback only — real labels live in
 * `config/constants/dropdowns/**`). "IN_PROGRESS" → "In progress", "ai_finding_accepted" → "AI finding accepted".
 * Free text that is not a machine key is returned unchanged.
 */
export function humanizeKey(value: string | null | undefined): string {
    if (!value) return "";
    if (!isMachineKey(value)) return value;
    if (value.includes(".")) return humanizeEventKey(value);
    return sentence(words(value));
}

/**
 * Readable label for an event / audit type key: "contract.ai_finding_accepted" → "Contract AI finding accepted",
 * "crm.deal.stage_changed" → "Deal stage changed" (a leading module segment of 3+ part keys is dropped).
 */
export function humanizeEventKey(key: string | null | undefined): string {
    if (!key) return "";
    const segments = key.split(".").filter(Boolean);
    const kept = segments.length >= 3 ? segments.slice(1) : segments;
    return sentence(kept.flatMap(words));
}
