/**
 * Tool results as the assistant's model sees them (21). Every token of a result is paid again on each later step of the
 * chat, so results are made compact before the model reads them, and results of earlier turns are cut down to a digest
 * (ids and names) once the user sends a new message.
 */

/** Most characters of one tool result the model sees. */
export const MAX_RESULT_CHARS = 20_000;
/**
 * Most items of one list kept in a result, tried in turn until it fits; the model is told how many more there are. A
 * result that fits whole is never cut: reference lists (categories, fields, catalogs) often have no paging to fall back on.
 */
const LIST_CAPS = [Infinity, 100, 50, 25, 20, 15, 10, 5];
/** Most characters of one string value (long bodies, descriptions, HTML). */
const MAX_STRING_CHARS = 2_000;
/** Keys that only matter to the browser (pictures) or that are the same on every record (the caller's organization). */
const DROPPED_KEY = /^(organization_id|avatar_url|.*_photo_url|.*_photo_key|.*_thumbnail_url|.*_image_key|.*_logo_key|logo_url|color|icon|emoji)$/;
/** A result shorter than this stays in the history as it is. */
const KEEP_IN_HISTORY_CHARS = 600;
/** Fields that name a record, in order of preference. */
const LABEL_KEYS = ['identifier', 'reference', 'number', 'name', 'display_name', 'title', 'label', 'subject', 'question', 'email'];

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

/**
 * What an earlier turn's tool result becomes in the history: short results stay; long ones keep the ids and names of the
 * records they held (enough for "assign it to Kim" or "open the second one"), and the model can run the tool again for
 * details. Deterministic, so once cut the history stays a stable prefix (prompt cache).
 */
export function digestResult(name: string, input: Record<string, unknown>, result: string | undefined): string | undefined {
    if (!result || result.length <= KEEP_IN_HISTORY_CHARS) return result;
    const what = name === 'run_tool' ? `${String(input.name ?? 'tool')} ${JSON.stringify(input.arguments ?? {})}` : `${name} ${JSON.stringify(input)}`;
    const head = `[Result of an earlier step (${what}), shortened to save space. Run it again if you need more than this.]`;
    if (name === 'read_guide_article' || name === 'find_tools') return head;
    try {
        const records = mainRecords(JSON.parse(result)).map(recordLabel).filter((r): r is string => !!r);
        if (records.length) return `${head}\nRecords: ${records.slice(0, 40).join('; ')}${records.length > 40 ? '; …' : ''}`;
    } catch {
        // Not JSON: keep its start.
    }
    return `${head}\n${result.slice(0, 300)}…`;
}

/** The records a result is about: a list (the root, or its first list of records such as `items`), or one record. */
function mainRecords(value: unknown): Record<string, unknown>[] {
    const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as Record<string, unknown>).id === 'string';
    if (Array.isArray(value)) return value.filter(isRecord);
    if (!value || typeof value !== 'object') return [];
    const list = Object.values(value as Record<string, unknown>).find((v) => Array.isArray(v) && v.some(isRecord)) as unknown[] | undefined;
    if (list) return list.filter(isRecord);
    return isRecord(value) ? [value] : [];
}

/** "WEB-12 Fix login (uuid)": a short reference and a name when the record has both. */
function recordLabel(o: Record<string, unknown>) {
    const pick = (keys: string[]) => keys.map((k) => o[k]).find((v) => typeof v === 'string' || typeof v === 'number');
    const ref = pick(['identifier', 'reference', 'number']);
    const name = pick(LABEL_KEYS.slice(3));
    const label = [ref, name].filter((v) => v !== undefined).map((v) => String(v).slice(0, 60)).join(' ');
    return `${label || 'record'} (${String(o.id)})`;
}
