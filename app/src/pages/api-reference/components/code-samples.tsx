import { useState } from "react";
import { CodeBlock, type CodeLanguage } from "@/components/ui/code-block";
import { cn } from "@/lib/utils";
import type { ApiOperation } from "@/features/api-reference/interfaces/api-reference.interfaces";
import { MethodBadge } from "./method-badge";

type Sample = { id: string; label: string; language: CodeLanguage; code: string };
const LANG_KEY = "api-reference:language";

/** Path with each `{param}` filled with a readable placeholder, plus the required query parameters. */
function exampleUrl(op: ApiOperation) {
    const path = op.path.replace(/\{(\w+)\}/g, (_, name: string) => {
        const p = op.parameters.path.find((x) => x.name === name);
        return p?.schema.format === "uuid" ? "3f2b8c1e-7a4d-4e9b-9c2a-5d6e7f8a9b0c" : name.toUpperCase();
    });
    const query = op.parameters.query.filter((q) => q.required).map((q) => `${q.name}=${encodeURIComponent(String(q.schema.enum?.[0] ?? q.schema.default ?? "value"))}`);
    return `${op.base_url}${path}${query.length ? `?${query.join("&")}` : ""}`;
}

const json = (v: unknown, indent = 2) => JSON.stringify(v, null, indent);
const pyLiteral = (v: unknown) => json(v, 4).replace(/\btrue\b/g, "True").replace(/\bfalse\b/g, "False").replace(/\bnull\b/g, "None");

function buildSamples(op: ApiOperation): Sample[] {
    const url = exampleUrl(op);
    const body = op.request_body;
    const isJson = body?.content_type === "application/json";
    const isMultipart = body?.content_type === "multipart/form-data";
    const hasBody = isJson && body?.example !== undefined;
    const auth = op.auth.required;

    const curl = [`curl -X ${op.method} "${url}"`];
    if (auth) curl.push(`  -H "Authorization: Bearer $LOGIQDEV_API_KEY"`);
    if (isJson) curl.push(`  -H "Content-Type: application/json"`);
    if (hasBody) curl.push(`  -d '${json(body!.example).replace(/'/g, "'\\''")}'`);
    if (isMultipart) curl.push(`  -F "file=@./document.pdf"`);

    const jsHeaders = [auth && `Authorization: \`Bearer \${process.env.LOGIQDEV_API_KEY}\``, isJson && `"Content-Type": "application/json"`].filter(Boolean);
    const js = [
        ...(isMultipart ? [`const form = new FormData();`, `form.append("file", file);`, ``] : []),
        `const response = await fetch("${url}", {`,
        `  method: "${op.method}",`,
        ...(jsHeaders.length ? [`  headers: {`, ...jsHeaders.map((h) => `    ${h},`), `  },`] : []),
        ...(hasBody ? [`  body: JSON.stringify(${json(body!.example).replace(/\n/g, "\n  ")}),`] : []),
        ...(isMultipart ? [`  body: form,`] : []),
        `});`,
        `const data = await response.json();`,
    ];

    const py = [
        `import os`,
        `import requests`,
        ``,
        `response = requests.${op.method.toLowerCase()}(`,
        `    "${url}",`,
        ...(auth ? [`    headers={"Authorization": f"Bearer {os.environ['LOGIQDEV_API_KEY']}"},`] : []),
        ...(hasBody ? [`    json=${pyLiteral(body!.example).replace(/\n/g, "\n    ")},`] : []),
        ...(isMultipart ? [`    files={"file": open("document.pdf", "rb")},`] : []),
        `)`,
        `data = response.json()`,
    ];

    const php = [
        `<?php`,
        `$ch = curl_init("${url}");`,
        `curl_setopt_array($ch, [`,
        `    CURLOPT_CUSTOMREQUEST => "${op.method}",`,
        `    CURLOPT_RETURNTRANSFER => true,`,
        `    CURLOPT_HTTPHEADER => [`,
        ...(auth ? [`        "Authorization: Bearer " . getenv("LOGIQDEV_API_KEY"),`] : []),
        ...(isJson ? [`        "Content-Type: application/json",`] : []),
        `    ],`,
        ...(hasBody ? [`    CURLOPT_POSTFIELDS => '${JSON.stringify(body!.example).replace(/'/g, "\\'")}',`] : []),
        ...(isMultipart ? [`    CURLOPT_POSTFIELDS => ["file" => new CURLFile("document.pdf")],`] : []),
        `]);`,
        `$data = json_decode(curl_exec($ch), true);`,
    ];

    return [
        { id: "curl", label: "cURL", language: "bash", code: curl.join(" \\\n") },
        { id: "javascript", label: "JavaScript", language: "javascript", code: js.join("\n") },
        { id: "python", label: "Python", language: "python", code: py.join("\n") },
        { id: "php", label: "PHP", language: "php", code: php.join("\n") },
    ];
}

/** Right column: the request in four languages (the choice is remembered) and the example response per status. */
export function CodeSamples({ op }: { op: ApiOperation }) {
    const samples = buildSamples(op);
    const [lang, setLangState] = useState(() => localStorage.getItem(LANG_KEY) ?? "curl");
    const setLang = (id: string) => {
        setLangState(id);
        localStorage.setItem(LANG_KEY, id);
    };
    const sample = samples.find((s) => s.id === lang) ?? samples[0];
    const withExamples = op.responses.filter((r) => r.example !== undefined);
    const [status, setStatus] = useState(withExamples[0]?.status);
    const response = withExamples.find((r) => r.status === status) ?? withExamples[0];

    return (
        <div className="space-y-5">
            <section aria-label="Request example" className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="flex items-center gap-2 border-b border-border px-3 py-2">
                    <MethodBadge method={op.method} compact />
                    <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-muted-foreground">{op.path}</code>
                </div>
                <div className="flex gap-1 overflow-x-auto border-b border-border px-2 py-1.5" role="tablist" aria-label="Language">
                    {samples.map((s) => (
                        <button
                            key={s.id}
                            type="button"
                            role="tab"
                            aria-selected={s.id === sample.id}
                            onClick={() => setLang(s.id)}
                            className={cn("rounded-md px-2.5 py-1 text-[12px] font-medium", s.id === sample.id ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground")}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>
                <CodeBlock code={sample.code} language={sample.language} className="rounded-none border-0 bg-transparent" />
            </section>

            {response && (
                <section aria-label="Response example" className="overflow-hidden rounded-xl border border-border bg-card">
                    <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
                        <span className="px-1.5 text-[12px] font-medium text-foreground">Response</span>
                        <span className="flex-1" />
                        {withExamples.map((r) => (
                            <button
                                key={r.status}
                                type="button"
                                onClick={() => setStatus(r.status)}
                                className={cn("rounded-md px-2 py-0.5 font-mono text-[11.5px]", r.status === response.status ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground")}
                            >
                                {r.status}
                            </button>
                        ))}
                    </div>
                    <CodeBlock code={json(response.example)} language="json" className="max-h-[480px] overflow-y-auto rounded-none border-0 bg-transparent" />
                </section>
            )}
        </div>
    );
}
