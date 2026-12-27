import { Fragment, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/**
 * Small, safe Markdown renderer (no HTML injection: everything becomes React elements).
 * Supports headings, paragraphs, bold/italic/strike, inline code, fenced code, links, [[wiki links]],
 * ordered/unordered/task lists, blockquotes, horizontal rules and simple pipe tables.
 */
/**
 * `softBreaks`: a single line break inside a paragraph or list item is a space, as in standard Markdown (for documents
 * hard-wrapped at a fixed width, such as the Guide). Off by default: notes, comments and chat keep the line breaks people type.
 */
export function Markdown({ source, className, resolveWikiLink, softBreaks = false }: { source: string | null | undefined; className?: string; resolveWikiLink?: (title: string) => string | null; softBreaks?: boolean }) {
    const parsed = parseBlocks(source ?? "");
    const blocks = softBreaks ? parsed.map(joinSoftBreaks) : parsed;
    return <div className={cn("space-y-3 text-[14px] leading-relaxed text-foreground", className)}>{blocks.map((b, i) => renderBlock(b, i, resolveWikiLink))}</div>;
}

const unwrap = (text: string) => text.replace(/\s*\n\s*/g, " ");
const unwrapList = (b: ListBlock): ListBlock => ({ ...b, items: b.items.map((it) => ({ ...it, text: unwrap(it.text), children: it.children.map(unwrapList) })) });
function joinSoftBreaks(b: Block): Block {
    if (b.type === "paragraph") return { ...b, text: unwrap(b.text) };
    if (b.type === "list") return unwrapList(b);
    return b;
}

type ListItem = { text: string; checked: boolean | null; children: ListBlock[] };
type ListBlock = { type: "list"; ordered: boolean; start: number; items: ListItem[] };

type Block =
    | { type: "heading"; level: number; text: string }
    | { type: "paragraph"; text: string }
    | { type: "code"; lang: string; text: string }
    | ListBlock
    | { type: "quote"; text: string }
    | { type: "table"; header: string[]; rows: string[][] }
    | { type: "hr" };

function parseBlocks(src: string): Block[] {
    const lines = src.replace(/\r\n?/g, "\n").split("\n");
    const out: Block[] = [];
    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (!line.trim()) { i++; continue; }
        const fence = line.match(/^```(\w*)/);
        if (fence) {
            const body: string[] = [];
            i++;
            while (i < lines.length && !lines[i].startsWith("```")) body.push(lines[i++]);
            i++;
            out.push({ type: "code", lang: fence[1], text: body.join("\n") });
            continue;
        }
        const h = line.match(/^(#{1,6})\s+(.*)$/);
        if (h) { out.push({ type: "heading", level: h[1].length, text: h[2] }); i++; continue; }
        if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { out.push({ type: "hr" }); i++; continue; }
        if (line.startsWith(">")) {
            const body: string[] = [];
            while (i < lines.length && lines[i].startsWith(">")) body.push(lines[i++].replace(/^>\s?/, ""));
            out.push({ type: "quote", text: body.join("\n") });
            continue;
        }
        if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
            const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
            const header = cells(line);
            i += 2;
            const rows: string[][] = [];
            while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
            out.push({ type: "table", header, rows });
            continue;
        }
        if (LIST_ITEM.test(line)) {
            const [list, next] = parseList(lines, i, indentOf(line));
            out.push(list);
            i = next;
            continue;
        }
        const body: string[] = [];
        while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|>|\s*([-*+]|\d+[.)])\s)/.test(lines[i])) body.push(lines[i++]);
        // Always consume at least one line so an unexpected line shape can never stall the parser.
        if (!body.length) body.push(lines[i++]);
        out.push({ type: "paragraph", text: body.join("\n") });
    }
    return out;
}

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const indentOf = (line: string) => line.replace(/\t/g, "    ").match(/^ */)![0].length;
const nextNonBlank = (lines: string[], i: number) => { while (i < lines.length && !lines[i].trim()) i++; return i; };

/**
 * One list at `indent`, with nested lists (deeper-indented items) and "loose" lists (blank lines between items, as
 * models and people write numbered steps with sub-bullets). Indented non-item lines continue the item's text.
 */
