import { useEffect, useState } from "react";
import { Download, File as FileIcon, Loader2, Lock, ShieldAlert } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { decryptFile, type EncryptedFileRef } from "@/lib/e2ee/crypto";
import * as admin from "@/features/messaging/services/messaging-admin.services";
import type { Message, MessageAttachment } from "@/features/messaging/interfaces/messaging.interfaces";
import { toast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { MessageBody } from "../message-body";
import { tokensToText } from "@/pages/messages/utils/message-body";
import { MediaPlayer, MessageAttachments, SnippetCard, isAudioKind, type SnippetEditTarget } from "../message-attachments";
import { isSnippetFile } from "@/pages/messages/utils/snippets";
import { formatBytes } from "../pending-attachments";
import { MessageRecordShares } from "../record-shares";
import { useDecryptedMessage, useE2EE, type DecryptState } from "./e2ee-context";
import { apiUrl } from "@/lib/api-url";

/** Download an encrypted file (ciphertext from 17 Documents) and decrypt it in the browser. */
async function fetchDecrypted(attachmentId: string, ref: EncryptedFileRef) {
    const url = await admin.getAttachmentUrl({ id: attachmentId, disposition: "attachment" });
    const res = await fetch(apiUrl(url.path));
    if (!res.ok) throw new Error("The file could not be downloaded");
    return decryptFile(await res.arrayBuffer(), ref);
}

function EncryptedImage({ attachmentId, file }: { attachmentId: string; file: EncryptedFileRef }) {
    const [src, setSrc] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let url: string | null = null;
        let alive = true;
        fetchDecrypted(attachmentId, file)
            .then((blob) => { if (alive) setSrc((url = URL.createObjectURL(blob))); })
            .catch(() => alive && setFailed(true));
        return () => { alive = false; if (url) URL.revokeObjectURL(url); };
    }, [attachmentId, file]);
    if (failed) return null;
    if (!src) return <Skeleton className="h-40 w-56 rounded-md" />;
    return (
        <a href={src} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border border-border bg-secondary">
            <img src={src} alt={file.name} className="max-h-64 max-w-full object-contain sm:max-w-sm" />
        </a>
    );
}

/** Video / audio clip of an encrypted message: decrypted on this device, then played from memory. */
function EncryptedMedia({ attachmentId, file, onDownload }: { attachmentId: string; file: EncryptedFileRef; onDownload: () => void }) {
    const [src, setSrc] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let url: string | null = null;
        let alive = true;
        fetchDecrypted(attachmentId, file)
            .then((blob) => { if (alive) setSrc((url = URL.createObjectURL(file.mime ? new Blob([blob], { type: file.mime }) : blob))); })
            .catch(() => alive && setFailed(true));
        return () => { alive = false; if (url) URL.revokeObjectURL(url); };
    }, [attachmentId, file]);
    if (failed) return null;
    if (!src) return <Skeleton className={cn("w-full max-w-md rounded-lg", file.kind === "VIDEO" ? "aspect-video" : "h-20")} />;
    return <MediaPlayer kind={file.kind} src={src} name={file.name} size={file.size} onDownload={onDownload} />;
}

