import { ParsedSearchText } from '../interfaces/message-search.interface';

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
