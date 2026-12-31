import { addDays, format, isValid, parse, startOfDay, startOfMonth, startOfWeek, subDays } from "date-fns";
import type { DirectoryMember, MessageSearchHas, MessageSearchParams, MyChannel } from "@/features/messaging/interfaces/messaging.interfaces";

/**
 * 12 §30 — the Messages search model shared by the search page and the in-conversation search box: the filters, their
 * URL form (`/messages/search?q=&in=&from=…`), the API parameters, and Slack-style modifiers typed in the box
 * (`from:@ana in:#design has:link is:thread before:2026-12-01 during:week "exact phrase" -word`).
 */
export interface MessageSearchFilters {
    q: string;
    /** Channel / conversation ids. */
    in: string[];
    /** Author membership ids. */
    from: string[];
    /** Mentioned membership ids ("Includes me" = mine). */
    mentions: string[];
    type?: "channels" | "dms";
    has: MessageSearchHas[];
    threads: boolean;
    saved: boolean;
    /** Inclusive days, "YYYY-MM-DD". */
    after?: string;
    before?: string;
    sort: "newest" | "oldest";
}

export const EMPTY_SEARCH: MessageSearchFilters = { q: "", in: [], from: [], mentions: [], has: [], threads: false, saved: false, sort: "newest" };

export const SEARCH_HAS_LABELS: Record<MessageSearchHas, string> = { link: "Has a link", file: "Has a file", reaction: "Has a reaction", pin: "Pinned", record: "Has a shared record" };
const HAS_VALUES = Object.keys(SEARCH_HAS_LABELS) as MessageSearchHas[];
const HAS_ALIASES: Record<string, MessageSearchHas> = { link: "link", links: "link", url: "link", file: "file", files: "file", attachment: "file", attachments: "file", reaction: "reaction", reactions: "reaction", pin: "pin", pinned: "pin", record: "record", records: "record" };

const DAY = "yyyy-MM-dd";
const toDay = (d: Date) => format(d, DAY);
const parseDay = (raw: string) => {
    const d = parse(raw, DAY, new Date());
    return isValid(d) ? d : null;
};

