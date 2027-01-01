import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, File as FileGlyph } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CodeBlock } from "@/components/ui/code-block";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DataGridPreview, DocxPreview, GRID_MAX_ROWS, OfficeOnlinePreview, SheetPreview } from "@/components/ui/file-preview-renderers";
import { Markdown } from "@/components/ui/markdown";
import { Skeleton } from "@/components/ui/skeleton";
import { parseDelimited } from "@/lib/csv";
import { codeLanguageOf, previewKind } from "@/lib/file-type";
import { cn } from "@/lib/utils";

export interface PreviewFile {
    id: string;
    name: string;
    mimetype: string | null;
    size?: number | null;
}

/** Text files larger than this are not loaded into the preview (download them instead). */
const TEXT_PREVIEW_MAX = 512 * 1024;
/** Office files rendered in the browser (Word, Excel) up to this size. */
const OFFICE_PREVIEW_MAX = 25 * 1024 * 1024;

const sizeLabel = (n: number | null | undefined) => {
    if (n === null || n === undefined) return null;
    if (n < 1024) return `${n} B`;
    const units = ["KB", "MB", "GB"];
    let v = n / 1024;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
};

/**
 * Inline preview of one file (`previewKind` in lib/file-type): images, PDFs (browser viewer), video, audio, CSV / TSV as a
 * table, Markdown, code (coloured), plain text, Word (.docx) and Excel / OpenDocument sheets rendered in the browser, and
 * other Office files through Microsoft's online viewer when the link is public. `getUrl` returns a short-lived inline
 * URL (signed: the browser cannot send the bearer header). Anything else shows a "no preview, download it" state.
 */
export function FilePreview({ file, getUrl, className }: { file: PreviewFile; getUrl: (file: PreviewFile) => Promise<string>; className?: string }) {
    const kind = previewKind(file.mimetype, file.name);
    const textLike = kind === "csv" || kind === "markdown" || kind === "code" || kind === "text";
    const limit = textLike ? TEXT_PREVIEW_MAX : kind === "docx" || kind === "sheet" ? OFFICE_PREVIEW_MAX : Infinity;
    const tooBig = (file.size ?? 0) > limit;
    const previewable = kind !== "none" && !tooBig;
    const [state, setState] = useState<{ id: string; src?: string; text?: string; error?: boolean } | null>(null);

    useEffect(() => {
        if (!previewable) return;
        let cancelled = false;
        getUrl(file)
            .then(async (src) => {
                let text: string | undefined;
                if (textLike) {
                    const res = await fetch(src);
                    if (!res.ok) throw new Error(String(res.status));
                    text = await res.text();
                }
                if (!cancelled) setState({ id: file.id, src, text });
            })
            .catch(() => !cancelled && setState({ id: file.id, error: true }));
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the file changes
    }, [file.id, previewable, textLike]);

    const current = state?.id === file.id ? state : null;
    const frame = cn("flex min-h-[40vh] items-center justify-center rounded-lg border border-border bg-muted/40", className);
    const failed = () => setState({ id: file.id, error: true });

    if (!previewable || current?.error) {
        return (
            <div className={cn(frame, "flex-col gap-3 p-8 text-center")}>
                <FileGlyph className="size-10 text-muted-foreground" aria-hidden />
                <p className="text-[13px] text-muted-foreground">
                    {current?.error ? "The preview could not be loaded." : tooBig ? "This file is too large to preview." : "No preview for this file type."} Download it to open it.
                </p>
            </div>
        );
    }
    if (!current?.src) return <Skeleton className={cn("h-[60vh] w-full rounded-lg", className)} />;
    const text = current.text ?? "";
    switch (kind) {
        case "csv": {
            const rows = parseDelimited(text, { delimiter: /\.tsv$/i.test(file.name) ? "\t" : undefined, maxRows: GRID_MAX_ROWS + 1 });
            return <DataGridPreview rows={rows.slice(0, GRID_MAX_ROWS)} truncated={rows.length > GRID_MAX_ROWS} className={className} />;
        }
        case "markdown":
            return <div className={cn("max-h-[70vh] overflow-auto rounded-lg border border-border bg-card p-4", className)}><Markdown source={text} /></div>;
        case "code": {
            const language = codeLanguageOf(file.name);
            return language ? <CodeBlock code={text} language={language} className={cn("max-h-[70vh] overflow-auto", className)} /> : null;
        }
        case "text":
            return <div className={cn("max-h-[70vh] overflow-auto rounded-lg border border-border bg-card p-4", className)}><pre className="whitespace-pre-wrap break-words font-mono text-xs text-foreground">{text}</pre></div>;
        case "docx":
            return <DocxPreview src={current.src} onError={failed} className={className} />;
        case "sheet":
            return <SheetPreview src={current.src} onError={failed} className={className} />;
        case "office":
            return <OfficeOnlinePreview src={current.src} className={className} />;
        case "image":
            return <div className={cn(frame, "p-2")}><img src={current.src} alt={file.name} className="max-h-[70vh] max-w-full rounded object-contain" onError={failed} /></div>;
        case "video":
            return <div className={cn(frame, "bg-black p-0")}><video src={current.src} controls className="max-h-[70vh] w-full rounded-lg" onError={failed} /></div>;
        case "audio":
            return <div className={cn(frame, "p-6")}><audio src={current.src} controls className="w-full max-w-md" onError={failed} /></div>;
        default:
            return <iframe src={current.src} title={file.name} className={cn("h-[70vh] w-full rounded-lg border border-border bg-card", className)} />;
    }
}

