import { markdownToText } from '@/shared/utils/text/markdown-text.utils';
import { SemanticChunk } from '../interfaces/semantic-index.interface';

const CHUNK_CHARS = 1200;
const STOP = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'what', 'when', 'where', 'which', 'how', 'who', 'why', 'does', 'from', 'have', 'are', 'was', 'our', 'your', 'you', 'can', 'there', 'about', 'into', 'than', 'then', 'they', 'them', 'will', 'should', 'would', 'could', 'is', 'do', 'we', 'a', 'an', 'of', 'to', 'in', 'on', 'it', 'be', 'or', 'as', 'at', 'by', 'if', 'i', 'please', 'thanks', 'hello', 'hi', 'not', 'but']);

/** Split markdown at headings (keeping the heading path), then into ~1,200-character chunks on sentence breaks. Each chunk starts with the title (and heading path) so it is retrievable on its own. */
export function chunkMarkdown(title: string, md: string | null): SemanticChunk[] {
    const lines = (md ?? '').split('\n');
    const sections: { path: string[]; body: string[] }[] = [{ path: [], body: [] }];
    const stack: { level: number; text: string }[] = [];
    let inCode = false;
    for (const line of lines) {
        if (/^\s*```/.test(line)) inCode = !inCode;
        const h = !inCode && line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
        if (h) {
            const level = h[1].length;
            while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
            stack.push({ level, text: markdownToText(h[2]) });
            sections.push({ path: stack.map((s) => s.text), body: [] });
        } else {
            sections[sections.length - 1].body.push(line);
        }
    }
    const out: SemanticChunk[] = [];
    for (const s of sections) {
        const text = markdownToText(s.body.join('\n'));
        if (!text && !s.path.length) continue;
        const heading = s.path.length ? s.path.join(' > ') : null;
        const paragraphs = text.length <= CHUNK_CHARS ? [text] : splitLong(text);
        for (const p of paragraphs) {
            if (!p.trim() && !heading) continue;
            out.push({ chunk_index: out.length, heading_path: heading, content_text: `${title}${heading ? ` — ${heading}` : ''}\n${p}`.trim() });
        }
    }
    if (!out.length) out.push({ chunk_index: 0, heading_path: null, content_text: title });
    return out;
}

function splitLong(text: string) {
    const parts: string[] = [];
    const sentences = text.split(/(?<=[.!?])\s+/);
    let cur = '';
    for (const s of sentences) {
        if ((cur + ' ' + s).length > CHUNK_CHARS && cur) {
            parts.push(cur.trim());
            cur = '';
        }
        cur += ` ${s}`;
        while (cur.length > CHUNK_CHARS * 1.5) {
            parts.push(cur.slice(0, CHUNK_CHARS).trim());
            cur = cur.slice(CHUNK_CHARS);
        }
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts;
}

/** Search words of a query for the keyword fallback: lower-case letters/digits, 3+ characters, no stop words, at most 12. */
export const keywordTerms = (q: string) => [...new Set((q.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((w) => !STOP.has(w)))].slice(0, 12);