/** Any filter besides text and sort. */
export const hasFilters = (f: MessageSearchFilters) => !!(f.in.length || f.from.length || f.mentions.length || f.type || f.has.length || f.threads || f.saved || f.after || f.before);
/** Enough to ask the server: 2+ characters of text, or a filter. */
export const isSearchable = (f: MessageSearchFilters) => f.q.replace(/["-]/g, "").trim().length >= 2 || hasFilters(f);

const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);

export function filtersFromParams(sp: URLSearchParams): MessageSearchFilters {
    const type = sp.get("type");
    return {
        q: sp.get("q") ?? "",
        in: list(sp.get("in")),
        from: list(sp.get("from")),
        mentions: list(sp.get("mentions")),
        type: type === "channels" || type === "dms" ? type : undefined,
        has: list(sp.get("has")).filter((h): h is MessageSearchHas => HAS_VALUES.includes(h as MessageSearchHas)),
        threads: sp.get("threads") === "1",
        saved: sp.get("saved") === "1",
        after: sp.get("after") ?? undefined,
        before: sp.get("before") ?? undefined,
        sort: sp.get("sort") === "oldest" ? "oldest" : "newest",
    };
}

export function filtersToParams(f: MessageSearchFilters): URLSearchParams {
    const sp = new URLSearchParams();
    if (f.q.trim()) sp.set("q", f.q.trim());
    if (f.in.length) sp.set("in", f.in.join(","));
    if (f.from.length) sp.set("from", f.from.join(","));
    if (f.mentions.length) sp.set("mentions", f.mentions.join(","));
    if (f.type) sp.set("type", f.type);
    if (f.has.length) sp.set("has", f.has.join(","));
    if (f.threads) sp.set("threads", "1");
    if (f.saved) sp.set("saved", "1");
    if (f.after) sp.set("after", f.after);
    if (f.before) sp.set("before", f.before);
    if (f.sort !== "newest") sp.set("sort", f.sort);
    return sp;
}

export const searchUrl = (f: MessageSearchFilters) => {
    const qs = filtersToParams(f).toString();
    return `/messages/search${qs ? `?${qs}` : ""}`;
};

/** API parameters; days become the start of the day (and the start of the next day for `before`) in the local time zone. */
export function filtersToApi(f: MessageSearchFilters, page = 1, limit = 20): MessageSearchParams {
    const after = f.after ? parseDay(f.after) : null;
    const before = f.before ? parseDay(f.before) : null;
    return {
        q: f.q.trim() || undefined,
        channel_ids: f.in,
        from: f.from,
        mentions: f.mentions,
        conversation_type: f.type,
        has: f.has,
        threads_only: f.threads,
        saved: f.saved,
        after: after ? startOfDay(after).toISOString() : undefined,
        before: before ? startOfDay(addDays(before, 1)).toISOString() : undefined,
        sort: f.sort,
        page,
        limit,
    };
}

// ------------------------------------------------------------------------------------------------
// Modifiers typed in the box
// ------------------------------------------------------------------------------------------------

export interface SearchLookups {
    people: DirectoryMember[];
    channels: MyChannel[];
    myMembershipId?: string | null;
}

const norm = (s: string) => s.toLowerCase().replace(/^[@#]/, "").replace(/[\s._-]+/g, "");

function findPerson(raw: string, { people, myMembershipId }: SearchLookups) {
    const key = norm(raw);
    if (key === "me") return myMembershipId ?? null;
    const hit = people.find((p) => norm(p.name) === key || norm(p.email.split("@")[0]) === key)
        ?? people.find((p) => norm(p.name.split(" ")[0]) === key)
        ?? people.find((p) => norm(p.name).startsWith(key));
    return hit?.membership_id ?? null;
}

function findChannel(raw: string, { channels }: SearchLookups) {
    const key = norm(raw);
    const named = (c: MyChannel) => [c.name, c.slug, c.label].filter(Boolean).map((n) => norm(n as string));
    const hit = channels.find((c) => named(c).includes(key)) ?? channels.find((c) => named(c).some((n) => n.startsWith(key)));
    return hit?.id ?? null;
}

function during(word: string): { after: string; before: string } | null {
    const now = new Date();
    switch (word.toLowerCase()) {
        case "today": return { after: toDay(now), before: toDay(now) };
        case "yesterday": return { after: toDay(subDays(now, 1)), before: toDay(subDays(now, 1)) };
        case "week": return { after: toDay(startOfWeek(now, { weekStartsOn: 1 })), before: toDay(now) };
        case "month": return { after: toDay(startOfMonth(now)), before: toDay(now) };
        default: {
            const d = parseDay(word);
            return d ? { after: word, before: word } : null;
        }
    }
}

const MODIFIER = /(^|\s)(from|in|has|is|before|after|on|during|mentions|with):(?:"([^"]+)"|(\S+))/gi;

/**
 * Takes the modifiers out of the text and merges them into the filters. A modifier that names an unknown person or
 * channel, or an unknown value, stays in the text so the person sees it did not apply.
 */
export function applyModifiers(base: MessageSearchFilters, lookups: SearchLookups): MessageSearchFilters {
    const f: MessageSearchFilters = { ...base, in: [...base.in], from: [...base.from], mentions: [...base.mentions], has: [...base.has] };
    const add = (arr: string[], v: string) => { if (!arr.includes(v)) arr.push(v); };
    f.q = base.q.replace(MODIFIER, (whole, lead: string, key: string, quoted: string | undefined, bare: string | undefined) => {
        const value = (quoted ?? bare ?? "").trim();
        const k = key.toLowerCase();
        let ok = true;
        if (k === "from") { const id = findPerson(value, lookups); if (id) add(f.from, id); else ok = false; }
        else if (k === "mentions" || k === "with") { const id = findPerson(value, lookups); if (id) add(f.mentions, id); else ok = false; }
        else if (k === "in") {
            if (value.toLowerCase() === "dms" || value.toLowerCase() === "dm") f.type = "dms";
            else if (value.toLowerCase() === "channels") f.type = "channels";
            else { const id = findChannel(value, lookups); if (id) add(f.in, id); else ok = false; }
        } else if (k === "has") { const h = HAS_ALIASES[value.toLowerCase()]; if (h) { if (!f.has.includes(h)) f.has.push(h); } else ok = false; }
        else if (k === "is") {
            const v = value.toLowerCase();
            if (v === "thread" || v === "threads") f.threads = true;
            else if (v === "saved") f.saved = true;
            else if (v === "pinned") { if (!f.has.includes("pin")) f.has.push("pin"); }
            else if (v === "dm" || v === "dms") f.type = "dms";
            else ok = false;
        } else if (k === "before") { const d = parseDay(value); if (d) f.before = toDay(subDays(d, 1)); else ok = false; }
        else if (k === "after") { const d = parseDay(value); if (d) f.after = toDay(addDays(d, 1)); else ok = false; }
        else if (k === "on" || k === "during") { const r = during(value); if (r) { f.after = r.after; f.before = r.before; } else ok = false; }
        return ok ? lead : whole;
    }).replace(/\s+/g, " ").trim();
    return f;
}

/** The words and "phrases" to highlight (no exclusions, no modifiers) — the server sends the same list as `terms`. */
export function highlightTerms(q: string): string[] {
    const out: string[] = [];
    for (const m of q.replace(MODIFIER, " ").matchAll(/(-?)"([^"]*)"?|(\S+)/g)) {
        if (m[1] === "-" || (m[3]?.startsWith("-") && m[3].length > 1)) continue;
        const t = (m[2] ?? m[3] ?? "").trim();
        if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    }
    return out;
}

/** Client-side match for messages the server cannot search (decrypted on this device), same rules as the server. */
export function matchesText(text: string, q: string): boolean {
    const hay = text.toLowerCase();
    let any = false;
    for (const m of q.matchAll(/(-?)"([^"]*)"?|(\S+)/g)) {
        const negated = m[1] === "-" || (!!m[3] && m[3].startsWith("-") && m[3].length > 1);
        const t = (m[2] ?? (negated ? m[3]!.slice(1) : m[3]) ?? "").trim().toLowerCase();
        if (!t) continue;
        any = true;
        if (negated ? hay.includes(t) : !hay.includes(t)) return false;
    }
    return any;
}
