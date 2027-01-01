import { useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Hash, Lock, LockKeyhole, MessageSquare, Pin, Users } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Message, MessageWithChannel } from "@/features/messaging/interfaces/messaging.interfaces";
import { MessageContent } from "../encryption/encrypted-content";
import { PersonAvatar } from "../person-avatar";
import { useSearchHighlight } from "@/pages/messages/utils/use-search-highlight";
import { Routes } from "@/routes/routes";

const DM_KINDS = ["DIRECT", "GROUP_DIRECT"];

/** Where a result was posted: `#channel`, a lock for private channels, people for DMs. */
export function ChannelTag({ channel, label }: { channel?: MessageWithChannel["channel"]; label?: string }) {
    if (!channel) return label ? <span>{label}</span> : null;
    const dm = DM_KINDS.includes(channel.kind);
    const Icon = dm ? Users : channel.kind === "PRIVATE" ? Lock : Hash;
    return (
        <span className="inline-flex min-w-0 items-center gap-0.5">
            <Icon className="size-3 shrink-0" />
            <span className="truncate">{label ?? (dm ? "Direct message" : channel.name ?? channel.slug)}</span>
        </span>
    );
}

/**
 * 12 §30 — one search result: author, conversation, time and the message with the search terms highlighted. Opens the
 * conversation (or the thread, for replies) scrolled to the message.
 * @route /messages/c/:channelId?message=<id> · ?thread=<rootId>&message=<id>
 */
export function SearchResultCard({ message: m, terms, channelLabel, compact, local, onOpen, extra }: {
    message: Message & { channel?: MessageWithChannel["channel"] };
    terms: string[];
    /** Shown instead of the channel tag (e.g. a DM's people). */
    channelLabel?: string;
    compact?: boolean;
    /** Found on this device in decrypted messages (not by the server). */
    local?: boolean;
    onOpen?: () => void;
    extra?: ReactNode;
}) {
    const ref = useRef<HTMLDivElement>(null);
    useSearchHighlight(ref, terms);
    return (
        <Link
            to={Routes.messages.message(m.channel_id, m.id, m.parent_message_id)}
            onClick={onOpen}
            className={cn("flex gap-3 rounded-lg border border-border bg-card px-3 py-2.5 transition-colors hover:border-border-strong hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", compact && "py-2")}
        >
            <PersonAvatar name={m.author?.name ?? "Unknown"} src={m.author?.profile_photo_url} />
            <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-baseline gap-x-2 text-xs text-muted-foreground">
                    <span className="shrink-0 text-[13px] font-semibold text-foreground">{m.author?.name ?? m.integration_source ?? "Unknown"}</span>
                    <ChannelTag channel={m.channel} label={channelLabel} />
                    {m.parent_message_id && <span className="inline-flex shrink-0 items-center gap-0.5"><MessageSquare className="size-3" /> in a thread</span>}
                    {m.pinned_at && <Pin className="size-3 shrink-0 text-warning" aria-label="Pinned" />}
                    {local && <span className="inline-flex shrink-0 items-center gap-0.5 text-success" title="Found in messages decrypted on this device"><LockKeyhole className="size-3" /> Encrypted</span>}
                    <span className="ml-auto shrink-0 tabular">{formatDateTime(m.created_at)}</span>
                </div>
                <div ref={ref} className="text-[13px]">
                    <MessageContent message={m} bodyClassName={compact ? "line-clamp-2" : "line-clamp-4"} showAttachments={!compact} />
                </div>
                {!compact && m.reply_count > 0 && !m.parent_message_id && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground"><MessageSquare className="size-3" /> {m.reply_count} {m.reply_count === 1 ? "reply" : "replies"}</span>
                )}
                {extra}
            </div>
        </Link>
    );
}
