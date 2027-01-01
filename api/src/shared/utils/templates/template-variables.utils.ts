/**
 * `{{path.to.value}}` document variables (proposals, contracts): the one renderer for PDFs, public pages and the portal.
 *
 * Bodies are Markdown written in the rich text editor. Older bodies may hold a variable that the editor auto-linked
 * (`contact.name` looks like a web address): `{{[contact.name](http://contact.name)}}`. Serializers may also escape
 * `_` or `*` inside it (`{{contact\_name}}`). `normalizeTemplateVariables` turns every such form back into
 * `{{contact.name}}` so it is filled like any other.
 */
const KEY = '[a-zA-Z0-9_.]+';
/** `{{ key }}` after normalization. */
const VARIABLE_RE = new RegExp(`\\{\\{\\s*(${KEY})\\s*\\}\\}`, 'g');
/** Whatever sits between `{{` and `}}` (no braces, one line). */
const RAW_RE = /\{\{([^{}\n]{1,200})\}\}/g;

/** Undo auto-links, link markup and Markdown escapes inside `{{…}}`. Text outside the braces is left alone. */
export function normalizeTemplateVariables(text: string): string {
    return text.replace(RAW_RE, (match, inner: string) => {
        const key = inner
            .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // [contact.name](http://contact.name)
            .replace(/<\/?a\b[^>]*>/gi, '') // <a href="…">contact.name</a>
            .replace(/\\([_*~[\]\\])/g, '$1') // contact\_name
            .trim();
        return new RegExp(`^${KEY}$`).test(key) ? `{{${key}}}` : match;
    });
}

/** Fill `{{variables}}` from a flat map; unknown or empty ones stay visible (`{{key}}`) so reviewers notice them. */
export function fillTemplateVariables(text: string | null | undefined, vars: Record<string, string | null | undefined>): string | null {
    if (!text) return text ?? null;
    return normalizeTemplateVariables(text).replace(VARIABLE_RE, (m, key: string) => {
        const v = vars[key];
        return v === undefined || v === null || v === '' ? m : v;
    });
}

/** Variables used in a text (after normalization), deduplicated. */
export function templateVariablesIn(text: string | null | undefined): string[] {
    if (!text) return [];
    return [...new Set([...normalizeTemplateVariables(text).matchAll(VARIABLE_RE)].map((m) => m[1]))];
}