/** Files of an encrypted message: real names and keys come from the decrypted payload; bytes are decrypted on download. */
export function EncryptedAttachments({ files, rows, onEditSnippet }: { files: EncryptedFileRef[]; rows: MessageAttachment[]; onEditSnippet?: (target: SnippetEditTarget) => void }) {
    const [busy, setBusy] = useState<string | null>(null);
    const idOf = (f: EncryptedFileRef) => rows.find((r) => r.document_id === f.document_id)?.id;
    const download = async (f: EncryptedFileRef) => {
        const id = idOf(f);
        if (!id) return;
        setBusy(f.document_id);
        try {
            const blob = await fetchDecrypted(id, f);
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = f.name;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
        } catch (e) {
            toast({ title: "Could not open the file", description: getApiErrorMessage(e), variant: "destructive" });
        } finally {
            setBusy(null);
        }
    };
    const images = files.filter((f) => f.kind === "IMAGE" && idOf(f));
    const media = files.filter((f) => (f.kind === "VIDEO" || isAudioKind(f.kind)) && idOf(f));
    const snippets = files.filter((f) => !images.includes(f) && !media.includes(f) && idOf(f) && isSnippetFile(f.name, f.mime, f.size));
    const others = files.filter((f) => !images.includes(f) && !media.includes(f) && !snippets.includes(f));
    return (
        <div className="mt-1 space-y-1.5">
            {images.length > 0 && <div className="flex flex-wrap gap-2">{images.map((f) => <EncryptedImage key={f.document_id} attachmentId={idOf(f)!} file={f} />)}</div>}
            {media.map((f) => <EncryptedMedia key={f.document_id} attachmentId={idOf(f)!} file={f} onDownload={() => void download(f)} />)}
            {snippets.map((f) => (
                <SnippetCard
                    key={f.document_id}
                    name={f.name}
                    size={f.size}
                    onDownload={() => void download(f)}
                    onEdit={onEditSnippet && ((text) => onEditSnippet({ attachmentId: idOf(f)!, name: f.name, text }))}
                    load={async () => (await fetchDecrypted(idOf(f)!, f)).text()}
                />
            ))}
            {others.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                    {others.map((f) => (
                        <li key={f.document_id}>
                            <button
                                type="button"
                                onClick={() => void download(f)}
                                disabled={busy === f.document_id || !idOf(f)}
                                className="flex max-w-xs items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-left text-xs text-foreground hover:border-border-strong disabled:opacity-60"
                                aria-label={`Download ${f.name}`}
                            >
                                <FileIcon className="size-4 shrink-0 text-muted-foreground" />
                                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                                <span className="shrink-0 text-muted-foreground tabular">{formatBytes(f.size)}</span>
                                {busy === f.document_id ? <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" /> : <Download className="size-3.5 shrink-0 text-muted-foreground" />}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

const PLACEHOLDER: Record<string, string> = {
    locked: "Encrypted message. Unlock encryption to read it.",
    not_set_up: "Encrypted message. Set up encryption to read encrypted messages.",
    no_key: "Encrypted message. You don't have the key for this part of the conversation.",
    error: "This encrypted message could not be opened.",
    unsupported: "Encrypted message. This browser cannot open encrypted messages.",
};

/** Placeholder for an encrypted message this device cannot show (with the action that fixes it). */
export function EncryptedPlaceholder({ state, className }: { state: DecryptState; className?: string }) {
    const { openDialog } = useE2EE();
    if (state.status === "pending") return <span className={cn("inline-flex items-center gap-1.5 text-[13px] text-muted-foreground", className)}><Loader2 className="size-3.5 animate-spin" /> Decrypting…</span>;
    const action = state.status === "locked" ? "Unlock" : state.status === "not_set_up" ? "Set up" : null;
    return (
        <span className={cn("inline-flex flex-wrap items-center gap-1.5 text-[13px] italic text-muted-foreground", className)}>
            <Lock className="size-3.5 shrink-0" />
            {PLACEHOLDER[state.status] ?? PLACEHOLDER.error}
            {action && <button type="button" className="not-italic font-medium text-primary hover:underline" onClick={() => openDialog()}>{action}</button>}
        </span>
    );
}

/** Body and / or files of any message: plain ones as before, encrypted ones decrypted on this device. */
/** `onEditSnippet`: the author can edit the message's snippets (12 §22). */
export function MessageContent({ message: m, bodyClassName, pending, showAttachments = true, attachmentsOnly, onEditSnippet }: { message: Message; bodyClassName?: string; pending?: boolean; showAttachments?: boolean; attachmentsOnly?: boolean; onEditSnippet?: (target: SnippetEditTarget) => void }) {
    const state = useDecryptedMessage(m);
    const showBody = !attachmentsOnly;
    const showFiles = showAttachments || attachmentsOnly;
    if (state.status === "plain") {
        return (
            <>
                {showBody && <MessageBody body={m.body} className={bodyClassName} />}
                {showFiles && m.attachments.length > 0 && <MessageAttachments attachments={m.attachments} pending={pending} onEditSnippet={onEditSnippet} />}
                {showFiles && <MessageRecordShares shares={m.record_shares ?? []} />}
            </>
        );
    }
    if (state.status !== "ok") return showBody ? <EncryptedPlaceholder state={state} /> : null;
    const local = m.local_plain;
    return (
        <>
            {showBody && state.body && <MessageBody body={state.body} className={bodyClassName} />}
            {showBody && !state.verified && <span className="flex items-center gap-1 text-[11px] text-warning"><ShieldAlert className="size-3" /> The sender's signature could not be verified.</span>}
            {showFiles && (local
                ? local.attachments.length > 0 && <MessageAttachments attachments={local.attachments.map((a) => ({ id: a.document_id, document_id: a.document_id, kind: a.kind, file_name: a.file_name, mime_type: a.mime_type, size_bytes: a.size_bytes }))} pending />
                : state.attachments.length > 0 && <EncryptedAttachments files={state.attachments} rows={m.attachments} onEditSnippet={onEditSnippet} />)}
            {showFiles && <MessageRecordShares shares={state.records} />}
        </>
    );
}

/** One-line text of a message for previews (inbox replies, pins). */
export function MessagePreviewText({ message: m }: { message: Message }) {
    const state = useDecryptedMessage(m);
    const shared = (n: number) => (n ? `Shared ${n === 1 ? "an item" : `${n} items`}` : "");
    if (state.status === "plain") return <>{m.body_plain || m.body || shared(m.record_shares?.length ?? 0)}</>;
    if (state.status === "ok") return <>{tokensToText(state.body).text || shared(state.records.length)}</>;
    return <span className="inline-flex items-center gap-1 italic"><Lock className="size-3" /> Encrypted message</span>;
}
