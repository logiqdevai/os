import { useEffect, useRef, useState } from "react";
import { ExternalLink, File as FileGlyph } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isPublicUrl } from "@/lib/file-type";
import { cn } from "@/lib/utils";

/** Rows and columns shown by the table viewers (CSV, spreadsheets); the rest is left for the download. */
export const GRID_MAX_ROWS = 1000;
const GRID_MAX_COLS = 60;

/** Read-only table of cell values (CSV, spreadsheets): sticky header row and row numbers. */
export function DataGridPreview({ rows, truncated, className }: { rows: string[][]; truncated?: boolean; className?: string }) {
    const cols = Math.min(GRID_MAX_COLS, Math.max(0, ...rows.map((r) => r.length)));
    if (!rows.length || !cols) return <p className="p-6 text-center text-[13px] text-muted-foreground">This sheet is empty.</p>;
    const [head, ...body] = rows;
    return (
        <div className={cn("max-h-[70vh] overflow-auto rounded-lg border border-border bg-card", className)}>
            <table className="min-w-full border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-secondary">
                    <tr>
                        <th className="w-10 border-b border-r border-border px-2 py-1.5 text-right font-normal text-muted-foreground">#</th>
                        {Array.from({ length: cols }, (_, i) => <th key={i} className="whitespace-nowrap border-b border-r border-border px-2 py-1.5 text-left font-medium text-foreground">{head?.[i] ?? ""}</th>)}
                    </tr>
                </thead>
                <tbody>
                    {body.map((r, ri) => (
                        <tr key={ri} className="hover:bg-secondary/60">
                            <td className="border-b border-r border-border-soft px-2 py-1 text-right tabular text-muted-foreground">{ri + 2}</td>
                            {Array.from({ length: cols }, (_, ci) => <td key={ci} className="max-w-80 truncate whitespace-nowrap border-b border-r border-border-soft px-2 py-1 text-foreground" title={r[ci] ?? ""}>{r[ci] ?? ""}</td>)}
                        </tr>
                    ))}
                </tbody>
            </table>
            {truncated && <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">Showing the first {GRID_MAX_ROWS} rows. Download the file to see everything.</p>}
        </div>
    );
}

async function fetchBuffer(src: string) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(String(res.status));
    return res.arrayBuffer();
}

