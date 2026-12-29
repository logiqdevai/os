import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Download, Pencil, FileArchive, FileCode, FileImage, FileSpreadsheet, FileText, FileVideo, File as FileIcon, Mic, Music } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { environments } from "@/config/environments";
import { useAttachmentUrl, useOpenAttachment } from "@/features/messaging/hooks/use-messaging-admin";
import type { MessageAttachment } from "@/features/messaging/interfaces/messaging.interfaces";
import { cn } from "@/lib/utils";
import { formatBytes } from "./pending-attachments";
import { isSnippetFile, snippetTypeLabel } from "../utils/snippets";
import { highlightCode, snippetTypeFromName, useHighlighter } from "../utils/highlight";

/** Signed API paths (`/files/public/download/…`) → absolute URL on the API host. */
export const apiFileUrl = (path: string) => `${environments.API_URL.replace(/\/+$/, "")}${path}`;

const ICONS: Record<string, typeof FileIcon> = { IMAGE: FileImage, PDF: FileText, DOCUMENT: FileText, SPREADSHEET: FileSpreadsheet, VIDEO: FileVideo, AUDIO: Music, VOICE_MESSAGE: Mic, ARCHIVE: FileArchive };

export const isAudioKind = (kind: string) => kind === "AUDIO" || kind === "VOICE_MESSAGE";

