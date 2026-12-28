/** 12 — text snippets: types, auto-detection and file names (shared by the snippet dialog and message previews). */

/** Snippet types: label and file extension. "auto" guesses from the content. */
export const SNIPPET_TYPES: { value: string; label: string; ext: string }[] = [
    { value: "auto", label: "Auto Detect Type", ext: "" },
    { value: "text", label: "Plain Text", ext: "txt" },
    { value: "bash", label: "Shell (Bash)", ext: "sh" },
    { value: "c", label: "C", ext: "c" },
    { value: "cpp", label: "C++", ext: "cpp" },
    { value: "csharp", label: "C#", ext: "cs" },
    { value: "css", label: "CSS", ext: "css" },
    { value: "csv", label: "CSV", ext: "csv" },
    { value: "dart", label: "Dart", ext: "dart" },
    { value: "diff", label: "Diff", ext: "diff" },
    { value: "dockerfile", label: "Dockerfile", ext: "dockerfile" },
    { value: "elixir", label: "Elixir", ext: "ex" },
    { value: "go", label: "Go", ext: "go" },
    { value: "graphql", label: "GraphQL", ext: "graphql" },
    { value: "html", label: "HTML", ext: "html" },
    { value: "ini", label: "INI", ext: "ini" },
    { value: "java", label: "Java", ext: "java" },
    { value: "javascript", label: "JavaScript", ext: "js" },
    { value: "json", label: "JSON", ext: "json" },
    { value: "jsx", label: "JSX", ext: "jsx" },
    { value: "kotlin", label: "Kotlin", ext: "kt" },
    { value: "less", label: "Less", ext: "less" },
    { value: "lua", label: "Lua", ext: "lua" },
    { value: "markdown", label: "Markdown", ext: "md" },
    { value: "objectivec", label: "Objective-C", ext: "m" },
    { value: "perl", label: "Perl", ext: "pl" },
    { value: "php", label: "PHP", ext: "php" },
    { value: "powershell", label: "PowerShell", ext: "ps1" },
    { value: "prisma", label: "Prisma", ext: "prisma" },
    { value: "python", label: "Python", ext: "py" },
    { value: "r", label: "R", ext: "r" },
    { value: "ruby", label: "Ruby", ext: "rb" },
    { value: "rust", label: "Rust", ext: "rs" },
    { value: "scala", label: "Scala", ext: "scala" },
    { value: "scss", label: "SCSS", ext: "scss" },
    { value: "sql", label: "SQL", ext: "sql" },
    { value: "swift", label: "Swift", ext: "swift" },
    { value: "toml", label: "TOML", ext: "toml" },
    { value: "tsx", label: "TSX", ext: "tsx" },
    { value: "typescript", label: "TypeScript", ext: "ts" },
    { value: "vb", label: "Visual Basic", ext: "vb" },
    { value: "xml", label: "XML", ext: "xml" },
    { value: "yaml", label: "YAML", ext: "yaml" },
];

