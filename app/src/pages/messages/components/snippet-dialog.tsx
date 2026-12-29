import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Hash, Lock, LockKeyhole, Smile } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmojiPicker } from "@/components/ui/emoji-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { Textarea } from "@/components/ui/textarea";
import { useMyChannels } from "@/features/messaging/hooks/use-messaging";
import type { MyChannel } from "@/features/messaging/interfaces/messaging.interfaces";
import { cn } from "@/lib/utils";
import { PersonAvatar } from "./person-avatar";
import { SNIPPET_TYPES, detectSnippetType, snippetFileName } from "../utils/snippets";
import { detectWithHighlighter, highlightCode, snippetTypeFromName, useHighlighter } from "../utils/highlight";

export interface SnippetResult {
    file: File;
    message: string;
    /** Share it now in this conversation; false = attach it to the message being written instead. */
    share: boolean;
    channelId: string;
}

interface SnippetDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    channelId: string;
    onCreate?: (result: SnippetResult) => Promise<void> | void;
    /** Edit an existing snippet of a message instead: its file name and text. */
    edit?: { name: string; text: string };
    /** Edit mode: store the changed snippet (throws on failure so the dialog stays open). */
    onSave?: (file: File) => Promise<void> | void;
}

/** An edited snippet's name without the extension of its type (the type picker adds it back), and that type. */
function editStart(name: string) {
    const type = snippetTypeFromName(name);
    const ext = SNIPPET_TYPES.find((t) => t.value === type)?.ext;
    const title = ext && name.toLowerCase().endsWith(`.${ext}`) ? name.slice(0, -(ext.length + 1)) : name;
    return { title: title === "snippet" ? "" : title, type };
}

const MAX_CHARS = 1_000_000;

/**
 * Create snippet (or, with `edit`, change a snippet already sent — 12 §22: same editor, no message or sharing): a title, a type (auto-detected by default), the code with line numbers and optional wrapping, an
 * optional message and where to share it. The snippet is a text file attached to a message, so it follows the
 * conversation's posting rules and file policy (and encryption, in the current conversation).
 * @api POST /messaging/channels/:id/attachments · POST /messaging/channels/:id/messages
 */