function ImagePreview({ a }: { a: MessageAttachment }) {
    const url = useAttachmentUrl(a.id, "inline");
    if (url.isPending) return <Skeleton className="h-40 w-56 rounded-md" />;
    if (url.error || !url.data) return null;
    return (
        <a href={apiFileUrl(url.data.path)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-border bg-secondary">
            <img src={apiFileUrl(url.data.path)} alt={a.file_name} loading="lazy" className="max-h-64 max-w-full object-contain sm:max-w-sm" />
        </a>
    );
}

/** Video clip or audio clip / voice message player (also used for decrypted files of encrypted messages). */
export function MediaPlayer({ kind, src, name, size, onDownload }: { kind: string; src: string; name: string; size: number | null | undefined; onDownload?: () => void }) {
    if (kind === "VIDEO") {
        return (
            <div className="w-full max-w-md overflow-hidden rounded-lg border border-border bg-black">
                <video src={src} controls preload="metadata" playsInline className="aspect-video w-full object-contain" aria-label={name} />
            </div>
        );
    }
    return (
        <div className="flex w-full max-w-md flex-col gap-1.5 rounded-lg border border-border bg-card p-2.5">
            <div className="flex items-center gap-2 text-xs">
                {kind === "VOICE_MESSAGE" ? <Mic className="size-3.5 shrink-0 text-muted-foreground" /> : <Music className="size-3.5 shrink-0 text-muted-foreground" />}
                <span className="min-w-0 flex-1 truncate text-foreground">{name}</span>
                <span className="shrink-0 text-muted-foreground tabular">{formatBytes(size)}</span>
                {onDownload && (
                    <button type="button" onClick={onDownload} className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={`Download ${name}`}>
                        <Download className="size-3.5" />
                    </button>
                )}
            </div>
            <audio src={src} controls preload="metadata" className="h-9 w-full" aria-label={name} />
        </div>
    );
}

function AttachmentMedia({ a, onDownload }: { a: MessageAttachment; onDownload: () => void }) {
    const url = useAttachmentUrl(a.id, "inline");
    if (url.isPending) return <Skeleton className={cn("w-full max-w-md rounded-lg", a.kind === "VIDEO" ? "aspect-video" : "h-20")} />;
    if (url.error || !url.data) return null;
    return <MediaPlayer kind={a.kind} src={apiFileUrl(url.data.path)} name={a.file_name} size={a.size_bytes} onDownload={onDownload} />;
}

/** Snippets longer than this start collapsed (as in Slack), with a fade and "Show N more lines". */
const COLLAPSED_LINES = 15;
const LINE_PX = 20;

/** What the snippet editor needs to change a snippet of a message (12 §22). */
export interface SnippetEditTarget {
    attachmentId: string;
    name: string;
    text: string;
}

/**
 * Code / text snippet: file name, type, highlighted and line-numbered preview that expands, download, and Edit for the
 * author (`onEdit` gets the current text). `load` returns the text; remount (key) to load a new file.
 */
export function SnippetCard({ name, size, load, onDownload, onEdit }: { name: string; size: number | null | undefined; load: () => Promise<string>; onDownload?: () => void; onEdit?: (text: string) => void }) {
    const [text, setText] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const hljs = useHighlighter();
    useEffect(() => {
        let alive = true;
        load().then((t) => alive && setText(t), () => alive && setFailed(true));
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [name]);
    const code = text?.replace(/\n$/, "") ?? "";
    const lineCount = code ? code.split("\n").length : 0;
    const html = useMemo(() => (text === null ? "" : highlightCode(hljs, code, snippetTypeFromName(name))), [hljs, code, name, text]);
    const collapsible = lineCount > COLLAPSED_LINES;
    const clipped = collapsible && !expanded;
    return (
        <div className="code-hl w-full max-w-2xl overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs">
                <FileCode className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 truncate font-medium text-foreground">{name}</span>
                <span className="shrink-0 text-muted-foreground">{snippetTypeLabel(name)}{size != null && ` · ${formatBytes(size)}`}{lineCount > 0 && ` · ${lineCount} ${lineCount === 1 ? "line" : "lines"}`}</span>
                <span className="ml-auto flex shrink-0 items-center gap-0.5">
                    {/* @api POST /messaging/channels/:id/attachments · PATCH /messaging/messages/:id {replace_attachments} · @mcp messaging_messages_edit · @perm messaging.messages.post */}
                    {onEdit && text !== null && (
                        <button type="button" onClick={() => onEdit(text)} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={`Edit ${name}`} title="Edit snippet">
                            <Pencil className="size-3.5" />
                        </button>
                    )}
                    {onDownload && (
                        <button type="button" onClick={onDownload} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={`Download ${name}`}>
                            <Download className="size-3.5" />
                        </button>
                    )}
                </span>
            </div>
            {text === null ? (
                failed ? <p className="px-3 py-2 text-xs text-muted-foreground">The preview could not be loaded. Download the file to see it.</p> : <Skeleton className="m-3 h-16" />
            ) : (
                <>
                    <div className="relative">
                        <div
                            className={cn("flex overflow-x-auto bg-secondary/40 py-2 font-mono text-[12.5px] leading-5", expanded && "max-h-[40rem] overflow-y-auto")}
                            style={clipped ? { maxHeight: COLLAPSED_LINES * LINE_PX + 16, overflowY: "hidden" } : undefined}
                        >
                            <div aria-hidden className="sticky left-0 select-none bg-secondary/80 pl-3 pr-3 text-right text-muted-foreground">
                                {Array.from({ length: Math.max(1, lineCount) }, (_, i) => <div key={i}>{i + 1}</div>)}
                            </div>
                            <pre className="m-0 min-w-0 flex-1 whitespace-pre pr-3 text-foreground [tab-size:4]"><code dangerouslySetInnerHTML={{ __html: html || " " }} /></pre>
                        </div>
                        {clipped && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-card to-transparent" />}
                    </div>
                    {collapsible && (
                        <Button type="button" variant="ghost" size="sm" className="h-8 w-full rounded-none border-t border-border text-xs text-muted-foreground" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
                            {expanded ? <><ChevronUp /> Collapse</> : <><ChevronDown /> Show {lineCount - COLLAPSED_LINES} more {lineCount - COLLAPSED_LINES === 1 ? "line" : "lines"}</>}
                        </Button>
                    )}
                </>
            )}
        </div>
    );
}

function AttachmentSnippet({ a, onDownload, onEdit }: { a: MessageAttachment; onDownload: () => void; onEdit?: (target: SnippetEditTarget) => void }) {
    const url = useAttachmentUrl(a.id, "inline", true, a.document_id);
    if (url.isPending) return <Skeleton className="h-24 w-full max-w-2xl rounded-lg" />;
    if (url.error || !url.data) return null;
    const path = url.data.path;
    return (
        <SnippetCard
            name={a.file_name}
            size={a.size_bytes}
            onDownload={onDownload}
            onEdit={onEdit && ((text) => onEdit({ attachmentId: a.id, name: a.file_name, text }))}
            load={async () => {
                const res = await fetch(apiFileUrl(path));
                if (!res.ok) throw new Error("preview_failed");
                return res.text();
            }}
        />
    );
}

/**
 * Files of a message: image previews, players for video / audio clips and voice messages, code previews for snippets
 * (signed inline URL), and download chips for everything else. Files live in 17 Documents; every link is issued after
 * the channel read check (GET /messaging/attachments/:id/url).
 */
export function MessageAttachments({ attachments, pending, onEditSnippet }: { attachments: MessageAttachment[]; pending?: boolean; onEditSnippet?: (target: SnippetEditTarget) => void }) {
    const open = useOpenAttachment();
    const download = (a: MessageAttachment) =>
        open.mutate({ id: a.id, disposition: "attachment" }, { onSuccess: (r) => window.open(apiFileUrl(r.path), "_blank", "noopener") });
    const live = pending ? [] : attachments;
    const images = live.filter((a) => a.kind === "IMAGE");
    const media = live.filter((a) => a.kind === "VIDEO" || isAudioKind(a.kind));
    const snippets = live.filter((a) => !images.includes(a) && !media.includes(a) && isSnippetFile(a.file_name, a.mime_type, a.size_bytes));
    const others = attachments.filter((a) => !images.includes(a) && !media.includes(a) && !snippets.includes(a));
    return (
        <div className="mt-1 space-y-1.5">
            {images.length > 0 && <div className="flex flex-wrap gap-2">{images.map((a) => <ImagePreview key={a.id} a={a} />)}</div>}
            {media.map((a) => <AttachmentMedia key={a.id} a={a} onDownload={() => download(a)} />)}
            {snippets.map((a) => <AttachmentSnippet key={a.document_id} a={a} onDownload={() => download(a)} onEdit={onEditSnippet} />)}
            {others.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                    {others.map((a) => {
                        const Icon = ICONS[a.kind] ?? FileIcon;
                        return (
                            <li key={a.id}>
                                <button
                                    type="button"
                                    disabled={pending}
                                    onClick={() => download(a)}
                                    className="flex max-w-xs items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-left text-xs text-foreground hover:border-border-strong disabled:opacity-60"
                                    aria-label={`Download ${a.file_name}`}
                                >
                                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                                    <span className="min-w-0 flex-1 truncate">{a.file_name}</span>
                                    <span className="shrink-0 text-muted-foreground tabular">{formatBytes(a.size_bytes)}</span>
                                    <Download className="size-3.5 shrink-0 text-muted-foreground" />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