function parseList(lines: string[], start: number, indent: number): [ListBlock, number] {
    const first = lines[start].match(LIST_ITEM)!;
    const ordered = /\d/.test(first[2]);
    const list: ListBlock = { type: "list", ordered, start: ordered ? parseInt(first[2], 10) : 1, items: [] };
    let i = start;
    while (i < lines.length) {
        const j = lines[i].trim() ? i : nextNonBlank(lines, i);
        if (j >= lines.length) { i = j; break; }
        const line = lines[j];
        const m = line.match(LIST_ITEM);
        const ind = indentOf(line);
        if (m && ind < indent + 2 && ind >= indent - 1) {
            // A sibling item; an item of the other kind (ordered vs bullet) at the same level starts a new list.
            if (/\d/.test(m[2]) !== ordered) break;
            const task = m[3].match(/^\[( |x|X)\]\s+(.*)$/);
            list.items.push(task ? { text: task[2], checked: task[1].toLowerCase() === "x", children: [] } : { text: m[3], checked: null, children: [] });
            i = j + 1;
            continue;
        }
        const item = list.items[list.items.length - 1];
        if (!item || ind < indent + 2) break;
        if (m) {
            const [child, next] = parseList(lines, j, ind);
            item.children.push(child);
            i = next;
            continue;
        }
        // Indented continuation text of the current item (after a blank line it is still part of the item).
        item.text += (j > i ? "\n" : " ") + line.trim();
        i = j + 1;
    }
    return [list, i];
}

function renderList(b: ListBlock, key: number, wiki?: (t: string) => string | null): ReactNode {
    const Tag = b.ordered ? "ol" : "ul";
    const tasks = b.items.some((x) => x.checked !== null);
    return (
        <Tag key={key} start={b.ordered && b.start !== 1 ? b.start : undefined} className={cn("space-y-1 pl-5", b.ordered ? "list-decimal" : tasks ? "list-none pl-1" : "list-disc")}>
            {b.items.map((it, j) => (
                <li key={j} className={cn(it.checked !== null && "flex items-start gap-2")}>
                    {it.checked !== null && <input type="checkbox" checked={it.checked} readOnly disabled className="mt-1 accent-[var(--info)]" aria-label={it.checked ? "Done" : "Open"} />}
                    <span className={cn(it.checked && "text-muted-foreground line-through")}>
                        {it.text.split("\n").map((l, n) => <Fragment key={n}>{n > 0 && <br />}{inline(l, wiki)}</Fragment>)}
                    </span>
                    {it.children.length > 0 && <div className="mt-1 space-y-1">{it.children.map((c, n) => renderList(c, n, wiki))}</div>}
                </li>
            ))}
        </Tag>
    );
}

const HEADING = ["text-2xl font-semibold", "text-xl font-semibold", "text-lg font-medium", "text-base font-medium", "text-sm font-medium", "text-sm font-medium text-muted-foreground"];

function renderBlock(b: Block, key: number, wiki?: (t: string) => string | null): ReactNode {
    switch (b.type) {
        case "heading": {
            const Tag = `h${b.level}` as "h1";
            // The id matches the Guide's table of contents (api help-content.utils slugify), so #anchors work.
            return <Tag key={key} id={headingId(b.text)} className={cn("scroll-mt-20 pt-2 text-foreground", HEADING[b.level - 1])}>{inline(b.text, wiki)}</Tag>;
        }
        case "paragraph":
            return <p key={key}>{b.text.split("\n").map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l, wiki)}</Fragment>)}</p>;
        case "code":
            return <pre key={key} className="overflow-x-auto rounded-md border border-border bg-secondary p-3 font-mono text-xs leading-relaxed"><code>{b.text}</code></pre>;
        case "quote":
            return <blockquote key={key} className="border-l-2 border-border pl-3 text-muted-foreground">{inline(b.text, wiki)}</blockquote>;
        case "hr":
            return <hr key={key} className="border-border" />;
        case "table":
            return (
                <div key={key} className="overflow-x-auto rounded-md border border-border">
                    <table className="w-full text-[13px]">
                        <thead className="bg-secondary"><tr>{b.header.map((h, j) => <th key={j} className="px-3 py-1.5 text-left font-medium">{inline(h, wiki)}</th>)}</tr></thead>
                        <tbody>{b.rows.map((r, j) => <tr key={j} className="border-t border-border">{r.map((c, k) => <td key={k} className="px-3 py-1.5">{inline(c, wiki)}</td>)}</tr>)}</tbody>
                    </table>
                </div>
            );
        case "list":
            return renderList(b, key, wiki);
    }
}

