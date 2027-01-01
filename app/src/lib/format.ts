import { format, formatDistanceToNowStrict, isValid, parseISO } from "date-fns";
import { countryName } from "@/lib/locale-codes.utils";

const toDate = (value: string | Date | null | undefined): Date | null => {
    if (!value) return null;
    const d = typeof value === "string" ? parseISO(value) : value;
    return isValid(d) ? d : null;
};

export const formatDate = (value: string | Date | null | undefined, pattern = "d MMM yyyy") => {
    const d = toDate(value);
    return d ? format(d, pattern) : "—";
};

export const formatDateTime = (value: string | Date | null | undefined) => formatDate(value, "d MMM yyyy, HH:mm");

/**
 * Date (and time) in a document's language, e.g. on public pages that follow the proposal or contract language
 * ("el" → "1 Ιαν 2027"). Staff screens use `formatDate`.
 */
export const formatDateIn = (value: string | Date | null | undefined, language: string, opts: { time?: boolean } = {}) => {
    const d = toDate(value);
    if (!d) return "—";
    try {
        return new Intl.DateTimeFormat(language, { day: "numeric", month: "short", year: "numeric", ...(opts.time && { hour: "2-digit", minute: "2-digit" }) }).format(d);
    } catch {
        return opts.time ? formatDateTime(d) : formatDate(d);
    }
};

export const formatRelative = (value: string | Date | null | undefined) => {
    const d = toDate(value);
    return d ? `${formatDistanceToNowStrict(d)} ago` : "—";
};

/** Money from a decimal string/number or integer cents (`cents: true`); `locale` for pages in a document's language. */
export const formatMoney = (amount: number | string | null | undefined, currency = "EUR", opts: { cents?: boolean; compact?: boolean; locale?: string } = {}) => {
    if (amount === null || amount === undefined || amount === "") return "—";
    let n = typeof amount === "string" ? Number(amount) : amount;
    if (Number.isNaN(n)) return "—";
    if (opts.cents) n = n / 100;
    try {
        return new Intl.NumberFormat(opts.locale, { style: "currency", currency, notation: opts.compact ? "compact" : "standard", maximumFractionDigits: opts.compact ? 1 : 2 }).format(n);
    } catch {
        return `${n.toFixed(2)} ${currency}`;
    }
};

export const formatNumber = (n: number | string | null | undefined, digits = 0) => {
    if (n === null || n === undefined || n === "") return "—";
    const v = typeof n === "string" ? Number(n) : n;
    return Number.isNaN(v) ? "—" : new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(v);
};

/** "1 open deal" / "3 open deals" (pass `plural` for irregular words). */
export const formatCount = (n: number, singular: string, plural = `${singular}s`) => `${formatNumber(n)} ${n === 1 ? singular : plural}`;
export const formatPercent = (n: number | null | undefined, digits = 0) => (n === null || n === undefined ? "—" : `${n.toFixed(digits)}%`);

/** Minutes → "3h 20m". */
export const formatMinutes = (minutes: number | null | undefined) => {
    if (!minutes) return "0h";
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
};

export const initials = (name: string | null | undefined) =>
    (name ?? "?")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join("") || "?";

export const personName = (p: { display_name?: string | null; first_name?: string | null; last_name?: string | null; email?: string | null } | null | undefined) =>
    p ? p.display_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || p.email || "Unknown" : "Unknown";

/** Postal address lines on one line: "Line 1, Line 2, 1010 City, Region, Country" (country code shown by name). */
export const formatAddress = (a: { line1?: string | null; line2?: string | null; postal_code?: string | null; city?: string | null; region?: string | null; country?: string | null } | null | undefined) =>
    a ? [a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(" "), a.region, a.country ? countryName(a.country) : null].filter(Boolean).join(", ") : "";

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
