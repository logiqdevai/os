/** Coarse file kind from a MIME type (icons, previews). Same groups as the Documents module (17 §8). */
export type FileTypeGroup = "image" | "video" | "audio" | "pdf" | "spreadsheet" | "presentation" | "archive" | "text" | "document" | "other";

const TEXT_EXTENSIONS = /\.(txt|md|markdown|csv|tsv|json|xml|ya?ml|log|ini|env|sql|html?|css|js|jsx|ts|tsx|py|rb|go|rs|java|kt|sh|php|cs)$/i;

export function fileTypeGroup(mime: string | null | undefined, filename?: string | null): FileTypeGroup {
    const m = (mime ?? "").toLowerCase();
    if (m.startsWith("image/")) return "image";
    if (m.startsWith("video/")) return "video";
    if (m.startsWith("audio/")) return "audio";
    if (m === "application/pdf") return "pdf";
    if (m.includes("spreadsheet") || m.includes("excel") || m === "text/csv" || m === "text/tab-separated-values") return "spreadsheet";
    if (m.includes("presentation") || m.includes("powerpoint")) return "presentation";
    if (m.includes("zip") || m.includes("compressed") || m.includes("tar")) return "archive";
    if (m.startsWith("text/") || m === "application/json" || m === "application/xml") return "text";
    if (m.includes("word") || m.includes("document")) return "document";
    if (filename && TEXT_EXTENSIONS.test(filename)) return "text";
    return "other";
}

/**
 * How the shared viewer shows a file:
 * - `image`, `pdf`, `video`, `audio`: the browser itself
 * - `csv`: a table (CSV / TSV), `markdown`, `code` (coloured), `text`: loaded as text
 * - `docx`: rendered in the browser (Word documents)
 * - `sheet`: rendered in the browser (Excel / OpenDocument spreadsheets)
 * - `office`: other Office files (PowerPoint, legacy Word), only through Microsoft's online viewer on a public link
 * - `none`: no preview, download only
 */
export type PreviewKind = "image" | "pdf" | "video" | "audio" | "csv" | "markdown" | "code" | "text" | "docx" | "sheet" | "office" | "none";

const ext = (filename?: string | null) => (/\.([a-z0-9]+)$/i.exec(filename ?? "")?.[1] ?? "").toLowerCase();

export function previewKind(mime: string | null | undefined, filename?: string | null): PreviewKind {
    const m = (mime ?? "").toLowerCase();
    const e = ext(filename);
    const group = fileTypeGroup(mime, filename);
    if (group === "image" || group === "pdf" || group === "video" || group === "audio") return group;
    if (e === "csv" || e === "tsv" || m === "text/csv" || m === "text/tab-separated-values") return "csv";
    if (e === "md" || e === "markdown" || m === "text/markdown") return "markdown";
    if (e === "docx" || m === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "docx";
    if (["xlsx", "xlsm", "xls", "ods"].includes(e) || m.includes("spreadsheetml") || m === "application/vnd.ms-excel" || m === "application/vnd.oasis.opendocument.spreadsheet") return "sheet";
    if (["pptx", "ppt", "pps", "ppsx", "doc"].includes(e) || m.includes("presentationml") || m === "application/vnd.ms-powerpoint" || m === "application/msword") return "office";
    if (codeLanguageOf(filename)) return "code";
    if (group === "text") return "text";
    return "none";
}

/** Languages the code viewer colours, by file extension (see CodeBlock). */
const CODE_LANGUAGES = { json: "json", js: "javascript", jsx: "javascript", mjs: "javascript", ts: "typescript", tsx: "typescript", py: "python", php: "php", cs: "csharp", sh: "bash", html: "html", htm: "html", xml: "html" } as const;
export type PreviewCodeLanguage = (typeof CODE_LANGUAGES)[keyof typeof CODE_LANGUAGES];
export const codeLanguageOf = (filename?: string | null): PreviewCodeLanguage | null => CODE_LANGUAGES[ext(filename) as keyof typeof CODE_LANGUAGES] ?? null;

/** Kinds the shared viewer can show (everything except `none`). */
export const isPreviewable = (mime: string | null | undefined, filename?: string | null) => previewKind(mime, filename) !== "none";

/** True when a URL can be fetched from the internet (needed by online viewers): not localhost or a private network. */
export function isPublicUrl(url: string) {
    try {
        const { protocol, hostname } = new URL(url);
        if (protocol !== "https:") return false;
        return !(hostname === "localhost" || hostname.endsWith(".local") || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname));
    } catch {
        return false;
    }
}