export function SnippetDialog({ open, onOpenChange, channelId, onCreate, edit, onSave }: SnippetDialogProps) {
    const [title, setTitle] = useState("");
    const [type, setType] = useState("auto");
    const [code, setCode] = useState("");
    const [wrap, setWrap] = useState(false);
    const [message, setMessage] = useState("");
    const [share, setShare] = useState(true);
    const [target, setTarget] = useState(channelId);
    const [busy, setBusy] = useState(false);
    const [emojiOpen, setEmojiOpen] = useState(false);
    const gutterRef = useRef<HTMLDivElement>(null);
    const messageRef = useRef<HTMLTextAreaElement>(null);
    const channels = useMyChannels().data?.data;

    useEffect(() => {
        if (!open) return;
        const start = edit ? editStart(edit.name) : { title: "", type: "auto" };
        setTitle(start.title);
        setType(start.type);
        setCode(edit?.text.replace(/\n$/, "") ?? "");
        setWrap(false);
        setMessage("");
        setShare(true);
        setTarget(channelId);
        setBusy(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
    }, [open, channelId]);

    // Encrypted conversations other than this one are left out: the snippet would have to be encrypted for them.
    const targets = useMemo(
        () => (channels ?? []).filter((c) => c.status === "ACTIVE" && (c.id === channelId || !c.is_encrypted)),
        [channels, channelId],
    );
    const byId = useMemo(() => new Map(targets.map((c) => [c.id, c])), [targets]);
    const hljs = useHighlighter();
    const deferredCode = useDeferredValue(code);
    // Auto: quick content rules first, then highlight.js's own guess.
    const resolvedType = useMemo(() => {
        if (type !== "auto") return type;
        const quick = detectSnippetType(deferredCode);
        return quick !== "text" ? quick : (hljs && detectWithHighlighter(hljs, deferredCode)) || "text";
    }, [type, deferredCode, hljs]);
    const detected = type === "auto" && code.trim() ? SNIPPET_TYPES.find((t) => t.value === resolvedType) : undefined;
    const placeholderName = snippetFileName("", resolvedType);
    const lines = Math.max(1, code.split("\n").length);
    const highlighted = useMemo(() => highlightCode(hljs, deferredCode, resolvedType), [hljs, deferredCode, resolvedType]);
    const codeRef = useRef<HTMLPreElement>(null);

    const insertEmoji = (emoji: string) => {
        const el = messageRef.current;
        const start = el?.selectionStart ?? message.length;
        const end = el?.selectionEnd ?? start;
        setMessage(message.slice(0, start) + emoji + message.slice(end));
        setEmojiOpen(false);
        requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + emoji.length, start + emoji.length); });
    };

    const submit = async () => {
        if (!code.trim() || busy) return;
        const file = new File([code], snippetFileName(title, resolvedType), { type: "text/plain" });
        setBusy(true);
        try {
            if (edit) await onSave?.(file);
            else await onCreate?.({ file, message: message.trim(), share, channelId: share ? target : channelId });
            onOpenChange(false);
        } catch {
            // The error is shown by the caller (toast); keep the dialog open with the content.
        } finally {
            setBusy(false);
        }
    };

    const channelIcon = (c: MyChannel | undefined) => {
        if (!c) return null;
        if (c.kind === "DIRECT" || c.kind === "GROUP_DIRECT") {
            const p = c.participants[0];
            return <PersonAvatar size="sm" name={p?.name ?? c.label} src={p?.profile_photo_url ?? null} />;
        }
        if (c.is_encrypted) return <LockKeyhole className="size-4 text-success" />;
        return c.kind === "PRIVATE" ? <Lock className="size-4 text-muted-foreground" /> : <Hash className="size-4 text-muted-foreground" />;
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
            <DialogContent className="max-h-[92dvh] gap-5 overflow-y-auto sm:max-w-2xl" dirty={edit ? code !== edit.text.replace(/\n$/, "") : !!code.trim() || !!message.trim()}>
                <DialogHeader>
                    <DialogTitle className="text-xl">{edit ? "Edit snippet" : "Create snippet"}</DialogTitle>
                </DialogHeader>

                <div className="grid gap-4 sm:grid-cols-[1fr_16rem]">
                    <div className="space-y-1.5">
                        <Label htmlFor="snippet-title">Title (optional)</Label>
                        <Input id="snippet-title" value={title} onChange={(e) => setTitle(e.target.value.slice(0, 200))} placeholder={placeholderName} className="rounded-lg" />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="snippet-type">Type</Label>
                        <SearchableSelect
                            id="snippet-type"
                            value={type}
                            onChange={setType}
                            groups={[{ heading: "", options: SNIPPET_TYPES.map((t) => ({ value: t.value, label: t.label, keywords: t.ext })) }]}
                            searchPlaceholder="Search types"
                            className="rounded-lg"
                            aria-label="Snippet type"
                        />
                        {detected && <p className="text-xs text-muted-foreground">Detected: {detected.label}</p>}
                    </div>
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor="snippet-content">Content</Label>
                    <div className="code-hl flex h-64 overflow-hidden rounded-lg border border-input bg-background focus-within:ring-1 focus-within:ring-ring">
                        {!wrap && (
                            <div ref={gutterRef} aria-hidden className="select-none overflow-hidden border-r border-border bg-secondary/60 px-2 py-2 text-right font-mono text-[13px] leading-5 text-muted-foreground">
                                {Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}
                            </div>
                        )}
                        {/* Highlighted copy under a transparent textarea: the colours show through, typing stays native. */}
                        <div className="relative min-w-0 flex-1">
                            <pre
                                ref={codeRef}
                                aria-hidden
                                className={cn("pointer-events-none absolute inset-0 m-0 overflow-hidden px-3 py-2 font-mono text-[13px] leading-5 text-foreground [tab-size:4]", wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre")}
                            >
                                <code dangerouslySetInnerHTML={{ __html: `${highlighted}\n` }} />
                            </pre>
                            <textarea
                                id="snippet-content"
                                value={code}
                                autoFocus
                                spellCheck={false}
                                autoCapitalize="off"
                                autoCorrect="off"
                                wrap={wrap ? "soft" : "off"}
                                onChange={(e) => setCode(e.target.value.slice(0, MAX_CHARS))}
                                onScroll={(e) => {
                                    const el = e.currentTarget;
                                    if (gutterRef.current) gutterRef.current.scrollTop = el.scrollTop;
                                    if (codeRef.current) { codeRef.current.scrollTop = el.scrollTop; codeRef.current.scrollLeft = el.scrollLeft; }
                                }}
                                onKeyDown={(e) => {
                                    // Tab indents instead of leaving the field.
                                    if (e.key === "Tab" && !e.shiftKey) {
                                        e.preventDefault();
                                        const el = e.currentTarget;
                                        const s = el.selectionStart;
                                        const next = code.slice(0, s) + "  " + code.slice(el.selectionEnd);
                                        setCode(next);
                                        requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
                                    }
                                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); }
                                }}
                                className={cn(
                                    "absolute inset-0 size-full resize-none bg-transparent px-3 py-2 font-mono text-[13px] leading-5 text-transparent caret-foreground outline-none [tab-size:4] selection:bg-primary/25 selection:text-transparent",
                                    wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre",
                                )}
                            />
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Checkbox id="snippet-wrap" checked={wrap} onCheckedChange={(v) => setWrap(v === true)} />
                        <Label htmlFor="snippet-wrap" className="font-normal">Wrap</Label>
                    </div>
                </div>

                {edit ? (
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" className="h-10" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
                        <Button type="button" className="h-10" onClick={() => void submit()} disabled={!code.trim()} loading={busy}>Save changes</Button>
                    </div>
                ) : (
                <>
                <div className="rounded-lg border border-input bg-background focus-within:ring-1 focus-within:ring-ring">
                    <Textarea
                        ref={messageRef}
                        value={message}
                        onChange={(e) => setMessage(e.target.value.slice(0, 4000))}
                        placeholder="Add a message, if you’d like."
                        aria-label="Message"
                        rows={3}
                        className="min-h-20 resize-none border-0 bg-transparent px-3 py-2 shadow-none focus-visible:ring-0"
                    />
                    <div className="flex items-center gap-0.5 px-1.5 pb-1.5">
                        <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
                            <PopoverTrigger asChild>
                                <Button type="button" variant="ghost" size="icon-sm" aria-label="Add emoji"><Smile /></Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto border-0 bg-transparent p-0 shadow-none" align="start" side="top">
                                <EmojiPicker onSelect={insertEmoji} />
                            </PopoverContent>
                        </Popover>
                    </div>
                </div>

                <div className="space-y-2">
                    <div className="flex items-center gap-2">
                        <Checkbox id="snippet-share" checked={share} onCheckedChange={(v) => setShare(v === true)} />
                        <Label htmlFor="snippet-share" className="font-normal">Share this file</Label>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                        {share ? (
                            <SearchableSelect
                                value={target}
                                onChange={setTarget}
                                groups={[{ heading: "", options: targets.map((c) => ({ value: c.id, label: c.label, keywords: c.kind })) }]}
                                searchPlaceholder="Search conversations"
                                emptyText="No conversation found"
                                aria-label="Conversation to share in"
                                className="h-10 flex-1 rounded-lg"
                                renderIcon={(id) => channelIcon(byId.get(id))}
                            />
                        ) : (
                            <p className="flex h-10 flex-1 items-center text-[13px] text-muted-foreground">The snippet is added to the message you are writing, so you can send it later.</p>
                        )}
                        <Button type="button" className="h-10" onClick={() => void submit()} disabled={!code.trim()} loading={busy}>Create Snippet</Button>
                    </div>
                </div>
                </>
                )}
            </DialogContent>
        </Dialog>
    );
}