/** Best guess of the snippet type from its content (good enough to name the file). */
export function detectSnippetType(code: string): string {
    const t = code.trim();
    if (!t) return "text";
    if (/^[[{]/.test(t)) {
        try {
            JSON.parse(t);
            return "json";
        } catch { /* not JSON */ }
    }
    if (/^<\?php/.test(t)) return "php";
    if (/^<\?xml/.test(t)) return "xml";
    if (/^<!doctype html|<html[\s>]|<(div|body|head|span|p|a)\b/i.test(t)) return "html";
    if (/^#!.*\b(bash|sh|zsh)\b/.test(t)) return "bash";
    if (/^#!.*\bpython/.test(t)) return "python";
    if (/^diff --git|^@@ .* @@/m.test(t)) return "diff";
    if (/^FROM\s+\S+/m.test(t) && /^(RUN|CMD|COPY|WORKDIR)\s/m.test(t)) return "dockerfile";
    if (/^\s*(model|enum|datasource|generator)\s+\w+\s*\{/m.test(t)) return "prisma";
    if (/\b(SELECT|INSERT INTO|UPDATE|DELETE FROM|CREATE TABLE|ALTER TABLE)\b/i.test(t) && /\b(FROM|INTO|TABLE|SET|WHERE)\b/i.test(t)) return "sql";
    if (/^\s*(def|class)\s+\w+.*:\s*$/m.test(t) || /^\s*(import|from)\s+\w+(\.\w+)*(\s+import\s+.+)?\s*$/m.test(t) && /:\s*$/m.test(t)) return "python";
    if (/^\s*package\s+main\b/m.test(t) || /\bfunc\s+\w+\(.*\)\s*\{/.test(t)) return "go";
    if (/\bfn\s+\w+\(.*\)(\s*->\s*[\w<>]+)?\s*\{/.test(t) && /\blet\s+(mut\s+)?\w+/.test(t)) return "rust";
    if (/^\s*(public|private)\s+(static\s+)?(class|void)\b/m.test(t)) return "java";
    if (/^\s*using\s+System\b/m.test(t) || /\bnamespace\s+[\w.]+\s*[{;]/.test(t) && /\bpublic\s+class\b/.test(t)) return "csharp";
    if (/^\s*#include\s*[<"]/m.test(t)) return /\bstd::|\bcout\b|\bclass\b/.test(t) ? "cpp" : "c";
    if (/\b(interface|type)\s+\w+\s*(=|\{)|:\s*(string|number|boolean)\b|\bas\s+const\b/.test(t)) return /<[A-Z]\w*[\s/>]/.test(t) ? "tsx" : "typescript";
    if (/\b(const|let|var|function|=>|import .* from|require\()/.test(t)) return /<[A-Z]\w*[\s/>]/.test(t) ? "jsx" : "javascript";
    if (/^[\w.#:\-[\]="'\s,>*+~()]+\{[^}]*:[^}]*\}/m.test(t)) return "css";
    if (/^\s*[\w-]+:\s+.+$/m.test(t) && /^\s*-\s+\S/m.test(t) || /^---\s*$/m.test(t)) return "yaml";
    if (/^#{1,6}\s+\S/m.test(t) || /^\s*[-*]\s+\S/m.test(t) && /\[.+\]\(.+\)/.test(t)) return "markdown";
    if (/^\s*\$\s|\b(sudo|apt-get|npm|yarn|cd|echo|export)\s/m.test(t)) return "bash";
    return "text";
}

/** File name for a snippet: the title (with an extension added when it has none) or snippet.<ext>. */
export function snippetFileName(title: string, type: string, code: string) {
    const resolved = type === "auto" ? detectSnippetType(code) : type;
    const ext = SNIPPET_TYPES.find((t) => t.value === resolved)?.ext || "txt";
    const name = title.trim().replace(/[\\/:*?"<>|]+/g, "-");
    if (!name) return `snippet.${ext}`;
    return /\.[\w-]{1,12}$/.test(name) ? name : `${name}.${ext}`;
}

const SNIPPET_EXTS = new Set(SNIPPET_TYPES.map((t) => t.ext).filter(Boolean));
/** Largest text file shown inline as a snippet preview. */
export const SNIPPET_PREVIEW_MAX_BYTES = 512 * 1024;

/** A text / code file small enough to preview inline (snippets and similar uploads). */
export function isSnippetFile(name: string, mime: string | null | undefined, size: number | null | undefined) {
    if (size != null && size > SNIPPET_PREVIEW_MAX_BYTES) return false;
    const ext = (name.toLowerCase().split(".").pop() ?? "");
    if (mime?.startsWith("text/") && !["text/html", "text/csv"].includes(mime)) return true;
    return SNIPPET_EXTS.has(ext) && !["csv", "html"].includes(ext);
}

/** Type label for a snippet file ("TypeScript", "Plain Text"…). */
export const snippetTypeLabel = (name: string) => {
    const ext = name.toLowerCase().split(".").pop() ?? "";
    return SNIPPET_TYPES.find((t) => t.ext === ext)?.label ?? "Plain Text";
};
