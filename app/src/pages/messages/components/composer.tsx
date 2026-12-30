import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AtSign, AudioLines, CalendarClock, LaptopMinimal, Lock, Megaphone, Mic, Plus, SendHorizontal, Smile, TextCursorInput, Timer, Video, Vote, X } from "lucide-react";
import { Link } from "react-router-dom";
import { EmojiPicker } from "@/components/ui/emoji-picker";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { getApiErrorMessage } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import { messagingKeys, useChannel, useChannelMembers, useDraft, usePostMessage, useSaveDraft, useScheduledMessages, useThread } from "@/features/messaging/hooks/use-messaging";
import { usePermissions } from "@/hooks/use-permission";
import { toast } from "@/hooks/use-toast";
import { formatDateTime } from "@/lib/format";
import { MessagesPaths } from "../messages-paths";
import { describeExpiry, expiryFields, SendOptionsMenu, type ExpiryChoice } from "./message-timing";
import { encryptFile, type EncryptedFileRef } from "@/lib/e2ee/crypto";
import { useE2EE } from "./encryption/e2ee-context";
import { mentionFields } from "./encryption/mentions";
import type { Message, RecordShare, ShareableRecordType, UploadedAttachment } from "@/features/messaging/interfaces/messaging.interfaces";
import { PendingRecordShares, ShareRecordDialog, type PendingRecord } from "./record-shares";
import { useShareableTypes } from "./record-share-types";
import { ShareMenu } from "./share-menu";
import { PollDialog } from "@/pages/docs/components/poll-dialog";
import type { WikiPoll } from "@/features/docs/interfaces/docs.interfaces";
import { useUploadAttachment } from "@/features/messaging/hooks/use-messaging-admin";
import { PendingAttachments, type PendingFile } from "./pending-attachments";
import { useSessionData } from "@/features/session/hooks/use-session";
import { personName } from "@/lib/format";
import { textToTokens, tokensToText, type MentionMap } from "../utils/message-body";
import { useMessaging } from "./messaging-context";
import { PersonAvatar, PresenceDot } from "./person-avatar";
import { ClipRecorderDialog, canRecordClips, useDictation, type ClipMode } from "./media-capture";
import { SnippetDialog, type SnippetResult } from "./snippet-dialog";
import { MENTION_BROADCASTS } from "../utils/mention-broadcasts";

/** Kind of an encrypted file (the server stores it as OTHER; this one travels inside the message). */
const fileKind = (mime: string) => (mime.startsWith("image/") ? "IMAGE" : mime.startsWith("video/") ? "VIDEO" : mime.startsWith("audio/") ? "AUDIO" : mime === "application/pdf" ? "PDF" : "OTHER");

const MENTION_QUERY = /(^|\s)@([\p{L}\p{N}._-]{0,40})$/u;
const BROADCASTS = MENTION_BROADCASTS;
/** Rows per group in the mention list (it scrolls). */
const MENTION_LIMIT = 30;
const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";

type ReadyFile = PendingFile & { uploaded: UploadedAttachment };

interface ComposerProps {
    channelId: string;
    threadRootId?: string;
    placeholder: string;
    disabled?: boolean;
    disabledReason?: string;
    autoFocus?: boolean;
}

/**
 * Message composer: Enter sends, Shift+Enter adds a line. Typing `@` (or the @ button, which types it) opens the mention
 * list above the field: people in the conversation, @channel / @here, then people who are not in it (they are not
 * notified). The + menu creates a text snippet (Ctrl+Shift+Enter) or uploads files (Ctrl+O); the camera and microphone
 * buttons record video / audio clips (12 §45) and the dictation button types what you say. The draft is saved to the
 * server while typing (PUT /messaging/channels/:id/draft) and typing is broadcast over the realtime stream.
 * Sends optimistically with a client_message_id so the realtime echo and the REST response merge into one message.
 * @perm posting rules of the conversation (files and clips are attachments: POST /messaging/channels/:id/attachments)
 */
