/**
 * 21 §14 — safe design JSX for AI wireframes.
 *
 * OpenPencil's `render` tool turns a JSX string into layers by compiling it with `new Function`, so any JavaScript in
 * the string runs in the API process. Model output (which a pasted spec or board text can steer) must never reach it.
 * The model's JSX is therefore parsed here into a tree of plain literals — allowed elements only, attribute values that
 * are strings / numbers / booleans, text children — and written out again with every value as a JSON literal. Only that
 * rewritten JSX is rendered; anything else (expressions, spreads, objects, unknown elements) is rejected.
 */

export type JsxValue = string | number | boolean;
export interface JsxTree {
    tag: string;
    attrs: Record<string, JsxValue>;
    children: (JsxTree | string)[];
}

/** Elements a wireframe may use (layout, shapes, text, whiteboard notes). No icons / images (network), no components. */
export const SAFE_JSX_ELEMENTS = new Set(['Frame', 'Text', 'Span', 'Paragraph', 'Rectangle', 'Ellipse', 'Line', 'Star', 'Polygon', 'Group', 'Section', 'Sticky', 'Shape', 'Connector', 'View', 'Rect']);
const ATTR_NAME = /^[A-Za-z][A-Za-z0-9_]*$/;
/** Props that take references or code, never literals from a model. */
const BLOCKED_ATTRS = new Set(['ref', 'key', 'keepChildren', 'bind', 'mode', 'fills', 'strokes', 'effects', 'keyframes', 'presets', 'timeline', 'constraints', 'properties', 'overrides']);
const MAX_NODES = 1500;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const decodeEntities = (s: string) =>
    s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
        if (e[0] === '#') {
            const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
            return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
        }
        return ENTITIES[e.toLowerCase()] ?? m;
    });

/** JSX text semantics: lines are trimmed, lines with only whitespace dropped, the rest joined with one space. */
function jsxText(raw: string): string {
    if (!/[\r\n]/.test(raw)) return decodeEntities(raw);
    return decodeEntities(raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(' '));
}

