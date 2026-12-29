import { useEffect, useMemo, useState } from "react";
import type { HLJSApi } from "highlight.js";
import { CopyButton } from "@/components/ui/copy-button";
import { cn } from "@/lib/utils";
import "./code-highlight.css";

/** Languages CodeBlock can colour, with the label shown in its header. */
export type CodeLanguage = "html" | "javascript" | "typescript" | "php" | "python" | "csharp" | "bash" | "json";

const LANGS: Record<CodeLanguage, { hljs: string; label: string }> = {
    html: { hljs: "xml", label: "HTML" },
    javascript: { hljs: "javascript", label: "JavaScript" },
    typescript: { hljs: "typescript", label: "TypeScript" },
    php: { hljs: "php", label: "PHP" },
    python: { hljs: "python", label: "Python" },
    csharp: { hljs: "csharp", label: "C#" },
    bash: { hljs: "bash", label: "Shell" },
    json: { hljs: "json", label: "JSON" },
};

let loading: Promise<HLJSApi> | null = null;

/** highlight.js core + only these languages, loaded on first use so it stays out of the main bundle. */
function loadHighlighter() {
    loading ??= (async () => {
        const [core, xml, js, ts, php, py, cs, bash, json] = await Promise.all([
            import("highlight.js/lib/core"),
            import("highlight.js/lib/languages/xml"),
            import("highlight.js/lib/languages/javascript"),
            import("highlight.js/lib/languages/typescript"),
            import("highlight.js/lib/languages/php"),
            import("highlight.js/lib/languages/python"),
            import("highlight.js/lib/languages/csharp"),
            import("highlight.js/lib/languages/bash"),
            import("highlight.js/lib/languages/json"),
        ]);
        const hljs = core.default;
        // javascript before xml, so <script> blocks inside HTML are coloured as JavaScript.
        hljs.registerLanguage("javascript", js.default);
        hljs.registerLanguage("xml", xml.default);
        hljs.registerLanguage("typescript", ts.default);
        hljs.registerLanguage("php", php.default);
        hljs.registerLanguage("python", py.default);
        hljs.registerLanguage("csharp", cs.default);
        hljs.registerLanguage("bash", bash.default);
        hljs.registerLanguage("json", json.default);
        return hljs;
    })();
    return loading;
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Read-only code sample: language label, copy button, syntax colours that follow light / dark mode (code-highlight.css).
 * Shows the code plain until the highlighter has loaded. Long lines scroll sideways instead of wrapping.
 */
export function CodeBlock({ code, language, copy = true, className }: { code: string; language: CodeLanguage; copy?: boolean; className?: string }) {
    const [hljs, setHljs] = useState<HLJSApi | null>(null);
    useEffect(() => {
        let alive = true;
        void loadHighlighter().then((h) => alive && setHljs(() => h));
        return () => { alive = false; };
    }, []);
    const html = useMemo(() => {
        if (!hljs) return escapeHtml(code);
        try {
            return hljs.highlight(code, { language: LANGS[language].hljs, ignoreIllegals: true }).value;
        } catch {
            return escapeHtml(code);
        }
    }, [hljs, code, language]);

    return (
        <div className={cn("code-hl overflow-hidden rounded-md border border-border bg-secondary/60", className)}>
            <div className="flex items-center justify-between border-b border-border px-3 py-1">
                <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{LANGS[language].label}</span>
                {copy && <CopyButton size="icon-sm" variant="ghost" iconOnly text={code} aria-label={`Copy ${LANGS[language].label} code`} />}
            </div>
            <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-foreground"><code dangerouslySetInnerHTML={{ __html: html }} /></pre>
        </div>
    );
}