// _italic_ only at word edges, as in standard Markdown: snake_case names such as tasks_tasks_update stay as written.
const TOKEN = /(`[^`]+`)|(\*\*[^*]+\*\*)|(~~[^~]+~~)|(\*[^*\s][^*]*\*|(?<![A-Za-z0-9])_[^_\s][^_]*_(?![A-Za-z0-9]))|(\[\[[^\]]+\]\])|(\[[^\]]+\]\([^)\s]+\))|(https?:\/\/[^\s)]+)|(\\[\\`*_{}[\]()#+\-.!|~>])/g;

export function headingId(text: string) {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Hosts that stand for "this app" in AI answers: placeholders such as app.example.com, or the app's own origin. */
function isAppHost(host: string) {
    return /(^|\.)example\.(com|org|net)$/i.test(host) || (typeof window !== "undefined" && host === window.location.host);
}

function safeHref(href: string) {
    if (/^https?:/i.test(href)) {
        // An absolute link to the app itself (or to a made-up host) opens the screen in the app, not a new tab.
        try {
            const url = new URL(href);
            if (isAppHost(url.host)) return `${url.pathname}${url.search}${url.hash}`;
        } catch {
            return null;
        }
        return href;
    }
    if (/^(mailto:|\/|#)/i.test(href)) return href;
    // An app path written without its leading slash ("crm/deals/<id>", as AI answers sometimes do): no scheme, and a
    // first segment without a dot (so "acme.com/x" is not taken for an app path).
    if (/^[a-z][a-z0-9-]*(\/[^\s]*)?$/i.test(href) && !/^[^/]*\./.test(href)) return `/${href}`;
    return null;
}

function inline(text: string, wiki?: (t: string) => string | null): ReactNode[] {
    const nodes: ReactNode[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    // A fresh regex per call: inline() recurses for **bold** / *italic*, and a shared /g regex would have its
    // lastIndex reset by the inner call, making the outer loop match the same token forever (frozen tab).
    const token = new RegExp(TOKEN.source, "g");
    let k = 0;
    while ((m = token.exec(text))) {
        if (m.index > last) nodes.push(text.slice(last, m.index));
        const t = m[0];
        if (m[1]) nodes.push(<code key={k++} className="rounded bg-secondary px-1 py-0.5 font-mono text-[0.85em]">{t.slice(1, -1)}</code>);
        else if (m[2]) nodes.push(<strong key={k++} className="font-semibold">{inline(t.slice(2, -2), wiki)}</strong>);
        else if (m[3]) nodes.push(<del key={k++}>{t.slice(2, -2)}</del>);
        else if (m[4]) nodes.push(<em key={k++}>{inline(t.slice(1, -1), wiki)}</em>);
        else if (m[5]) {
            const title = t.slice(2, -2);
            const href = wiki?.(title);
            nodes.push(href ? <Link key={k++} to={href} className="text-info underline-offset-2 hover:underline">{title}</Link> : <span key={k++} className="rounded bg-info-soft px-1 text-info">{title}</span>);
        } else if (m[6]) {
            const parts = t.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
            const href = parts ? safeHref(parts[2]) : null;
            // A placeholder link ("#", as AI answers sometimes write when they lack a path) shows as plain text.
            if (parts && href === "#") nodes.push(<Fragment key={k++}>{inline(parts[1], wiki)}</Fragment>);
            else if (parts && href?.startsWith("#")) nodes.push(<a key={k++} href={href} className="text-info underline-offset-2 hover:underline">{parts[1]}</a>);
            else if (parts && href) nodes.push(href.startsWith("/") ? <Link key={k++} to={href} className="text-info underline-offset-2 hover:underline">{parts[1]}</Link> : <a key={k++} href={href} target="_blank" rel="noopener noreferrer" className="text-info underline-offset-2 hover:underline">{parts[1]}</a>);
            else nodes.push(t);
        } else if (m[7]) nodes.push(<a key={k++} href={t} target="_blank" rel="noopener noreferrer" className="break-all text-info underline-offset-2 hover:underline">{t}</a>);
        // Backslash escape (`\*`, `\[`, `\-`… written by the rich text editor for literal characters): show the character.
        else if (m[8]) nodes.push(t.slice(1));
        last = m.index + t.length;
    }
    if (last < text.length) nodes.push(text.slice(last));
    return nodes;
}
