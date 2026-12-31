/**
 * 12 §30 — the text part of a message search: words, "exact phrases" and exclusions (`-word`, `-"phrase"`).
 * Every included term must appear (AND); no excluded term may appear.
 */
export interface ParsedSearchText {
    /** Words and phrases that must appear, in the order typed (also used to highlight results). */
    include: string[];
    /** Words and phrases that must not appear. */
    exclude: string[];
}

const TOKEN = /(-?)"([^"]*)"?|(\S+)/g;

export function parseSearchText(q: string): ParsedSearchText {
    const include: string[] = [];
    const exclude: string[] = [];
    for (const m of q.matchAll(TOKEN)) {
        const negated = m[1] === '-' || (!!m[3] && m[3].startsWith('-') && m[3].length > 1);
        const term = (m[2] ?? (negated ? m[3].slice(1) : m[3]) ?? '').trim();
        if (!term) continue;
        const list = negated ? exclude : include;
        if (!list.some((t) => t.toLowerCase() === term.toLowerCase())) list.push(term);
    }
    return { include, exclude };
}