interface FilePreviewDialogProps {
    files: PreviewFile[];
    /** Index of the file shown; null = closed. */
    index: number | null;
    onIndexChange: (index: number | null) => void;
    getUrl: (file: PreviewFile) => Promise<string>;
    /** Secondary action: save the file. */
    onDownload?: (file: PreviewFile) => void;
}

/**
 * Shared file viewer (tasks, documents, any module with uploads): previews in place instead of downloading, arrows /
 * ←→ keys move between files, Download and "Open in new tab" are secondary actions.
 */
export function FilePreviewDialog({ files, index, onIndexChange, getUrl, onDownload }: FilePreviewDialogProps) {
    const file = index !== null ? files[index] : undefined;
    const many = files.length > 1;
    const go = (step: number) => { if (index !== null && many) onIndexChange((index + step + files.length) % files.length); };
    const openTab = async () => { if (file) window.open(await getUrl(file), "_blank", "noopener"); };
    return (
        <Dialog open={!!file} onOpenChange={(o) => !o && onIndexChange(null)}>
            <DialogContent
                confirmClose={false}
                className="flex max-h-[95vh] w-[calc(100vw-1rem)] max-w-5xl flex-col gap-3 p-4 sm:p-5"
                onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}
            >
                {file && (
                    <>
                        <div className="flex min-w-0 items-center gap-2 pr-8">
                            <div className="min-w-0 flex-1">
                                <DialogTitle className="truncate text-sm font-medium" title={file.name}>{file.name}</DialogTitle>
                                <DialogDescription className="text-xs">
                                    {[sizeLabel(file.size), many ? `${(index ?? 0) + 1} of ${files.length}` : null].filter(Boolean).join(" · ") || "File preview"}
                                </DialogDescription>
                            </div>
                            <Button variant="ghost" size="icon-sm" aria-label="Open in new tab" onClick={() => void openTab()}><ExternalLink /></Button>
                            {onDownload && <Button variant="outline" size="sm" onClick={() => onDownload(file)}><Download /> <span className="hidden sm:inline">Download</span></Button>}
                        </div>
                        <div className="relative min-h-0 flex-1 overflow-auto">
                            <FilePreview file={file} getUrl={getUrl} />
                            {many && (
                                <>
                                    <Button variant="secondary" size="icon" className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full shadow" aria-label="Previous file" onClick={() => go(-1)}><ChevronLeft /></Button>
                                    <Button variant="secondary" size="icon" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full shadow" aria-label="Next file" onClick={() => go(1)}><ChevronRight /></Button>
                                </>
                            )}
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
