import { mergeAttributes, Node, nodeInputRule, nodePasteRule } from "@tiptap/react";

/** The part of markdown-it (tiptap-markdown's parser) this extension uses. */
interface InlineState { src: string; pos: number; push: (type: string, tag: string, nesting: number) => { content: string } }
interface MarkdownIt {
    inline: { ruler: { __find__: (name: string) => number; before: (before: string, name: string, rule: (state: InlineState, silent: boolean) => boolean) => void } };
    renderer: { rules: Record<string, (tokens: { content: string }[], idx: number) => string> };
}

/**
 * `{{template.variables}}` (proposal and contract bodies) as one inline chip in the `RichTextEditor`, so the text inside is
 * never auto-linked (`contact.name` looks like a web address) or escaped. Written as `{{name}}` in Markdown. Typing
 * or pasting `{{name}}` creates a chip; older bodies where the variable was stored auto-linked
 * (`{{[contact.name](http://contact.name)}}`) or escaped (`{{contact\_name}}`) load as a clean chip and are saved clean.
 */
const NAME = "[a-zA-Z0-9_.]+";
/** One character of a name, or a Markdown-escaped `_` / `*` (single characters: no nested quantifiers, no backtracking blow-up). */
const NAME_CHAR = "(?:[a-zA-Z0-9_.]|\\\\[_*])";
/** `{{name}}`, `{{[name](url)}}` or `{{name}}` with Markdown escapes, at the start of the string. */
const MARKDOWN_RE = new RegExp(`^\\{\\{\\s*(?:\\[(${NAME_CHAR}+)\\]\\([^)\\s]*\\)|(${NAME_CHAR}+))\\s*\\}\\}`);
const clean = (name: string) => name.replace(/\\([_*])/g, "$1");
/** `{{ name }}` → `name`. */
const nameOf = (text: string) => text.replace(/[{}\s]/g, "");
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

function markdownItTemplateVariables(md: MarkdownIt) {
    // tiptap-markdown runs every extension's setup before each parse: register once.
    if (md.inline.ruler.__find__("template_variable") >= 0) return;
    md.inline.ruler.before("link", "template_variable", (state, silent) => {
        if (state.src.charCodeAt(state.pos) !== 0x7b /* { */) return false;
        const m = MARKDOWN_RE.exec(state.src.slice(state.pos));
        if (!m) return false;
        if (!silent) state.push("template_variable", "", 0).content = clean(m[1] ?? m[2]);
        state.pos += m[0].length;
        return true;
    });
    md.renderer.rules.template_variable = (tokens, idx) => {
        const name = escapeHtml(tokens[idx].content);
        return `<span data-template-variable="${name}">{{${name}}}</span>`;
    };
}

export const TemplateVariable = Node.create({
    name: "templateVariable",
    group: "inline",
    inline: true,
    atom: true,
    selectable: true,

    addAttributes() {
        return {
            name: {
                default: "",
                parseHTML: (el) => el.getAttribute("data-template-variable") ?? "",
                renderHTML: (attrs) => ({ "data-template-variable": attrs.name as string }),
            },
        };
    },

    parseHTML() {
        return [{ tag: "span[data-template-variable]" }];
    },

    renderHTML({ node, HTMLAttributes }) {
        return ["span", mergeAttributes(HTMLAttributes, { class: "rounded bg-warning-soft px-1 font-mono text-[0.85em] text-warning" }), `{{${node.attrs.name}}}`];
    },

    renderText({ node }) {
        return `{{${node.attrs.name}}}`;
    },

    // No capture groups: with one, Tiptap replaces only the captured text and leaves the braces around the chip.
    addInputRules() {
        return [nodeInputRule({ find: new RegExp(`\\{\\{\\s*${NAME}\\s*\\}\\}$`), type: this.type, getAttributes: (m) => ({ name: nameOf(m[0]) }) })];
    },

    addPasteRules() {
        return [nodePasteRule({ find: new RegExp(`\\{\\{\\s*${NAME}\\s*\\}\\}`, "g"), type: this.type, getAttributes: (m) => ({ name: nameOf(m[0]) }) })];
    },

    addStorage() {
        return {
            markdown: {
                serialize(state: { write: (text: string) => void }, node: { attrs: { name: string } }) {
                    state.write(`{{${node.attrs.name}}}`);
                },
                parse: { setup: markdownItTemplateVariables },
            },
        };
    },
});
