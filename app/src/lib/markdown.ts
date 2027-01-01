/**
 * Minimal, safe markdown → HTML for document bodies (proposal sections, contract clauses), matching what the shared
 * `RichTextEditor` writes. Everything is HTML-escaped first, so user text can never inject markup. Supports headings
 * (#..###), **bold**, *italic*, ~~strike~~, `code`, [links](https://…), bullet / numbered / task lists, blockquotes,
 * fenced code blocks, pipe tables, paragraphs and backslash escapes (`\-`, `\_`, `\*`, `\#`… show the plain character).
 * Unresolved {{variables}} are highlighted.
 */
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** Each escaped character becomes a private-use placeholder before parsing (so it never starts a list or closes a mark). */
const protectEscapes = (s: string) => s.replace(/\\([\\`*_{}[\]()#+\-.!|~>])/g, (_m, ch: string) => String.fromCharCode(0xe000 + ch.charCodeAt(0)));
/** …and is put back, HTML-escaped, at the end. */
const restoreEscapes = (s: string) => s.replace(/[\ue000-\ue07f]/g, (c) => escape(String.fromCharCode(c.charCodeAt(0) - 0xe000)));

function inline(text: string) {
    return restoreEscapes(
        escape(text)
            .replace(/`([^`]+)`/g, '<code class="rounded bg-secondary px-1 text-[0.92em]">$1</code>')
            .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
            .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
            .replace(/~~([^~]+)~~/g, "<del>$1</del>")
            .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-info underline">$1</a>')
            .replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, '<span class="rounded bg-warning-soft px-1 font-mono text-[0.85em] text-warning">{{$1}}</span>'),
    );
}

/**
 * Undo auto-links and Markdown escapes inside `{{…}}` (older bodies stored `{{[contact.name](http://contact.name)}}`), so
 * they show as the variable. Same rule as the API's shared renderer (`shared/utils/templates`).
 */
export const normalizeTemplateVariables = (text: string) =>
    text.replace(/\{\{([^{}\n]{1,200})\}\}/g, (match, inner: string) => {
        const key = inner.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<\/?a\b[^>]*>/gi, "").replace(/\\([_*~[\]\\])/g, "$1").trim();
        return /^[a-zA-Z0-9_.]+$/.test(key) ? `{{${key}}}` : match;
    });

const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function renderMarkdown(source: string | null | undefined): string {
    if (!source) return "";
    const lines = protectEscapes(normalizeTemplateVariables(source.replace(/\r\n/g, "\n"))).split("\n");
    const out: string[] = [];
    let list: "ul" | "ol" | null = null;
    let para: string[] = [];
    const flushPara = () => {
        if (para.length) out.push(`<p>${para.map(inline).join("<br/>")}</p>`);
        para = [];
    };
    const closeList = () => {
        if (list) out.push(`</${list}>`);
        list = null;
    };
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trimEnd();
        const heading = /^(#{1,3})\s+(.*)$/.exec(line);
        const bullet = /^\s*[-*+]\s+(.*)$/.exec(line);
        const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
        const quote = /^>\s?(.*)$/.exec(line);
        if (!line.trim()) {
            flushPara();
            closeList();
        } else if (/^\s*```/.test(line)) {
            flushPara();
            closeList();
            const code: string[] = [];
            while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]);
            out.push(`<pre class="overflow-x-auto rounded-md border border-border bg-secondary p-3 text-[12.5px]"><code>${restoreEscapes(escape(code.join("\n")))}</code></pre>`);
        } else if (line.trim().startsWith("|") && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] ?? "") && (lines[i + 1] ?? "").includes("-")) {
            flushPara();
            closeList();
            const head = cells(line);
            const rows: string[][] = [];
            i++;
            while (i + 1 < lines.length && lines[i + 1].trim().startsWith("|")) rows.push(cells(lines[++i]));
            out.push(`<table><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
        } else if (heading) {
            flushPara();
            closeList();
            const level = heading[1].length + 1;
            out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
        } else if (bullet || numbered) {
            flushPara();
            const kind = bullet ? "ul" : "ol";
            if (list !== kind) {
                closeList();
                out.push(`<${kind}>`);
                list = kind;
            }
            const body = (bullet ?? numbered)![1];
            const task = /^\[( |x|X)\]\s+(.*)$/.exec(body);
            out.push(task
                ? `<li class="list-none -ml-5 flex items-start gap-2"><input type="checkbox" disabled ${task[1] === " " ? "" : "checked"} class="mt-1.5" aria-label="${task[1] === " " ? "Open" : "Done"}"/><span>${inline(task[2])}</span></li>`
                : `<li>${inline(body)}</li>`);
        } else if (quote) {
            flushPara();
            closeList();
            out.push(`<blockquote>${inline(quote[1])}</blockquote>`);
        } else {
            closeList();
            para.push(line);
        }
    }
    flushPara();
    closeList();
    return out.join("");
}

/** Tailwind classes for rendered markdown (semantic tokens only, works in light and dark). */
export const markdownClass =
    "text-[14px] leading-relaxed text-foreground [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-medium [&_h3]:mt-3 [&_h3]:mb-1.5 [&_h3]:font-medium [&_h4]:mt-3 [&_h4]:font-medium [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_pre]:my-2 [&_table]:my-2 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-border [&_th]:bg-secondary [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_th]:font-medium [&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1";
