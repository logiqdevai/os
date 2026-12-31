import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlarmClock, Bookmark, BookmarkCheck, CalendarClock, ChevronRight, Flag, Forward, LifeBuoy, ListTodo, Lock, MessageSquareReply, MoreHorizontal, Pencil, Pin, PinOff, SmilePlus, Timer, TimerOff, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/hooks/use-toast";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { usePermissions } from "@/hooks/use-permission";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { markMessageDeleted, patchMessageEverywhere, useDeleteMessage, useEditMessage, usePostMessage, useRemindMessage, useSetMessageExpiry, useSetPinned, useSetSaved, useToggleReaction } from "@/features/messaging/hooks/use-messaging";
import type { Message } from "@/features/messaging/interfaces/messaging.interfaces";
import { useUploadAttachment } from "@/features/messaging/hooks/use-messaging-admin";
import { encryptFile, type EncryptedFileRef } from "@/lib/e2ee/crypto";
import { EmojiPicker } from "@/components/ui/emoji-picker";
import { textToTokens, tokensToText } from "../utils/message-body";
import { useMessaging } from "./messaging-context";
import { PersonAvatar } from "./person-avatar";
import { MessageContent } from "./encryption/encrypted-content";
import { useDecryptedMessage, useE2EE } from "./encryption/e2ee-context";
import { mentionFields } from "./encryption/mentions";
import { ReportMessageDialog } from "./report-message-dialog";
import { ForwardMessageDialog } from "./forward-message-dialog";
import { DateTimeDialog, ExpiryBadge, TIMER_PRESETS, useSecondsLeft } from "./message-timing";
import { explodeMessageRow } from "@/features/messaging/utils/message-explosion";
import type { SnippetEditTarget } from "./message-attachments";
import { SnippetDialog } from "./snippet-dialog";
import { MessageWorkDialog } from "./message-work-dialog";
import type { MessageWorkKind } from "@/features/messaging/interfaces/messaging.interfaces";

interface MessageItemProps {
    message: Message;
    /** Same author within a few minutes: hide avatar and name. */
    compact?: boolean;
    onOpenThread?: (rootId: string) => void;
    inThread?: boolean;
    canPost: boolean;
    /** 12 §30 — the message a search result or link jumped to: flashes once. */
    focused?: boolean;
}

