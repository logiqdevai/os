/** Coarse file kind from a MIME type (icons, previews). Same groups as the Documents module (17 §8). */
export type FileTypeGroup = "image" | "video" | "audio" | "pdf" | "spreadsheet" | "presentation" | "archive" | "text" | "document" | "other";

const TEXT_EXTENSIONS = /\.(txt|md|markdown|csv|tsv|json|xml|ya?ml|log|ini|env|sql|html?|css|js|jsx|ts|tsx|py|rb|go|rs|java|kt|sh)$/i;

export function fileTypeGroup(mime: string | null | undefined, filename?: string | null): FileTypeGroup {
    const m = (mime ?? "").toLowerCase();
    if (m.startsWith("image/")) return "image";
    if (m.startsWith("video/")) return "video";
    if (m.startsWith("audio/")) return "audio";
    if (m === "application/pdf") return "pdf";
    if (m.includes("spreadsheet") || m.includes("excel") || m === "text/csv") return "spreadsheet";
    if (m.includes("presentation") || m.includes("powerpoint")) return "presentation";
    if (m.includes("zip") || m.includes("compressed") || m.includes("tar")) return "archive";
    if (m.startsWith("text/") || m === "application/json" || m === "application/xml") return "text";
    if (m.includes("word") || m.includes("document")) return "document";
    if (filename && TEXT_EXTENSIONS.test(filename)) return "text";
    return "other";
}

/** Kinds the browser can show inline (image, PDF viewer, media players, text). */
export const isPreviewable = (mime: string | null | undefined, filename?: string | null) => {
    const g = fileTypeGroup(mime, filename);
    return g === "image" || g === "pdf" || g === "video" || g === "audio" || g === "text" || (g === "spreadsheet" && (mime === "text/csv" || /\.csv$/i.test(filename ?? "")));
};