export function Composer({ channelId, threadRootId, placeholder, disabled, disabledReason, autoFocus }: ComposerProps) {
    const qc = useQueryClient();
    const session = useSessionData();
    const { directory, myMembershipId, sendTyping, presenceOf } = useMessaging();
    const draft = useDraft(channelId, threadRootId);
    const saveDraft = useSaveDraft();
    const post = usePostMessage();
    const [text, setText] = useState("");
    const [emojiOpen, setEmojiOpen] = useState(false);
    const [plusOpen, setPlusOpen] = useState(false);
    const [snippetOpen, setSnippetOpen] = useState(false);
    const [clipMode, setClipMode] = useState<ClipMode | null>(null);
    const [mentions, setMentions] = useState<MentionMap>({});
    const [query, setQuery] = useState<string | null>(null);
    const [active, setActive] = useState("");
    const ref = useRef<HTMLTextAreaElement>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    const loadedDraft = useRef(false);
    const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const fileRef = useRef<HTMLInputElement>(null);
    const upload = useUploadAttachment();
    const [files, setFiles] = useState<PendingFile[]>([]);
    /** 12 §24 — Docs pages, checklists and forms to share with the message. */
    const [records, setRecords] = useState<PendingRecord[]>([]);
    const [shareType, setShareType] = useState<ShareableRecordType | null>(null);
    /** 15 §5b — create a poll here; it is shared in this conversation as soon as it is created. */
    const [pollOpen, setPollOpen] = useState(false);
    const uploading = files.some((f) => f.state === "uploading");
    const ready = files.filter((f): f is ReadyFile => f.state === "done" && !!f.uploaded);

    // 12 §56 — encrypted: the whole conversation, or this message in a DM (lock button; thread replies follow the root).
    const e2ee = useE2EE();
    const channel = useChannel(channelId).data;
    const threadRoot = useThread(threadRootId).data?.root;
    const wholeEncrypted = !!channel?.is_encrypted;
    const canToggle = !wholeEncrypted && !!channel && (channel.kind === "DIRECT" || channel.kind === "GROUP_DIRECT")
        && !!e2ee.policy?.enabled && e2ee.policy.allowed_kinds.includes(channel.kind) && e2ee.canUse && e2ee.status !== "unsupported";
    const [lockOn, setLockOn] = useState(false);
    useEffect(() => { if (threadRoot?.is_encrypted) setLockOn(true); }, [threadRoot?.is_encrypted]);
    const encrypting = wholeEncrypted || (canToggle && lockOn);
    const encryptingRef = useRef(encrypting);
    encryptingRef.current = encrypting;

    // 12 §11 — send later and self-destruct timer (permission-gated; encrypted messages can use both).
    const { can } = usePermissions();
    const shareable = useShareableTypes();
    const canSchedule = can("messaging.messages.schedule");
    const canTimer = can("messaging.messages.self_destruct");
    const canPoll = can("docs.polls.create") && can("docs.polls.read");
    const [expiry, setExpiry] = useState<ExpiryChoice | null>(null);
    const scheduled = useScheduledMessages(channelId, canSchedule && !threadRootId).data?.data ?? [];

    /** Upload one file to a conversation; in an encrypted one it is encrypted first (the real name and key travel in the message). */
    const uploadFile = async (file: File, target: string, encrypt: boolean, kind?: string, onProgress?: (pct: number) => void) => {
        let toUpload: File = file;
        let secret: PendingFile["encrypted"];
        if (encrypt) {
            const enc = await encryptFile(file);
            toUpload = new File([enc.blob], "encrypted.bin", { type: "application/octet-stream" });
            secret = { name: file.name, mime: file.type || null, size: file.size, kind: kind ?? fileKind(file.type), key: enc.key, iv: enc.iv };
        }
        const uploaded = await upload.mutateAsync({ channelId: target, file: toUpload, onProgress });
        return { uploaded: kind && !encrypt ? { ...uploaded, kind } : uploaded, encrypted: secret };
    };

    /** Attach files to the message being written. `kind` overrides the stored kind (VOICE_MESSAGE for audio clips). */
    const addFiles = (list: FileList | File[], kind?: string) => {
        const encrypt = encryptingRef.current;
        for (const file of Array.from(list).slice(0, 10 - files.length)) {
            const key = crypto.randomUUID();
            setFiles((prev) => [...prev, { key, name: file.name, size: file.size, progress: 0, state: "uploading" }]);
            uploadFile(file, channelId, encrypt, kind, (progress) => setFiles((prev) => prev.map((f) => (f.key === key ? { ...f, progress } : f)))).then(
                ({ uploaded, encrypted }) => setFiles((prev) => prev.map((f) => (f.key === key ? { ...f, state: "done", progress: 100, uploaded, encrypted } : f))),
                // The chip shows the failure inline; the global toast names the error once.
                (e) => setFiles((prev) => prev.map((f) => (f.key === key ? { ...f, state: "failed", error: getApiErrorMessage(e) } : f))),
            );
        }
    };

    useEffect(() => {
        if (loadedDraft.current || draft.isPending) return;
        const sealed = draft.data?.encrypted;
        if (sealed) {
            if (e2ee.status === "loading") return;
            loadedDraft.current = true;
            if (e2ee.status !== "ready") return;
            setLockOn(true);
            void e2ee.decryptDraft(channelId, threadRootId, sealed).then((body) => {
                if (!body) return;
                const parsed = tokensToText(body);
                setText((current) => current || parsed.text);
                setMentions(parsed.mentions);
            });
            return;
        }
        loadedDraft.current = true;
        if (draft.data?.body) {
            const parsed = tokensToText(draft.data.body);
            setText(parsed.text);
            setMentions(parsed.mentions);
        }
    }, [draft.isPending, draft.data, e2ee, channelId, threadRootId]);

    // Drafts live on the server (one per person per conversation / thread), so they follow you to other devices.
    // Leaving the conversation or closing the tab saves the pending draft at once instead of dropping it.
    const pendingSave = useRef<(() => void) | null>(null);
    const flushDraft = () => {
        clearTimeout(saveTimer.current);
        const run = pendingSave.current;
        pendingSave.current = null;
        run?.();
    };
    const flushRef = useRef(flushDraft);
    flushRef.current = flushDraft;
    useEffect(() => {
        const onHide = () => flushRef.current();
        window.addEventListener("pagehide", onHide);
        return () => { window.removeEventListener("pagehide", onHide); flushRef.current(); };
    }, []);

    // Mention list: people in this conversation first, then @channel / @here, then everyone else ("Not in channel").
    const members = useChannelMembers(channelId, query !== null);
    const memberIds = useMemo(() => new Set((members.data?.data ?? []).map((m) => m.membership_id).filter(Boolean) as string[]), [members.data]);
    const matches = (q: string, name: string, email?: string | null) => name.toLowerCase().includes(q) || !!email?.toLowerCase().startsWith(q);
    const inChannel = useMemo(() => {
        if (query === null) return [];
        const q = query.toLowerCase();
        return (members.data?.data ?? [])
            .filter((m) => m.membership_id && m.membership_id !== myMembershipId && matches(q, m.name, m.email))
            .slice(0, MENTION_LIMIT)
            .map((m) => ({ membership_id: m.membership_id!, name: m.name, job_title: m.job_title, profile_photo_url: m.profile_photo_url }));
    }, [query, members.data, myMembershipId]);
    const notInChannel = useMemo(() => {
        if (query === null || !members.data) return [];
        const q = query.toLowerCase();
        return directory.filter((m) => !m.is_me && !memberIds.has(m.membership_id) && matches(q, m.name, m.email)).slice(0, MENTION_LIMIT);
    }, [query, directory, members.data, memberIds]);
    const broadcasts = useMemo(() => (query === null ? [] : BROADCASTS.filter((b) => b.key.startsWith(query.toLowerCase()))), [query]);
    const options = useMemo(
        () => [...inChannel.map((s) => s.membership_id), ...broadcasts.map((b) => `@${b.key}`), ...notInChannel.map((s) => s.membership_id)],
        [inChannel, broadcasts, notInChannel],
    );
    const open = query !== null && options.length > 0;

    useEffect(() => {
        if (open && !options.includes(active)) setActive(options[0]);
    }, [open, options, active]);
    // A new search, or the people arriving after @channel / @here: highlight the first row again.
    useEffect(() => {
        if (query !== null && options.length) setActive(options[0]);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [query, members.data]);

    const scheduleDraftSave = (value: string, map: MentionMap) => {
        clearTimeout(saveTimer.current);
        pendingSave.current = () => {
            const body = textToTokens(value, map);
            if (!encryptingRef.current || !body.trim()) return saveDraft.mutate({ channelId, body: encryptingRef.current ? "" : body, thread_root_message_id: threadRootId });
            // Encrypted conversation: the draft is encrypted too (skipped while the keys are locked).
            void e2ee.encryptDraft(channelId, threadRootId, body).then((encrypted) => encrypted && saveDraft.mutate({ channelId, body: "", encrypted, thread_root_message_id: threadRootId }));
        };
        saveTimer.current = setTimeout(flushDraft, 800);
    };

    const onChange = (value: string) => {
        setText(value);
        const caret = ref.current?.selectionStart ?? value.length;
        const match = value.slice(0, caret).match(MENTION_QUERY);
        setQuery(match ? match[2] : null);
        if (value.trim()) sendTyping(channelId, threadRootId);
        scheduleDraftSave(value, mentions);
    };

    /** Insert the chosen emoji at the caret (end of the text if the field was never focused). */
    const insertEmoji = (emoji: string) => {
        const el = ref.current;
        const start = el?.selectionStart ?? text.length;
        const end = el?.selectionEnd ?? start;
        const next = text.slice(0, start) + emoji + text.slice(end);
        onChange(next);
        setEmojiOpen(false);
        requestAnimationFrame(() => {
            el?.focus();
            el?.setSelectionRange(start + emoji.length, start + emoji.length);
        });
    };

    const pick = (option: string) => {
        const el = ref.current;
        const caret = el?.selectionStart ?? text.length;
        const before = text.slice(0, caret).replace(MENTION_QUERY, (_m, pre: string) => pre);
        let insert: string;
        let nextMentions = mentions;
        if (option.startsWith("@")) insert = `${option} `;
        else {
            const member = inChannel.find((m) => m.membership_id === option) ?? directory.find((m) => m.membership_id === option);
            if (!member) return;
            insert = `@${member.name} `;
            nextMentions = { ...mentions, [member.name]: member.membership_id };
            setMentions(nextMentions);
        }
        const next = `${before}${insert}${text.slice(caret)}`;
        setText(next);
        setQuery(null);
        scheduleDraftSave(next, nextMentions);
        requestAnimationFrame(() => {
            const pos = before.length + insert.length;
            el?.focus();
            el?.setSelectionRange(pos, pos);
        });
    };

    /** The @ button types "@" at the caret, which opens the mention list (as in Slack). */
    const startMention = () => {
        const el = ref.current;
        const start = el?.selectionStart ?? text.length;
        const end = el?.selectionEnd ?? start;
        const before = text.slice(0, start);
        const insert = `${before && !/\s$/.test(before) ? " " : ""}@`;
        const next = `${before}${insert}${text.slice(end)}`;
        setText(next);
        setQuery("");
        scheduleDraftSave(next, mentions);
        requestAnimationFrame(() => {
            const pos = before.length + insert.length;
            el?.focus();
            el?.setSelectionRange(pos, pos);
        });
    };

    /** Dictation: each finished phrase is typed at the caret. */
    const dictation = useDictation((phrase) => {
        if (!phrase) return;
        const el = ref.current;
        const current = el?.value ?? text;
        const start = el?.selectionStart ?? current.length;
        const end = el?.selectionEnd ?? start;
        const before = current.slice(0, start);
        const insert = `${before && !/\s$/.test(before) ? " " : ""}${phrase}`;
        const next = `${before}${insert}${current.slice(end)}`;
        setText(next);
        scheduleDraftSave(next, mentions);
        sendTyping(channelId, threadRootId);
        requestAnimationFrame(() => {
            const pos = before.length + insert.length;
            el?.setSelectionRange(pos, pos);
        });
    });

    interface Outgoing { text: string; mentions: MentionMap; ready: ReadyFile[]; records?: PendingRecord[]; expiry: ExpiryChoice | null; scheduleAt?: Date }

    /** Post a message to this conversation (optimistic; scheduled ones only after the API accepts them). */
    const deliver = ({ text: raw, mentions: map, ready: list, records: picked = [], expiry: timer, scheduleAt }: Outgoing, onScheduleError?: () => void) => {
        const trimmed = raw.trim();
        const attachments = list.map((f) => f.uploaded);
        // Only the references go out; in an encrypted message they travel inside the ciphertext.
        const shares: RecordShare[] = picked.map((r) => ({ entity_type: r.entity_type, entity_id: r.entity_id }));
        const body = textToTokens(trimmed, map);
        const client_message_id = crypto.randomUUID();
        const user = session?.user;
        const encFiles: EncryptedFileRef[] = list.filter((f) => f.encrypted).map((f) => ({ ...f.encrypted!, document_id: f.uploaded.document_id }));
        const optimistic: Message = {
            id: `tmp-${client_message_id}`,
            channel_id: channelId,
            kind: "USER",
            visibility: "INTERNAL",
            status: "SENDING",
            body,
            body_plain: trimmed,
            parent_message_id: threadRootId ?? null,
            reply_count: 0,
            last_reply_at: null,
            is_edited: false,
            edited_at: null,
            deleted_at: null,
            pinned_at: null,
            system_event: null,
            client_message_id,
            created_at: new Date().toISOString(),
            author: { membership_id: myMembershipId ?? null, user_id: user?.id ?? "", name: personName(user), profile_photo_url: user?.profile_photo_url ?? null, job_title: null, external: false },
            reactions: [],
            attachments: attachments.map((a) => ({ id: a.document_id, document_id: a.document_id, kind: a.kind, file_name: a.file_name, mime_type: a.mime_type, size_bytes: a.size_bytes })),
            record_shares: encrypting ? [] : shares,
            mentioned_membership_ids: Object.values(map),
            mentions_channel: false,
            pending: "sending",
            ...(timer && "after" in timer && { expire_after_seconds: timer.after }),
            ...(timer && "at" in timer && { expires_at: timer.at }),
            ...(encrypting && { body: "", body_plain: null, is_encrypted: true, encrypted: null, local_plain: { body, attachments: list.map((f) => ({ ...f.uploaded, file_name: f.encrypted?.name ?? f.uploaded.file_name, kind: f.encrypted?.kind ?? f.uploaded.kind })), records: shares }, encrypted_files: encFiles }),
        };
        const timing = { ...expiryFields(timer), ...(scheduleAt && { scheduled_for: scheduleAt.toISOString() }) };
        const encrypt = encrypting ? { encrypt: async () => ({ encrypted: await e2ee.encryptMessage(channelId, client_message_id, { body, attachments: encFiles, records: shares }), ...mentionFields(body) }) } : {};
        const payload = { channelId, body: encrypting ? "" : body, parent_message_id: threadRootId, client_message_id, ...(attachments.length && { attachments }), ...(!encrypting && shares.length && { record_shares: shares }), ...timing, ...encrypt };
        if (scheduleAt) {
            // Not shown in the conversation until it is sent: the text comes back if the API refuses.
            post.mutate(payload, {
                onSuccess: (m) => toast({ title: "Message scheduled", description: `Sends ${formatDateTime(m.scheduled_for ?? scheduleAt.toISOString())}` }),
                onError: () => onScheduleError?.(),
            });
            return;
        }
        // Shows in the channel / thread at once ("sending"); a refused message stays there with Retry (see MessageItem).
        post.mutate({ ...payload, optimistic });
    };

    /** Send what is in the composer now, or schedule it. */
    const send = (scheduleAt?: Date) => {
        if ((!text.trim() && !ready.length && !records.length) || disabled || uploading) return;
        if (encrypting && e2ee.status !== "ready") return e2ee.openDialog();
        const restore = { text, mentions, files, records, expiry };
        clearTimeout(saveTimer.current);
        pendingSave.current = null;
        setText("");
        setMentions({});
        setQuery(null);
        setFiles([]);
        setRecords([]);
        setExpiry(null);
        qc.setQueryData(messagingKeys.draft(channelId, threadRootId), null);
        deliver({ text, mentions, ready, records, expiry, scheduleAt }, () => { setText(restore.text); setMentions(restore.mentions); setFiles(restore.files); setRecords(restore.records); setExpiry(restore.expiry); });
    };

    /** A poll created from the + menu goes out right away as its own message; the text being written stays in the box. */
    const sharePoll = (p: WikiPoll) => deliver({ text: "", mentions: {}, ready: [], records: [{ entity_type: "WIKI_POLL", entity_id: p.id, title: p.question }], expiry: null });

    /**
     * Create snippet: shared now (here, or in another conversation the person is in) or added to the message being
     * written. A snippet is a text file attachment. Throws on failure so the dialog stays open.
     */
    const createSnippet = async ({ file, message, share, channelId: target }: SnippetResult) => {
        if (!share) {
            addFiles([file]);
            if (message) {
                const next = text.trim() ? `${text.trimEnd()}\n${message}` : message;
                setText(next);
                scheduleDraftSave(next, mentions);
            }
            return;
        }
        if (target === channelId) {
            if (encrypting && e2ee.status !== "ready") { e2ee.openDialog(); throw new Error("locked"); }
            const { uploaded, encrypted } = await uploadFile(file, channelId, encrypting);
            deliver({ text: message, mentions: {}, ready: [{ key: uploaded.document_id, name: file.name, size: file.size, progress: 100, state: "done", uploaded, encrypted }], expiry: null });
            return;
        }
        const { uploaded } = await uploadFile(file, target, false);
        await post.mutateAsync({ channelId: target, body: textToTokens(message, {}), client_message_id: crypto.randomUUID(), attachments: [uploaded] });
        toast({ title: "Snippet shared", description: <Link to={MessagesPaths.channel(target)} className="underline">Open the conversation</Link> });
    };

    const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        if (open) {
            const idx = Math.max(0, options.indexOf(active));
            if (e.key === "ArrowDown") { e.preventDefault(); setActive(options[(idx + 1) % options.length]); return; }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive(options[(idx - 1 + options.length) % options.length]); return; }
            if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(active || options[0]); return; }
            if (e.key === "Escape") { e.preventDefault(); setQuery(null); return; }
        }
        if (e.key === "Enter" && e.shiftKey && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setSnippetOpen(true); return; }
        if (e.key.toLowerCase() === "o" && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) { e.preventDefault(); if (files.length < 10) fileRef.current?.click(); return; }
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
        }
    };

    if (disabled) {
        return <div className="rounded-lg border border-border bg-secondary px-3 py-2.5 text-[13px] text-muted-foreground">{disabledReason ?? "You can't post here."}</div>;
    }
    const sendDisabled = (!text.trim() && !ready.length && !records.length) || uploading;
    const scheduledNote = scheduled.length > 0 && (
        <Link to={MessagesPaths.scheduled} className="mb-1 flex items-center gap-1.5 px-1 text-xs text-muted-foreground hover:text-foreground hover:underline">
            <CalendarClock className="size-3.5" /> {scheduled.length} scheduled {scheduled.length === 1 ? "message" : "messages"} in this conversation{scheduled.some((m) => m.status === "FAILED") && <span className="text-danger">· not sent</span>}
        </Link>
    );
    if (wholeEncrypted && e2ee.status !== "ready" && e2ee.status !== "loading") {
        const reason = e2ee.status === "unsupported"
            ? "This browser can't send encrypted messages. Use a current version of Chrome, Edge, Firefox or Safari."
            : !e2ee.canUse && e2ee.status === "not_set_up" ? "This conversation is end-to-end encrypted. Your role can't use encryption." : null;
        return (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-success/40 bg-success-soft px-3 py-2.5 text-[13px] text-foreground">
                <Lock className="size-4 text-success" />
                <span className="flex-1">{reason ?? `This conversation is end-to-end encrypted. ${e2ee.status === "locked" ? "Unlock" : "Set up"} encryption to send messages.`}</span>
                {!reason && <Button size="sm" onClick={() => e2ee.openDialog()}>{e2ee.status === "locked" ? "Unlock" : "Set up encryption"}</Button>}
            </div>
        );
    }
    const chooseEncryption = (on: boolean) => {
        if (on && e2ee.status !== "ready") return e2ee.openDialog();
        setLockOn(on);
    };
    const hasSendOptions = canSchedule || canTimer || canToggle;
    const divider = <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden />;
    const clipsOk = canRecordClips();
    const mentionRow = "group gap-2.5 rounded-none px-3 py-1.5 text-[14px] data-[selected=true]:bg-primary data-[selected=true]:text-primary-foreground";
    const mutedInRow = "truncate text-muted-foreground group-data-[selected=true]:text-primary-foreground/80";

    return (
        <>
        {scheduledNote}
        <Popover open={open} onOpenChange={(o) => !o && setQuery(null)}>
            <PopoverAnchor asChild>
                <div
                    ref={boxRef}
                    className={cn("rounded-xl border bg-card p-1.5 shadow-xs", encrypting ? "border-success/60 focus-within:border-success" : "border-border-strong focus-within:border-muted-foreground")}
                    onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
                    onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } }}
                >
                <PendingAttachments files={files} onRemove={(key) => setFiles((prev) => prev.filter((f) => f.key !== key))} />
                <PendingRecordShares records={records} onRemove={(r) => setRecords((prev) => prev.filter((x) => !(x.entity_type === r.entity_type && x.entity_id === r.entity_id)))} />
                {expiry && (
                    <div className="mx-1 mt-0.5 flex w-fit items-center gap-1 rounded-md bg-warning-soft px-1.5 py-0.5 text-xs text-warning">
                        <Timer className="size-3.5" /> {describeExpiry(expiry)}
                        <button type="button" className="ml-0.5 rounded-sm hover:bg-warning/15" aria-label="Remove the timer" onClick={() => setExpiry(null)}><X className="size-3.5" /></button>
                    </div>
                )}
                <div className="flex flex-col">
                    <Textarea
                        ref={ref}
                        value={text}
                        onChange={(e) => onChange(e.target.value)}
                        onKeyDown={onKeyDown}
                        onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); addFiles(e.clipboardData.files); } }}
                        placeholder={placeholder}
                        autoFocus={autoFocus}
                        rows={1}
                        aria-label={placeholder}
                        className="max-h-60 min-h-10 resize-none border-0 bg-transparent px-2 py-2 text-[15px] shadow-none focus-visible:ring-0 [field-sizing:content]"
                    />
                    {dictation.listening && (
                        <div className="mx-2 mb-1 flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
                            <span className="size-2 shrink-0 animate-pulse rounded-full bg-danger" />
                            <span className="truncate">{dictation.interim ? dictation.interim : "Listening… speak and your words are typed here."}</span>
                        </div>
                    )}
                    <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
                    <div className="flex items-center gap-0.5 px-0.5 pt-0.5">
                        <DropdownMenu open={plusOpen} onOpenChange={setPlusOpen}>
                            <DropdownMenuTrigger asChild>
                                <Button type="button" variant="ghost" size="icon-sm" aria-label="Attach" className={cn("rounded-full", plusOpen && "bg-accent")}>
                                    {plusOpen ? <X /> : <Plus />}
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" side="top" sideOffset={8} className="w-72 p-1.5" onCloseAutoFocus={(e) => e.preventDefault()}>
                                <DropdownMenuItem className="gap-2.5 px-2.5 py-2" onSelect={() => setSnippetOpen(true)}>
                                    <TextCursorInput /> Text snippet <DropdownMenuShortcut>{MOD}Shift+Enter</DropdownMenuShortcut>
                                </DropdownMenuItem>
                                <DropdownMenuItem className="gap-2.5 px-2.5 py-2" disabled={files.length >= 10} onSelect={() => fileRef.current?.click()}>
                                    <LaptopMinimal /> Upload from your computer <DropdownMenuShortcut>{MOD}O</DropdownMenuShortcut>
                                </DropdownMenuItem>
                                {canPoll && (
                                    <DropdownMenuItem className="gap-2.5 px-2.5 py-2" onSelect={() => setPollOpen(true)}>
                                        <Vote /> Poll
                                    </DropdownMenuItem>
                                )}
                                {shareable.length > 0 && (
                                    <>
                                        <DropdownMenuSeparator />
                                        <ShareMenu types={shareable} disabled={records.length >= 10} onPick={setShareType} />
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
                            <PopoverTrigger asChild>
                                <Button type="button" variant="ghost" size="icon-sm" aria-label="Add emoji"><Smile /></Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto border-0 bg-transparent p-0 shadow-none" align="start" side="top" onCloseAutoFocus={(e) => { e.preventDefault(); ref.current?.focus(); }}>
                                <EmojiPicker onSelect={insertEmoji} />
                            </PopoverContent>
                        </Popover>
                        <Button type="button" variant="ghost" size="icon-sm" aria-label="Mention someone" title="Mention someone" onClick={startMention}>
                            <AtSign />
                        </Button>
                        {(clipsOk || dictation.supported) && divider}
                        {clipsOk && (
                            <>
                                <Button type="button" variant="ghost" size="icon-sm" aria-label="Record a video clip" title="Record a video clip" onClick={() => setClipMode("video")} disabled={files.length >= 10}>
                                    <Video />
                                </Button>
                                <Button type="button" variant="ghost" size="icon-sm" aria-label="Record an audio clip" title="Record an audio clip" onClick={() => setClipMode("audio")} disabled={files.length >= 10}>
                                    <Mic />
                                </Button>
                            </>
                        )}
                        {dictation.supported && (
                            <Button
                                type="button" variant="ghost" size="icon-sm" onClick={() => { dictation.toggle(); ref.current?.focus(); }}
                                aria-pressed={dictation.listening} aria-label={dictation.listening ? "Stop dictation" : "Dictate"} title={dictation.listening ? "Stop dictation" : "Dictate: type with your voice"}
                                className={cn(dictation.listening && "bg-danger-soft text-danger hover:bg-danger-soft hover:text-danger")}
                            >
                                <AudioLines />
                            </Button>
                        )}
                        {encrypting && <span className="ml-1 hidden items-center gap-1 text-xs text-success sm:flex"><Lock className="size-3" /> Encrypted</span>}
                        <div className="ml-auto flex items-center pl-2">
                            <Button type="button" size="icon-sm" className={cn("h-8 w-10", hasSendOptions && "rounded-r-none")} onClick={() => send()} disabled={sendDisabled} aria-label="Send">
                                <SendHorizontal />
                            </Button>
                            {hasSendOptions && (
                                <SendOptionsMenu
                                    sendDisabled={sendDisabled}
                                    onSchedule={canSchedule ? (at) => send(at) : undefined}
                                    expiry={expiry}
                                    onExpiryChange={canTimer ? setExpiry : undefined}
                                    encryption={canToggle ? { on: lockOn, onChange: chooseEncryption, disabledReason: files.length > 0 ? "Remove the attached files to change encryption" : undefined } : undefined}
                                />
                            )}
                        </div>
                    </div>
                </div>
                </div>
            </PopoverAnchor>
            <PopoverContent
                side="top" align="start" sideOffset={6}
                className="w-[min(26rem,var(--radix-popover-trigger-width))] overflow-hidden rounded-lg p-0"
                onOpenAutoFocus={(e) => e.preventDefault()}
                // Clicks and focus inside the message box (the field, the @ button) keep the list open; the caret decides.
                onInteractOutside={(e) => { if (boxRef.current?.contains(e.target as Node)) e.preventDefault(); }}
            >
                <Command shouldFilter={false} value={active} onValueChange={setActive} loop>
                    <CommandList className="max-h-80 py-1">
                        {inChannel.length > 0 && (
                            <CommandGroup className="p-0">
                                {inChannel.map((m) => (
                                    <CommandItem key={m.membership_id} value={m.membership_id} onSelect={pick} className={mentionRow}>
                                        <PersonAvatar size="sm" name={m.name} src={m.profile_photo_url} />
                                        <span className="truncate font-semibold">{m.name}</span>
                                        <PresenceDot state={presenceOf(m.membership_id)} />
                                        {m.job_title && <span className={mutedInRow}>{m.job_title}</span>}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}
                        {broadcasts.length > 0 && (
                            <CommandGroup className="p-0">
                                {broadcasts.map((b) => (
                                    <CommandItem key={b.key} value={`@${b.key}`} onSelect={pick} className={mentionRow}>
                                        <Megaphone className="!size-5 px-0.5" />
                                        <span className="font-semibold">{b.label}</span>
                                        <span className={mutedInRow}>{b.hint}.</span>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}
                        {notInChannel.length > 0 && (
                            <CommandGroup className="p-0">
                                {notInChannel.map((m) => (
                                    <CommandItem key={m.membership_id} value={m.membership_id} onSelect={pick} className={mentionRow} title="Not in this conversation: they won't be notified unless they are added">
                                        <PersonAvatar size="sm" name={m.name} src={m.profile_photo_url} />
                                        <span className="truncate font-semibold">{m.name}</span>
                                        <PresenceDot state={presenceOf(m.membership_id)} />
                                        {m.job_title && <span className={mutedInRow}>{m.job_title}</span>}
                                        <span className={cn("ml-auto shrink-0 pl-3 text-xs", mutedInRow)}>Not in channel</span>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        )}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
        <SnippetDialog open={snippetOpen} onOpenChange={setSnippetOpen} channelId={channelId} onCreate={createSnippet} />
        <ShareRecordDialog open={!!shareType} onOpenChange={(o) => !o && setShareType(null)} initialType={shareType ?? "WIKI_PAGE"} selected={records} onPick={(r) => setRecords((prev) => (prev.length >= 10 ? prev : [...prev, r]))} />
        <PollDialog
            open={pollOpen}
            onOpenChange={setPollOpen}
            channelId={channelId}
            note={encrypting ? "This conversation is end-to-end encrypted, but the poll is stored in Docs and is not." : undefined}
            onSaved={sharePoll}
        />
        <ClipRecorderDialog mode={clipMode} onClose={() => setClipMode(null)} onDone={(file, mode) => addFiles([file], mode === "audio" ? "VOICE_MESSAGE" : undefined)} />
        </>
    );
}