/** One message: grouped header, body, reactions, thread summary and a hover toolbar (react, reply, edit, delete, pin, save). */
export function MessageItem({ message: m, compact, onOpenThread, inThread, canPost, focused }: MessageItemProps) {
    const qc = useQueryClient();
    const { myMembershipId, presenceOf } = useMessaging();
    const { can } = usePermissions();
    const react = useToggleReaction();
    const edit = useEditMessage();
    const del = useDeleteMessage();
    const pin = useSetPinned();
    const remind = useRemindMessage();
    const save = useSetSaved();
    const post = usePostMessage();
    const [editing, setEditing] = useState<{ text: string; mentions: Record<string, string> } | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    // Edit swaps the toolbar out; doing that while the menu is still closing detaches its anchor and the menu jumps to the top-left.
    const startEditAfterClose = useRef(false);
    const [reporting, setReporting] = useState(false);
    const [forwarding, setForwarding] = useState(false);
    const [workKind, setWorkKind] = useState<MessageWorkKind | null>(null);
    const [customTime, setCustomTime] = useState<"remind" | "expiry" | null>(null);
    const setExpiry = useSetMessageExpiry();
    const upload = useUploadAttachment();
    const [snippetEdit, setSnippetEdit] = useState<SnippetEditTarget | null>(null);
    // Stable, so the date-time dialog does not reset what is being typed on every countdown tick.
    const customInitial = useMemo(() => (customTime === "expiry" && m.expires_at ? new Date(m.expires_at) : undefined), [customTime, m.expires_at]);

    // 12 §11 — self-destructing: counts down and disappears here at its second (the server wipes it within seconds).
    const secondsLeft = useSecondsLeft(m.deleted_at || m.pending ? null : m.expires_at);
    // At zero the row breaks into falling fragments (utils/message-explosion), then turns into "This message disappeared."
    const rowRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (secondsLeft !== 0) return;
        const gone = () => markMessageDeleted(qc, m.channel_id, m.id, m.reply_count > 0, true);
        if (!rowRef.current) return gone();
        return explodeMessageRow(rowRef.current, gone);
    }, [secondsLeft, qc, m.channel_id, m.id, m.reply_count]);

    const e2ee = useE2EE();
    const decrypted = useDecryptedMessage(m);
    /** Plain text of the message (decrypted for encrypted ones): edit and report start from it. */
    const plainBody = decrypted.status === "plain" ? m.body : decrypted.status === "ok" ? decrypted.body : null;
    const mine = !!m.author?.membership_id && m.author.membership_id === myMembershipId;
    const pending = !!m.pending;
    /** Send a refused message again with the same client_message_id (the server dedupes; the row flips back to "sending"). */
    const retry = () => {
        const local = m.local_plain;
        const attachments = m.attachments.map((a) => ({ document_id: a.document_id, file_name: a.file_name, mime_type: a.mime_type, size_bytes: a.size_bytes ?? 0, kind: a.kind }));
        post.mutate({
            channelId: m.channel_id,
            body: local ? "" : m.body,
            parent_message_id: m.parent_message_id ?? undefined,
            client_message_id: m.client_message_id ?? undefined,
            ...(attachments.length && { attachments }),
            // 12 §56 — encrypted again (the conversation key may have changed since).
            ...(local && m.client_message_id && { encrypt: async () => ({ encrypted: await e2ee.encryptMessage(m.channel_id, m.client_message_id!, { body: local.body, attachments: m.encrypted_files }), ...mentionFields(local.body) }) }),
            optimistic: m,
        });
    };

    if (m.kind === "SYSTEM") {
        return (
            <div className="flex items-center gap-2 px-4 py-1 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border-soft" />
                <span className="max-w-[80%] truncate">{m.body_plain ?? m.body}</span>
                <span className="h-px flex-1 bg-border-soft" />
            </div>
        );
    }
    if (m.deleted_at) {
        return (
            <div className={cn("py-1 pl-[68px] pr-5 text-[13px] italic text-muted-foreground", m.expired && "msg-after-boom")}>
                {m.expired ? "This message disappeared." : "This message was deleted."}
                {!inThread && m.reply_count > 0 && onOpenThread && (
                    <button type="button" className="ml-2 not-italic text-primary hover:underline" onClick={() => onOpenThread(m.id)}>{m.reply_count} {m.reply_count === 1 ? "reply" : "replies"}</button>
                )}
            </div>
        );
    }

    const toggle = (emoji: string) => {
        setPickerOpen(false);
        react.mutate({ id: m.id, emoji, channel_id: m.channel_id, me: myMembershipId ?? undefined });
    };

    const saveEdit = () => {
        if (!editing) return;
        const body = textToTokens(editing.text.trim(), editing.mentions);
        if (!body && !m.attachments.length) return;
        // Optimistic: the new text shows at once and the editor closes; it rolls back if the API refuses.
        if (m.is_encrypted) {
            const files = decrypted.status === "ok" ? decrypted.attachments : [];
            const clientId = m.client_message_id!;
            edit.mutate({
                id: m.id, body, channel_id: m.channel_id,
                local_files: files.map((f) => ({ document_id: f.document_id, file_name: f.name, mime_type: f.mime, size_bytes: f.size, kind: f.kind })),
                encrypt: async () => ({ body: "", encrypted: await e2ee.encryptMessage(m.channel_id, clientId, { body, attachments: files }), ...mentionFields(body) }),
            });
        } else edit.mutate({ id: m.id, body, channel_id: m.channel_id });
        setEditing(null);
    };
    /** Author edits (text, snippets): own message, can post, and an encrypted one only once it is decrypted here. */
    const canEdit = mine && canPost && m.kind === "USER" && (!m.is_encrypted || (plainBody !== null && e2ee.status === "ready"));
    /**
     * 12 §22 — save an edited snippet: the new text is uploaded as a new file of the conversation (encrypted first in an
     * encrypted one, with its key in the new ciphertext), then the message edit swaps it in. Throws so the dialog stays open.
     */
    const saveSnippet = async (file: File) => {
        if (!snippetEdit) return;
        const row = m.attachments.find((a) => a.id === snippetEdit.attachmentId);
        if (!row) return;
        if (m.is_encrypted) {
            if (decrypted.status !== "ok") throw new Error("locked");
            const enc = await encryptFile(file);
            const up = await upload.mutateAsync({ channelId: m.channel_id, file: new File([enc.blob], "encrypted.bin", { type: "application/octet-stream" }) });
            const files: EncryptedFileRef[] = decrypted.attachments.map((f) =>
                f.document_id === row.document_id ? { document_id: up.document_id, name: file.name, mime: file.type || "text/plain", size: file.size, kind: f.kind, key: enc.key, iv: enc.iv } : f,
            );
            const body = decrypted.body;
            const clientId = m.client_message_id!;
            await edit.mutateAsync({
                id: m.id, body, channel_id: m.channel_id,
                replace_attachments: [{ attachment_id: row.id, document_id: up.document_id, file_name: up.file_name, size_bytes: up.size_bytes }],
                local_files: files.map((f) => ({ document_id: f.document_id, file_name: f.name, mime_type: f.mime, size_bytes: f.size, kind: f.kind })),
                encrypt: async () => ({ body: "", encrypted: await e2ee.encryptMessage(m.channel_id, clientId, { body, attachments: files }), ...mentionFields(body) }),
            });
        } else {
            const up = await upload.mutateAsync({ channelId: m.channel_id, file });
            await edit.mutateAsync({
                id: m.id, body: m.body, channel_id: m.channel_id,
                replace_attachments: [{ attachment_id: row.id, document_id: up.document_id, file_name: up.file_name, mime_type: up.mime_type ?? undefined, size_bytes: up.size_bytes }],
            });
        }
        toast({ title: "Snippet updated" });
    };
    const onEditKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); saveEdit(); }
        if (e.key === "Escape") setEditing(null);
    };

    const canDelete = mine || can("messaging.messages.delete_any");
    const canPin = can("messaging.messages.pin");
    const integration = m.kind === "INTEGRATION";
    const authorName = integration ? m.integration_source ?? "Integration" : m.author?.name ?? "Unknown";
    const canReport = !mine && !integration && !!myMembershipId;
    /** Encrypted and self-destructing messages cannot be forwarded. */
    const canForward = can("messaging.messages.forward") && m.kind === "USER" && !m.is_encrypted && !m.expires_at && !m.expire_after_seconds;
    /** 12 §64 — task / ticket from a sent message; an encrypted one only once it is decrypted here (the dialog starts from its text). */
    const workable = !pending && (m.kind === "USER" || integration) && (!m.is_encrypted || decrypted.status === "ok");
    const canMakeTask = workable && can("tasks.tasks.create");
    const canMakeTicket = workable && can("support.tickets.create");
    const canChangeTimer = mine && m.kind === "USER" && can("messaging.messages.self_destruct");
    const timerSet = !!(m.expires_at || m.expire_after_seconds);
    const changeTimer = (body: { expire_after_seconds?: number; expires_at?: string; off?: boolean }, label: string) =>
        setExpiry.mutate({ id: m.id, ...body }, { onSuccess: () => toast({ title: body.off ? "Timer turned off" : "Timer changed", description: label }) });
    const remindAt = (body: { preset?: "later_today" | "tomorrow" | "next_week"; remind_at?: string }) =>
        remind.mutate({ id: m.id, ...body }, { onSuccess: (r) => toast({ title: "Reminder set", description: `${formatDateTime(r.remind_at)} · also on your calendar` }) });
    const expiryBadge = secondsLeft !== null && m.expires_at ? <ExpiryBadge secondsLeft={secondsLeft} expiresAt={m.expires_at} /> : null;

    return (
        <div
            ref={rowRef}
            data-message-id={m.id}
            className={cn("group relative flex gap-2.5 px-5 hover:bg-accent/40", compact ? "py-px" : "pt-2 pb-px", m.pinned_at && "bg-warning-soft/40", focused && "msg-jump-target")}
        >
            <div className="w-9 shrink-0">
                {compact ? (
                    <span className="invisible block pt-[3px] text-right text-[11px] text-muted-foreground tabular group-hover:visible">{formatDate(m.created_at, "HH:mm")}</span>
                ) : (
                    <PersonAvatar name={authorName} src={m.author?.profile_photo_url} presence={m.author?.membership_id ? presenceOf(m.author.membership_id) : undefined} />
                )}
            </div>
            <div className="min-w-0 flex-1">
                {!compact && (
                    <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-[15px] font-bold text-foreground">{authorName}</span>
                        {integration && <span className="rounded-xs bg-info-soft px-1 text-[10px] font-medium text-info">App</span>}
                        {m.author?.external && <span className="rounded-xs bg-violet-soft px-1 text-[10px] font-medium text-violet">External</span>}
                        <time className="text-xs text-muted-foreground hover:underline" dateTime={m.created_at} title={formatDateTime(m.created_at)}>{formatDate(m.created_at, "HH:mm")}</time>
                        {m.is_encrypted && <span className="flex items-center text-success" title="End-to-end encrypted" aria-label="End-to-end encrypted"><Lock className="size-3" /></span>}
                        {m.pinned_at && <span className="flex items-center gap-0.5 text-[11px] text-warning"><Pin className="size-3" /> Pinned</span>}
                        {expiryBadge}
                    </div>
                )}
                {m.forwarded && (
                    <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <Forward className="size-3.5" />
                        <span>Forwarded from <span className="font-medium text-foreground">{m.forwarded.author_name}</span>{m.forwarded.channel_label && ` in ${m.forwarded.channel_label}`} · {formatDateTime(m.forwarded.sent_at)}</span>
                    </div>
                )}
                {editing ? (
                    <div className="space-y-1.5 py-1">
                        <Textarea autoFocus value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} onKeyDown={onEditKey} rows={2} className="text-[13.5px]" aria-label="Edit message" />
                        <div className="flex gap-2 text-xs text-muted-foreground">
                            <Button size="sm" onClick={saveEdit}>Save</Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                            <span className="self-center">Enter to save · Esc to cancel</span>
                        </div>
                    </div>
                ) : (
                    <div className={cn("text-[15px] leading-[1.46]", pending && "opacity-60", m.forwarded && "border-l-2 border-border-strong pl-2.5")}>
                        <MessageContent message={m} bodyClassName="text-[15px]" pending={pending} showAttachments={false} />
                        {m.is_edited && <span className="text-[11px] text-muted-foreground"> (edited)</span>}
                        {compact && expiryBadge && <> {expiryBadge}</>}
                    </div>
                )}
                {m.pending === "failed" && (
                    <div role="alert" className="flex items-center gap-2 text-xs text-danger">
                        Not sent.
                        <button type="button" className="font-medium underline" onClick={retry}>Retry</button>
                        <button type="button" className="underline" onClick={() => patchMessageEverywhere(qc, m.channel_id, m.id, () => null)}>Dismiss</button>
                    </div>
                )}
                {m.pending === "sending" && <span role="status" className="sr-only">Sending…</span>}
                {/* Files and shared records (12 §24); encrypted messages may carry records inside the ciphertext. */}
                {(m.attachments.length > 0 || (m.record_shares?.length ?? 0) > 0 || m.is_encrypted) && !editing && <MessageContent message={m} pending={pending} attachmentsOnly onEditSnippet={canEdit && !pending ? setSnippetEdit : undefined} />}
                {m.reactions.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                        {m.reactions.map((r) => {
                            const reacted = !!myMembershipId && r.membership_ids.includes(myMembershipId);
                            return (
                                <button
                                    key={r.emoji}
                                    type="button"
                                    onClick={() => toggle(r.emoji)}
                                    disabled={!canPost}
                                    className={cn("flex h-6 items-center gap-1 rounded-full border px-2 text-xs transition-colors", reacted ? "border-info/60 bg-info-soft text-info" : "border-transparent bg-secondary text-foreground hover:border-border-strong")}
                                    aria-pressed={reacted}
                                    aria-label={`${r.emoji} ${r.count}`}
                                >
                                    <span>{r.emoji}</span>
                                    <span className="tabular">{r.count}</span>
                                </button>
                            );
                        })}
                    </div>
                )}
                {!inThread && m.reply_count > 0 && onOpenThread && (
                    <button type="button" onClick={() => onOpenThread(m.id)} className="group/thread mt-1 flex w-full max-w-lg items-center gap-2 rounded-lg border border-transparent px-1.5 py-1 text-left text-[13px] hover:border-border hover:bg-background">
                        <span className="font-semibold text-info group-hover/thread:underline">{m.reply_count} {m.reply_count === 1 ? "reply" : "replies"}</span>
                        {m.last_reply_at && (
                            <>
                                <span className="text-muted-foreground group-hover/thread:hidden">Last reply {formatDateTime(m.last_reply_at)}</span>
                                <span className="hidden text-muted-foreground group-hover/thread:inline">View thread</span>
                            </>
                        )}
                        <ChevronRight className="ml-auto hidden size-4 text-muted-foreground group-hover/thread:block" />
                    </button>
                )}
            </div>

            {!pending && !editing && (
                <div className={cn("absolute -top-4 right-5 hidden items-center rounded-lg border border-border bg-popover p-0.5 shadow-sm group-hover:flex group-focus-within:flex", (pickerOpen || menuOpen) && "flex")}>
                    {canPost && ["✅", "👀", "🙌"].map((e) => (
                        <button key={e} type="button" onClick={() => toggle(e)} className="grid size-7 place-items-center rounded-md text-[15px] hover:bg-accent" aria-label={`React ${e}`}>{e}</button>
                    ))}
                    {canPost && (
                        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                            <PopoverTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Add reaction"><SmilePlus /></Button></PopoverTrigger>
                            <PopoverContent className="w-auto border-0 bg-transparent p-0 shadow-none" align="end">
                                <EmojiPicker onSelect={toggle} />
                            </PopoverContent>
                        </Popover>
                    )}
                    {!inThread && onOpenThread && canPost && <Button variant="ghost" size="icon-sm" aria-label="Reply in thread" onClick={() => onOpenThread(m.id)}><MessageSquareReply /></Button>}
                    <Button variant="ghost" size="icon-sm" aria-label={m.is_saved ? "Remove from saved" : "Save"} onClick={() => save.mutate({ id: m.id, saved: !m.is_saved, channel_id: m.channel_id })}>
                        {m.is_saved ? <BookmarkCheck className="text-primary" /> : <Bookmark />}
                    </Button>
                    {(
                        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end" onCloseAutoFocus={(e) => { if (startEditAfterClose.current) { e.preventDefault(); startEditAfterClose.current = false; if (plainBody !== null) setEditing(tokensToText(plainBody)); } }}>
                                {canEdit && <DropdownMenuItem onSelect={() => { startEditAfterClose.current = true; }}><Pencil /> Edit</DropdownMenuItem>}
                                {/* @api POST /messaging/messages/:id/reminders {preset} · @mcp messaging_reminders_create · @perm messaging.messages.read */}
                                <DropdownMenuSub>
                                    <DropdownMenuSubTrigger><AlarmClock /> Remind me</DropdownMenuSubTrigger>
                                    <DropdownMenuPortal>
                                    <DropdownMenuSubContent>
                                        {([["later_today", "In 3 hours"], ["tomorrow", "Tomorrow at 9:00"], ["next_week", "Next week (Monday 9:00)"]] as const).map(([preset, label]) => (
                                            <DropdownMenuItem key={preset} onSelect={() => remindAt({ preset })}>{label}</DropdownMenuItem>
                                        ))}
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem onSelect={() => setCustomTime("remind")}><CalendarClock /> Custom date &amp; time…</DropdownMenuItem>
                                    </DropdownMenuSubContent>
                                    </DropdownMenuPortal>
                                </DropdownMenuSub>
                                {/* @api PATCH /messaging/messages/:id/expiry · @mcp messaging_messages_set_expiry · @perm messaging.messages.self_destruct */}
                                {canChangeTimer && (
                                    <DropdownMenuSub>
                                        <DropdownMenuSubTrigger><Timer /> {timerSet ? "Change timer" : "Disappear…"}</DropdownMenuSubTrigger>
                                        <DropdownMenuPortal>
                                        <DropdownMenuSubContent>
                                            {timerSet && <DropdownMenuItem onSelect={() => changeTimer({ off: true }, "The message no longer disappears.")}><TimerOff /> Off</DropdownMenuItem>}
                                            {TIMER_PRESETS.map((p) => (
                                                <DropdownMenuItem key={p.seconds} onSelect={() => changeTimer({ expire_after_seconds: p.seconds }, `Disappears in ${p.label}.`)}><Timer /> In {p.label}</DropdownMenuItem>
                                            ))}
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem onSelect={() => setCustomTime("expiry")}><CalendarClock /> Custom date &amp; time…</DropdownMenuItem>
                                        </DropdownMenuSubContent>
                                        </DropdownMenuPortal>
                                    </DropdownMenuSub>
                                )}
                                {canPin && !m.parent_message_id && (
                                    <DropdownMenuItem onSelect={() => pin.mutate({ id: m.id, pinned: !m.pinned_at, channel_id: m.channel_id })}>
                                        {m.pinned_at ? <PinOff /> : <Pin />} {m.pinned_at ? "Unpin" : "Pin to channel"}
                                    </DropdownMenuItem>
                                )}
                                {/* @api POST /messaging/messages/:id/forward · @mcp messaging_messages_forward · @perm messaging.messages.forward */}
                                {canForward && <DropdownMenuItem onSelect={() => setForwarding(true)}><Forward /> Forward…</DropdownMenuItem>}
                                {/* @api POST /messaging/messages/:id/work-items(/draft) · @mcp messaging_messages_create_work_item · @perm tasks.tasks.create / support.tickets.create */}
                                {(canMakeTask || canMakeTicket) && <DropdownMenuSeparator />}
                                {canMakeTask && <DropdownMenuItem onSelect={() => setWorkKind("TASK")}><ListTodo /> {m.is_encrypted ? "Create task…" : "Create task with AI…"}</DropdownMenuItem>}
                                {canMakeTicket && <DropdownMenuItem onSelect={() => setWorkKind("TICKET")}><LifeBuoy /> {m.is_encrypted ? "Create ticket…" : "Create ticket with AI…"}</DropdownMenuItem>}
                                {canReport && <DropdownMenuItem onSelect={() => setReporting(true)}><Flag /> Report message</DropdownMenuItem>}
                                {canDelete && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setDeleting(true)}><Trash2 /> Delete</DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            )}
            {pending && m.pending === "failed" && <X className="absolute right-4 top-2 size-4 text-danger" aria-hidden />}

            <DateTimeDialog
                open={customTime !== null}
                onOpenChange={(o) => !o && setCustomTime(null)}
                title={customTime === "expiry" ? "Disappear at" : "Remind me at"}
                description={customTime === "expiry" ? "The message, its files and reactions are deleted for everyone at this time." : "You get a notification at this time; the reminder is also on your calendar."}
                confirmText={customTime === "expiry" ? "Set timer" : "Set reminder"}
                initial={customInitial}
                onConfirm={(at) => (customTime === "expiry" ? changeTimer({ expires_at: at.toISOString() }, `Disappears ${formatDateTime(at.toISOString())}.`) : remindAt({ remind_at: at.toISOString() }))}
            />
            {snippetEdit && (
                <SnippetDialog
                    open
                    onOpenChange={(o) => !o && setSnippetEdit(null)}
                    channelId={m.channel_id}
                    edit={{ name: snippetEdit.name, text: snippetEdit.text }}
                    onSave={saveSnippet}
                />
            )}
            {workKind && <MessageWorkDialog messageId={m.id} kind={workKind} plainBody={plainBody} encrypted={!!m.is_encrypted} open={!!workKind} onOpenChange={(o) => !o && setWorkKind(null)} />}
            {forwarding && <ForwardMessageDialog message={m} open={forwarding} onOpenChange={setForwarding} />}
            {reporting && <ReportMessageDialog messageId={m.id} open={reporting} onOpenChange={setReporting} disclosure={m.is_encrypted && decrypted.status === "ok" && decrypted.sig ? { body: decrypted.body, signature: decrypted.sig } : undefined} encrypted={!!m.is_encrypted} />}
            <ConfirmationDialog
                isOpen={deleting}
                onClose={() => setDeleting(false)}
                title="Delete message?"
                description={m.reply_count > 0 ? "The message is removed; its thread replies stay visible." : "This cannot be undone."}
                confirmText="Delete"
                variant="destructive"
                onConfirm={() => { del.mutate({ id: m.id, channel_id: m.channel_id }); setDeleting(false); }}
            />
        </div>
    );
}
