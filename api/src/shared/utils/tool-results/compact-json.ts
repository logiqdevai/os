/**
 * Tool results as AI models read them: the in-app assistant (21) and external MCP clients. Results are made compact
 * (no indentation, empty values or browser-only keys) and, when still too long, long lists are cut with a note that says
 * how many items were left out, so the JSON stays valid and the model knows to narrow its request.
 */

/** Most characters of one tool result a model sees (about 20k tokens; Claude Code itself warns above 10k and stops at 25k). */
export const MAX_RESULT_CHARS = 80_000;
/**
 * Most items of one list kept in a result, tried in turn until it fits; the model is told how many more there are. A
 * result that fits whole is never cut: reference lists (categories, fields, catalogs) often have no paging to fall back on.
 */
const LIST_CAPS = [Infinity, 100, 50, 25, 20, 15, 10, 5];
/** Most characters of one string value (long bodies, descriptions, HTML). */
const MAX_STRING_CHARS = 8_000;
/** Keys that only matter to the browser (pictures) or that are the same on every record (the caller's organization). */
const DROPPED_KEY = /^(organization_id|avatar_url|.*_photo_url|.*_photo_key|.*_thumbnail_url|.*_image_key|.*_logo_key|logo_url|color|icon|emoji)$/;

export function truncate(text: string, max = MAX_RESULT_CHARS) {
    return text.length > max ? `${text.slice(0, max)}\n…(truncated; ask for fewer records or a narrower filter)` : text;
}

/**
 * JSON without indentation, empty values and browser-only keys; long lists and strings cut with a note. Lists are cut
 * shorter until the result fits, so it stays valid JSON (and its records can be digested later).
 */
export function compactJson(value: unknown): string {
    let text = '';
    for (const maxItems of LIST_CAPS) {
        text = JSON.stringify(prune(value, maxItems) ?? null);
        if (text.length <= MAX_RESULT_CHARS) return text;
    }
    return truncate(text);
}

/** A tool's text result made compact when it is JSON; other text is only truncated. */
export function compactText(text: string): string {
    const trimmed = text.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return truncate(text);
    try {
        return compactJson(JSON.parse(trimmed));
    } catch {
        return truncate(text);
    }
}

function prune(value: unknown, maxItems: number): unknown {
    if (value === null || value === undefined || value === '') return undefined;
    if (typeof value === 'string') return value.length > MAX_STRING_CHARS ? `${value.slice(0, MAX_STRING_CHARS)}…(cut)` : value;
    if (Array.isArray(value)) {
        const items = value.slice(0, maxItems).map((v) => prune(v, maxItems)).filter((v) => v !== undefined);
        if (value.length > maxItems) items.push(`…${value.length - maxItems} more not shown: use a filter, search or the next page`);
        return items.length ? items : undefined;
    }
    if (typeof value === 'object') {
        const out: Record<string, unknown> = {};
        const o = value as Record<string, unknown>;
        for (const [k, v] of Object.entries(o)) {
            if (DROPPED_KEY.test(k)) continue;
            // team_id next to team { id, name }: the embedded record already carries the id.
            if (k.endsWith('_id') && typeof v === 'string' && (o[k.slice(0, -3)] as { id?: unknown } | null)?.id === v) continue;
            const p = prune(v, maxItems);
            if (p !== undefined) out[k] = p;
        }
        return Object.keys(out).length ? out : undefined;
    }
    return value;
}
