const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);

/**
 * Input summary for ApiCall.input_summary: record ids (UUIDs only, for tracing) and the type of everything else —
 * never values, so secrets and message bodies never reach the log.
 */
export function summarizeInput(args: unknown): Record<string, unknown> | null {
    if (!args || typeof args !== 'object' || Array.isArray(args)) return null;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(args as Record<string, unknown>)) {
        if (/(^id$|_id$)/.test(k) && isUuid(v)) out[k] = v;
        else if (/_ids$/.test(k) && Array.isArray(v) && v.length <= 50 && v.every(isUuid)) out[k] = v;
        else if (Array.isArray(v)) out[k] = `[${v.length} items]`;
        else out[k] = v === null ? 'null' : typeof v;
    }
    return Object.keys(out).length ? out : null;
}

/** Short printable client name (self-reported header or User-Agent) for call, audit and activity rows. */
export const cleanClientName = (value: unknown) =>
    typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120) || undefined : undefined;
