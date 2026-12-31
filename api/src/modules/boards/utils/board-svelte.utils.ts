/** A file of the engine's `export_code` result: text as it is, binary as Base64. */
export interface BoardCodeFile {
    path: string;
    content: string;
    encoding?: 'base64';
}

/** A layer name as a Svelte component name (PascalCase, starts with a letter). */
export function svelteComponentName(name: string | null | undefined): string {
    const words = (name ?? '').normalize('NFKD').replace(/[^\w\s-]/g, ' ').split(/[\s_-]+/).filter(Boolean);
    const pascal = words.map((w) => w[0].toUpperCase() + w.slice(1)).join('');
    return /^[A-Za-z]/.test(pascal) ? pascal.slice(0, 64) : `Layer${pascal}`.slice(0, 64);
}

/**
 * Svelte reads `{` and `}` in markup as expressions: write them as character references, except inside raw-text
 * elements (`<script>`, `<style>`) whose content Svelte leaves alone.
 */
function escapeBraces(markup: string): string {
    return markup.split(/(<(script|style)\b[^>]*>[\s\S]*?<\/\2>)/i)
        .map((part, i) => (i % 3 === 0 ? part.replace(/\{/g, '&#123;').replace(/\}/g, '&#125;') : i % 3 === 1 ? part : ''))
        .join('');
}

const indent = (text: string, by = '\t') => text.split('\n').map((l) => (l ? by + l : l)).join('\n');

/**
 * Turns the engine's HTML code export (one `index.html`: the stylesheet in a leading `<style>`, the markup, then the
 * scripts) into a Svelte component: `<Name>.svelte` with the markup, a `<Name>.css` stylesheet it imports (kept global
 * so token rules such as `:root` and every class survive Svelte's CSS scoping), and the scripts run in `onMount` once
 * the markup is in the DOM. Other files (images and animations under `assets/`) are returned unchanged.
 */
export function htmlCodeToSvelte(files: BoardCodeFile[], name: string): BoardCodeFile[] {
    const page = files.find((f) => f.path === 'index.html' && !f.encoding);
    if (!page) throw new Error('The code export returned no HTML to build the Svelte component from');
    let rest = page.content;
    let css = '';
    const style = /^\s*<style\b[^>]*>([\s\S]*?)<\/style>\s*/i.exec(rest);
    if (style) {
        css = style[1].trim();
        rest = rest.slice(style[0].length);
    }
    const scripts: string[] = [];
    // The last script of the page (its body holds no other `<script` tag).
    const trailing = /\s*<script\b[^>]*>((?:(?!<script\b)[\s\S])*?)<\/script>\s*$/i;
    for (let m = trailing.exec(rest); m; m = trailing.exec(rest)) {
        scripts.unshift(m[1].trim());
        rest = rest.slice(0, m.index);
    }
    const imports = [
        ...(scripts.length ? ["import { onMount } from 'svelte';"] : []),
        ...(css ? [`import './${name}.css';`] : []),
    ];
    const body = scripts.length ? [`onMount(() => {\n${indent(scripts.join('\n\n'))}\n});`] : [];
    const script = imports.length || body.length ? `<script>\n${indent([imports.join('\n'), ...body].filter(Boolean).join('\n\n'))}\n</script>\n\n` : '';
    const component: BoardCodeFile = { path: `${name}.svelte`, content: `${script}${escapeBraces(rest.trim())}\n` };
    return [
        component,
        ...(css ? [{ path: `${name}.css`, content: `${css}\n` }] : []),
        ...files.filter((f) => f !== page),
    ];
}