/** Parse restricted design JSX (one root element) into a literal tree. Throws an Error with a readable reason. */
export function parseDesignJsx(source: string): JsxTree {
    let src = source.trim();
    const fence = /```(?:jsx|tsx|html)?\s*\n([\s\S]*?)```/i.exec(src);
    if (fence) src = fence[1].trim();
    src = src.replace(/<!--[\s\S]*?-->/g, '');
    let i = 0;
    let nodes = 0;

    const fail = (msg: string): never => {
        const line = src.slice(0, i).split('\n').length;
        throw new Error(`${msg} (line ${line})`);
    };
    const ws = () => { while (i < src.length && /\s/.test(src[i])) i++; };
    const skipComment = () => {
        // {/* … */}
        if (src.startsWith('{/*', i)) {
            const end = src.indexOf('*/}', i);
            if (end < 0) fail('Unclosed comment');
            i = end + 3;
            return true;
        }
        return false;
    };
    const name = (re: RegExp) => {
        const m = re.exec(src.slice(i));
        if (!m) return null;
        i += m[0].length;
        return m[0];
    };
    /** A literal inside { }: number, true / false, or a quoted string. */
    const literal = (): JsxValue => {
        ws();
        let value: JsxValue;
        const num = /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(src.slice(i));
        if (num) { value = Number(num[0]); i += num[0].length; }
        else if (src.startsWith('true', i) && !/[\w$]/.test(src[i + 4] ?? '')) { value = true; i += 4; }
        else if (src.startsWith('false', i) && !/[\w$]/.test(src[i + 5] ?? '')) { value = false; i += 5; }
        else if (src[i] === '"' || src[i] === "'") value = quoted();
        else return fail('Only literal values (numbers, true/false, quoted strings) are allowed inside { }');
        ws();
        if (src[i] !== '}') fail('Expected } after a literal value');
        i++;
        return value;
    };
    const quoted = (): string => {
        const q = src[i++];
        let out = '';
        while (i < src.length && src[i] !== q) {
            if (src[i] === '\\') {
                const c = src[i + 1];
                const map: Record<string, string> = { n: '\n', t: '\t', r: '', '\\': '\\', '"': '"', "'": "'" };
                if (c === 'u' && /^[0-9a-f]{4}$/i.test(src.slice(i + 2, i + 6))) { out += String.fromCharCode(parseInt(src.slice(i + 2, i + 6), 16)); i += 6; continue; }
                out += map[c] ?? c;
                i += 2;
                continue;
            }
            if (src[i] === '\n') fail('Unterminated string');
            out += src[i++];
        }
        if (src[i] !== q) fail('Unterminated string');
        i++;
        return out;
    };

    const element = (): JsxTree => {
        if (src[i] !== '<') fail('Expected an element');
        i++;
        const tag = name(/^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)?/);
        if (!tag) return fail('Fragments and unnamed elements are not allowed');
        if (!SAFE_JSX_ELEMENTS.has(tag)) fail(`Element <${tag}> is not allowed (use ${[...SAFE_JSX_ELEMENTS].slice(0, 7).join(', ')}…)`);
        if (++nodes > MAX_NODES) fail(`Too many layers (max ${MAX_NODES})`);
        const attrs: Record<string, JsxValue> = {};
        for (;;) {
            ws();
            if (src.startsWith('/>', i)) { i += 2; return { tag, attrs, children: [] }; }
            if (src[i] === '>') { i++; break; }
            if (src[i] === '{') fail('Spread attributes and expressions are not allowed');
            const attr = name(/^[A-Za-z_][A-Za-z0-9_-]*/);
            if (!attr) return fail(`Unexpected character "${src[i] ?? 'end of input'}" in <${tag}>`);
            ws();
            let value: JsxValue = true;
            if (src[i] === '=') {
                i++;
                ws();
                if (src[i] === '"' || src[i] === "'") {
                    // JSX attribute strings have no escapes; entities are decoded.
                    const q = src[i++];
                    const end = src.indexOf(q, i);
                    if (end < 0) fail('Unterminated attribute string');
                    value = decodeEntities(src.slice(i, end));
                    i = end + 1;
                } else if (src[i] === '{') {
                    i++;
                    value = literal();
                } else fail(`Attribute ${attr} needs a quoted or {literal} value`);
            }
            if (!ATTR_NAME.test(attr) || BLOCKED_ATTRS.has(attr) || /^on[A-Z]/.test(attr)) continue; // dropped, not rendered
            attrs[attr] = value;
        }
        const children: (JsxTree | string)[] = [];
        for (;;) {
            if (i >= src.length) fail(`<${tag}> is not closed`);
            if (src.startsWith('</', i)) {
                i += 2;
                ws();
                const close = name(/^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)?/);
                ws();
                if (close !== tag || src[i] !== '>') fail(`Expected </${tag}>`);
                i++;
                return { tag, attrs, children };
            }
            if (src[i] === '<') { children.push(element()); continue; }
            if (src[i] === '{') {
                if (skipComment()) continue;
                i++;
                const v = literal();
                children.push(String(v));
                continue;
            }
            let end = i;
            while (end < src.length && src[end] !== '<' && src[end] !== '{') {
                if (src[end] === '}') { i = end; fail('Unexpected }'); }
                end++;
            }
            const text = jsxText(src.slice(i, end));
            if (text) children.push(text);
            i = end;
        }
    };

    ws();
    if (src.startsWith('return', i)) fail('Write only JSX, no statements');
    if (src[i] === '(') { i++; ws(); }
    const root = element();
    ws();
    if (src[i] === ')') { i++; ws(); }
    if (src[i] === ';') { i++; ws(); }
    if (i < src.length) fail('Write exactly one root element');
    return root;
}

/** Write a literal tree as JSX in which every attribute value and text is a JSON literal (no code can appear). */
export function jsxFromTree(tree: JsxTree): string {
    if (!SAFE_JSX_ELEMENTS.has(tree.tag)) throw new Error(`Element <${tree.tag}> is not allowed`);
    const attrs = Object.entries(tree.attrs)
        .filter(([k, v]) => ATTR_NAME.test(k) && !BLOCKED_ATTRS.has(k) && ['string', 'number', 'boolean'].includes(typeof v) && (typeof v !== 'number' || Number.isFinite(v)))
        .map(([k, v]) => ` ${k}={${JSON.stringify(v)}}`)
        .join('');
    const children = tree.children.map((c) => (typeof c === 'string' ? `{${JSON.stringify(c)}}` : jsxFromTree(c))).join('');
    return children ? `<${tree.tag}${attrs}>${children}</${tree.tag}>` : `<${tree.tag}${attrs} />`;
}
