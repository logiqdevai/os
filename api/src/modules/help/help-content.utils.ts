/**
 * Guide content helpers (21). Articles are Markdown files with a small frontmatter block (api/src/assets/help/_authoring.md).
 * The same parser lives in scripts/help/check-help.mjs; keep the two in step.
 */

export interface ArticleFrontmatter {
    title: string;
    summary: string;
    order: number;
    keywords: string[];
    permissions: string[];
    mcp_tools: string[];
    related: string[];
}

export function parseArticleSource(source: string): { data: ArticleFrontmatter; body: string } | null {
    const m = source.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    if (!m) return null;
    const raw: Record<string, string | string[]> = {};
    for (const line of m[1].split('\n')) {
        const kv = line.match(/^([a-z_]+):\s*(.*)$/);
        if (!kv) continue;
        const value = kv[2].trim();
        raw[kv[1]] = value.startsWith('[') ? value.replace(/^\[|\]$/g, '').split(',').map((s) => s.trim()).filter(Boolean) : value;
    }
    const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
    const text = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(', ') : v ?? '');
    const title = text(raw.title);
    if (!title) return null;
    return {
        data: {
            title,
            summary: text(raw.summary),
            order: Number(text(raw.order)) || 100,
            keywords: list(raw.keywords),
            permissions: list(raw.permissions),
            mcp_tools: list(raw.mcp_tools),
            related: list(raw.related),
        },
        body: m[2].trim(),
    };
}

/** `## Heading` lines of an article body, for the table of contents. */
export function headingsOf(body: string): { level: number; text: string; id: string }[] {
    return [...body.matchAll(/^(#{2,3})\s+(.+)$/gm)].map((m) => ({ level: m[1].length, text: m[2].trim(), id: slugify(m[2]) }));
}

export function slugify(text: string) {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const STOP = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'for', 'and', 'or', 'is', 'it', 'i', 'my', 'how', 'do', 'can', 'what', 'with', 'from', 'by', 'at', 'be', 'me', 'you', 'your', 'we', 'our', 'this', 'that', 'into', 'as', 'are', 'does', 'when', 'where', 'which', 'why']);

/** Lower-case word stems: drops stop words and common English endings so "invoices", "invoiced" and "invoicing" match. */
export function tokenize(text: string): string[] {
    return (text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) ?? [])
        .filter((t) => !STOP.has(t))
        .map(stem);
}

function stem(word: string) {
    if (word.length <= 4) return word;
    for (const [suffix, repl] of [['ies', 'y'], ['ing', ''], ['ed', ''], ['es', ''], ['s', '']] as const) {
        if (word.endsWith(suffix) && word.length - suffix.length >= 3) return word.slice(0, -suffix.length) + repl;
    }
    return word;
}

interface IndexedDoc {
    id: string;
    /** Weighted term frequencies. */
    tf: Map<string, number>;
    length: number;
}

/**
 * Small BM25 index over weighted fields (title ×4, keywords ×3, summary ×2, headings ×2, body ×1). The Guide has a few
 * hundred articles, so the whole index lives in memory and is rebuilt at start-up.
 */
export class Bm25Index {
    private docs: IndexedDoc[] = [];
    private df = new Map<string, number>();
    private avgLength = 1;

    add(id: string, fields: { text: string; weight: number }[]) {
        const tf = new Map<string, number>();
        let length = 0;
        for (const f of fields) {
            for (const t of tokenize(f.text)) {
                tf.set(t, (tf.get(t) ?? 0) + f.weight);
                length += f.weight;
            }
        }
        for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
        this.docs.push({ id, tf, length });
        this.avgLength = this.docs.reduce((s, d) => s + d.length, 0) / this.docs.length || 1;
    }

    search(query: string, limit = 10): { id: string; score: number }[] {
        const terms = [...new Set(tokenize(query))];
        if (!terms.length) return [];
        const n = this.docs.length;
        const k1 = 1.2;
        const b = 0.75;
        const scored = this.docs.map((d) => {
            let score = 0;
            for (const t of terms) {
                const f = d.tf.get(t) ?? this.prefixFrequency(d, t);
                if (!f) continue;
                const df = this.df.get(t) ?? 1;
                const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
                score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / this.avgLength)));
            }
            return { id: d.id, score };
        });
        return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
    }

    /** Half credit for a prefix match of the last typed word ("invo" → "invoice"), so search-as-you-type works. */
    private prefixFrequency(d: IndexedDoc, term: string) {
        if (term.length < 3) return 0;
        let best = 0;
        for (const [t, f] of d.tf) if (t.startsWith(term)) best = Math.max(best, f / 2);
        return best;
    }
}
