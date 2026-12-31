/**
 * Tool results in the assistant's history (21). Every token of a result is paid again on each later step of the chat,
 * so results of older turns are cut down to a digest (ids and names); see compactJson for how results are made compact.
 */

/** A result shorter than this stays in the history as it is. */
const KEEP_IN_HISTORY_CHARS = 600;
/** Fields that name a record, in order of preference. */
const LABEL_KEYS = ['identifier', 'reference', 'number', 'name', 'display_name', 'title', 'label', 'subject', 'question', 'email'];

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
