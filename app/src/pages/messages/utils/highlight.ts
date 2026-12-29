import { useEffect, useState } from "react";
import type { HLJSApi, LanguageFn } from "highlight.js";
import "@/components/ui/code-highlight.css";
import { SNIPPET_TYPES } from "./snippets";

/**
 * Syntax highlighting for snippets (highlight.js core + only the languages we offer), loaded on first use so it stays
 * out of the main bundle. Colours come from code-highlight.css (`.code-hl`), which follows light / dark mode.
 */

/** Snippet type → highlight.js language. */
const HLJS_LANG: Record<string, string> = {
    bash: "bash", c: "c", cpp: "cpp", csharp: "csharp", css: "css", dart: "dart", diff: "diff", dockerfile: "dockerfile",
    elixir: "elixir", go: "go", graphql: "graphql", html: "xml", ini: "ini", java: "java", javascript: "javascript",
    json: "json", jsx: "javascript", kotlin: "kotlin", less: "less", lua: "lua", markdown: "markdown", objectivec: "objectivec",
    perl: "perl", php: "php", powershell: "powershell", prisma: "prisma", python: "python", r: "r", ruby: "ruby", rust: "rust",
    scala: "scala", scss: "scss", sql: "sql", swift: "swift", toml: "ini", tsx: "typescript", typescript: "typescript",
    vb: "vbnet", xml: "xml", yaml: "yaml",
};

/** Largest text that is highlighted; longer snippets are shown plain so the page stays responsive. */
const MAX_HIGHLIGHT_CHARS = 150_000;

/** Prisma schema (not part of highlight.js). */
const prisma: LanguageFn = (hljs) => ({
    name: "Prisma",
    keywords: {
        keyword: "model enum datasource generator type view",
        type: "String Boolean Int BigInt Float Decimal DateTime Json Bytes Unsupported",
        literal: "true false null",
    },
    contains: [
        hljs.C_LINE_COMMENT_MODE,
        hljs.QUOTE_STRING_MODE,
        hljs.NUMBER_MODE,
        { className: "meta", begin: /@@?[\w.]+/ },
        { className: "title", begin: /(?<=\b(model|enum|type|view|datasource|generator)\s+)\w+/ },
    ],
});

let loading: Promise<HLJSApi> | null = null;

export function loadHighlighter(): Promise<HLJSApi> {
    loading ??= (async () => {
        const [core, ...langs] = await Promise.all([
            import("highlight.js/lib/core"),
            import("highlight.js/lib/languages/bash"), import("highlight.js/lib/languages/c"), import("highlight.js/lib/languages/cpp"),
            import("highlight.js/lib/languages/csharp"), import("highlight.js/lib/languages/css"), import("highlight.js/lib/languages/dart"),
            import("highlight.js/lib/languages/diff"), import("highlight.js/lib/languages/dockerfile"), import("highlight.js/lib/languages/elixir"),
            import("highlight.js/lib/languages/go"), import("highlight.js/lib/languages/graphql"), import("highlight.js/lib/languages/xml"),
            import("highlight.js/lib/languages/ini"), import("highlight.js/lib/languages/java"), import("highlight.js/lib/languages/javascript"),
            import("highlight.js/lib/languages/json"), import("highlight.js/lib/languages/kotlin"), import("highlight.js/lib/languages/less"),
            import("highlight.js/lib/languages/lua"), import("highlight.js/lib/languages/markdown"), import("highlight.js/lib/languages/objectivec"),
            import("highlight.js/lib/languages/perl"), import("highlight.js/lib/languages/php"), import("highlight.js/lib/languages/powershell"),
            import("highlight.js/lib/languages/python"), import("highlight.js/lib/languages/r"), import("highlight.js/lib/languages/ruby"),
            import("highlight.js/lib/languages/rust"), import("highlight.js/lib/languages/scala"), import("highlight.js/lib/languages/scss"),
            import("highlight.js/lib/languages/sql"), import("highlight.js/lib/languages/swift"), import("highlight.js/lib/languages/typescript"),
            import("highlight.js/lib/languages/vbnet"), import("highlight.js/lib/languages/yaml"),
        ]);
        const names = ["bash", "c", "cpp", "csharp", "css", "dart", "diff", "dockerfile", "elixir", "go", "graphql", "xml", "ini", "java", "javascript", "json", "kotlin", "less", "lua", "markdown", "objectivec", "perl", "php", "powershell", "python", "r", "ruby", "rust", "scala", "scss", "sql", "swift", "typescript", "vbnet", "yaml"];
        const hljs = core.default;
        langs.forEach((l, i) => hljs.registerLanguage(names[i], l.default));
        hljs.registerLanguage("prisma", prisma);
        return hljs;
    })();
    return loading;
}

/** The highlighter once it has loaded (null until then: show the code plain meanwhile). */
export function useHighlighter() {
    const [hljs, setHljs] = useState<HLJSApi | null>(null);
    useEffect(() => {
        let alive = true;
        void loadHighlighter().then((h) => alive && setHljs(() => h));
        return () => { alive = false; };
    }, []);
    return hljs;
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** HTML for `code` coloured as snippet `type` (escaped plain text when the type has no highlighter or it isn't loaded). */
export function highlightCode(hljs: HLJSApi | null, code: string, type: string) {
    const lang = HLJS_LANG[type];
    if (!hljs || !lang || code.length > MAX_HIGHLIGHT_CHARS) return escapeHtml(code);
    try {
        return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    } catch {
        return escapeHtml(code);
    }
}

/** Snippet type guessed by highlight.js (used when the quick content rules find nothing). */
export function detectWithHighlighter(hljs: HLJSApi, code: string): string | null {
    if (code.trim().length < 20 || code.length > MAX_HIGHLIGHT_CHARS) return null;
    const subset = [...new Set(Object.values(HLJS_LANG))].filter((l) => l !== "prisma");
    const res = hljs.highlightAuto(code, subset);
    if (!res.language || (res.relevance ?? 0) < 6) return null;
    const type = Object.entries(HLJS_LANG).find(([t, l]) => l === res.language && SNIPPET_TYPES.some((s) => s.value === t))?.[0];
    return type ?? null;
}

/** Snippet type of a file from its extension ("text" when unknown). */
export const snippetTypeFromName = (name: string) => {
    const ext = name.toLowerCase().split(".").pop() ?? "";
    return SNIPPET_TYPES.find((t) => t.ext === ext && t.value !== "auto")?.value ?? "text";
};