/** Links inside rendered documents: keep only web, mail and in-page links (never `javascript:`), open them in a new tab. */
function sanitizeLinks(root: HTMLElement) {
    root.querySelectorAll("a[href]").forEach((a) => {
        const href = a.getAttribute("href") ?? "";
        if (!/^(https?:|mailto:|#)/i.test(href)) a.removeAttribute("href");
        else if (!href.startsWith("#")) { a.setAttribute("target", "_blank"); a.setAttribute("rel", "noopener noreferrer"); }
    });
}

/** Word (.docx) rendered in the browser with docx-preview: pages, styles, tables and images, no upload anywhere. */
export function DocxPreview({ src, onError, className }: { src: string; onError: () => void; className?: string }) {
    const ref = useRef<HTMLDivElement>(null);
    const [ready, setReady] = useState(false);
    useEffect(() => {
        let cancelled = false;
        setReady(false);
        Promise.all([fetchBuffer(src), import("docx-preview")])
            .then(async ([buffer, docx]) => {
                if (cancelled || !ref.current) return;
                ref.current.innerHTML = "";
                await docx.renderAsync(buffer, ref.current, undefined, { inWrapper: true, breakPages: true, ignoreLastRenderedPageBreak: true, experimental: false, useBase64URL: true });
                if (cancelled || !ref.current) return;
                sanitizeLinks(ref.current);
                setReady(true);
            })
            .catch(() => !cancelled && onError());
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the file changes
    }, [src]);
    return (
        <div className={cn("relative max-h-[75vh] overflow-auto rounded-lg border border-border bg-muted [&_.docx-wrapper]:bg-transparent [&_.docx-wrapper]:p-4 sm:[&_.docx-wrapper]:p-6", className)}>
            {!ready && <Skeleton className="absolute inset-4 h-[55vh]" />}
            {/* docx-preview paints its own paper pages; the area around them follows the theme. */}
            <div ref={ref} className="[&_.docx-wrapper]:bg-transparent [&_.docx-wrapper]:p-4 [&_.docx-wrapper>section.docx]:mb-4 [&_.docx-wrapper>section.docx]:shadow-md" />
        </div>
    );
}

/** Excel / OpenDocument spreadsheets rendered in the browser with SheetJS: one tab per sheet, values as shown in Excel. */
export function SheetPreview({ src, onError, className }: { src: string; onError: () => void; className?: string }) {
    const [sheets, setSheets] = useState<{ name: string; rows: string[][]; truncated: boolean }[] | null>(null);
    const [active, setActive] = useState(0);
    useEffect(() => {
        let cancelled = false;
        setSheets(null);
        setActive(0);
        Promise.all([fetchBuffer(src), import("xlsx")])
            .then(([buffer, XLSX]) => {
                const wb = XLSX.read(buffer, { type: "array", sheetRows: GRID_MAX_ROWS + 1, cellDates: true });
                const out = wb.SheetNames.map((name) => {
                    const rows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[name], { header: 1, raw: false, defval: "", blankrows: false });
                    return { name, rows: rows.slice(0, GRID_MAX_ROWS).map((r) => r.map((v) => String(v ?? ""))), truncated: rows.length > GRID_MAX_ROWS };
                });
                if (!cancelled) setSheets(out);
            })
            .catch(() => !cancelled && onError());
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the file changes
    }, [src]);
    if (!sheets) return <Skeleton className={cn("h-[60vh] w-full rounded-lg", className)} />;
    const sheet = sheets[active];
    return (
        <div className={cn("space-y-2", className)}>
            {sheets.length > 1 && (
                <div role="tablist" aria-label="Sheets" className="flex gap-1 overflow-x-auto">
                    {sheets.map((s, i) => (
                        <Button key={s.name} role="tab" aria-selected={i === active} size="sm" variant={i === active ? "secondary" : "ghost"} onClick={() => setActive(i)}>{s.name}</Button>
                    ))}
                </div>
            )}
            {sheet && <DataGridPreview rows={sheet.rows} truncated={sheet.truncated} />}
        </div>
    );
}

/**
 * PowerPoint and legacy Word files: browsers cannot render them, so the preview uses Microsoft's free Office viewer,
 * which fetches the file through the short-lived signed link. Only offered when that link is reachable from the
 * internet, and only after a click (the file is then read by Microsoft).
 */
export function OfficeOnlinePreview({ src, className }: { src: string; className?: string }) {
    const [on, setOn] = useState(false);
    const reachable = isPublicUrl(src);
    if (on && reachable) {
        return <iframe src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(src)}`} title="Office preview" className={cn("h-[75vh] w-full rounded-lg border border-border bg-card", className)} />;
    }
    return (
        <div className={cn("flex min-h-[40vh] flex-col items-center justify-center gap-3 rounded-lg border border-border bg-muted/40 p-8 text-center", className)}>
            <FileGlyph className="size-10 text-muted-foreground" aria-hidden />
            {reachable ? (
                <>
                    <p className="max-w-md text-[13px] text-muted-foreground">Office files like this one are previewed with Microsoft Office Online. Microsoft reads the file through a link that expires in a few minutes.</p>
                    <Button variant="outline" size="sm" onClick={() => setOn(true)}><ExternalLink /> Preview with Office Online</Button>
                </>
            ) : (
                <p className="max-w-md text-[13px] text-muted-foreground">This Office file can only be previewed when the server is reachable from the internet. Download it to open it.</p>
            )}
        </div>
    );
}
