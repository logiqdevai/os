import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { isSameDay, isToday, isYesterday, parseISO } from "date-fns";
import { Loader2 } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { Message } from "@/features/messaging/interfaces/messaging.interfaces";
import { MessageItem } from "./message-item";

const GROUP_MS = 5 * 60_000;

const dayLabel = (iso: string) => {
    const d = parseISO(iso);
    if (isToday(d)) return "Today";
    if (isYesterday(d)) return "Yesterday";
    return formatDate(d, "EEEE, d MMMM yyyy");
};

interface MessageListProps {
    messages: Message[];
    canPost: boolean;
    onOpenThread?: (rootId: string) => void;
    inThread?: boolean;
    hasMore?: boolean;
    loadingMore?: boolean;
    onLoadMore?: () => void;
    header?: ReactNode;
    empty?: ReactNode;
    /** 12 §30 — scroll to this message once it is loaded and flash it (search results, links to a message). */
    focusId?: string;
}

/** Messages split into calendar days (oldest first), each with its index in the full list. */
function days<T extends { created_at: string }>(messages: T[]) {
    const out: { key: string; items: { m: T; i: number }[] }[] = [];
    messages.forEach((m, i) => {
        const last = out[out.length - 1];
        if (last && isSameDay(parseISO(last.items[0].m.created_at), parseISO(m.created_at))) last.items.push({ m, i });
        else out.push({ key: parseISO(m.created_at).toDateString(), items: [{ m, i }] });
    });
    return out;
}

/** Scrollable message list: day separators, author grouping, sticks to the bottom for new messages, loads older on scroll-up. */
export function MessageList({ messages, canPost, onOpenThread, inThread, hasMore, loadingMore, onLoadMore, header, empty, focusId }: MessageListProps) {
    const ref = useRef<HTMLDivElement>(null);
    const atBottom = useRef(true);
    const prevHeight = useRef(0);
    const prevFirst = useRef<string | undefined>(undefined);
    const lastId = messages[messages.length - 1]?.id;

    // Keep position when older messages are prepended; follow new messages when the reader is at the bottom.
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const first = messages[0]?.id;
        if (prevFirst.current && first !== prevFirst.current && prevHeight.current) {
            el.scrollTop += el.scrollHeight - prevHeight.current;
        } else if (atBottom.current) {
            el.scrollTop = el.scrollHeight;
        }
        prevFirst.current = first;
        prevHeight.current = el.scrollHeight;
    }, [messages, lastId]);

    useEffect(() => {
        const el = ref.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, []);

    // Jump to the focused message once it is on screen (runs after the layout effect above, so it wins).
    const focusedOnce = useRef<string | undefined>(undefined);
    const focusLoaded = !!focusId && messages.some((m) => m.id === focusId);
    useEffect(() => {
        const el = ref.current;
        if (!el || !focusId || !focusLoaded || focusedOnce.current === focusId) return;
        const row = el.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(focusId)}"]`);
        if (!row) return;
        focusedOnce.current = focusId;
        row.scrollIntoView({ block: "center" });
        atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        prevHeight.current = el.scrollHeight;
    }, [focusId, focusLoaded]);

    const onScroll = () => {
        const el = ref.current;
        if (!el) return;
        atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        prevHeight.current = el.scrollHeight;
        if (el.scrollTop < 120 && hasMore && !loadingMore) onLoadMore?.();
    };

    return (
        <div ref={ref} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2" role="log" aria-live="polite" aria-relevant="additions">
            {hasMore && (
                <div className="flex justify-center py-2">
                    {loadingMore ? <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading older messages" /> : (
                        <button type="button" className="text-xs text-primary hover:underline" onClick={onLoadMore}>Load earlier messages</button>
                    )}
                </div>
            )}
            {!hasMore && header}
            {messages.length === 0 && empty}
            {/* One section per day: the sticky day label stays inside its own day, so the next day pushes it away instead of piling up. */}
            {days(messages).map((day) => (
                <section key={day.key} aria-label={inThread ? undefined : dayLabel(day.items[0].m.created_at)}>
                    {!inThread && (
                        <div className="pointer-events-none sticky top-0 z-10 flex items-center gap-3 px-4 py-2" role="separator">
                            <span className="h-px flex-1 bg-border" />
                            <span className="pointer-events-auto rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground shadow-xs">{dayLabel(day.items[0].m.created_at)}</span>
                            <span className="h-px flex-1 bg-border" />
                        </div>
                    )}
                    {day.items.map(({ m, i }) => {
                        const prev = messages[i - 1];
                        const newDay = !prev || !isSameDay(parseISO(prev.created_at), parseISO(m.created_at));
                        const compact =
                            !newDay && !!prev && prev.kind !== "SYSTEM" && m.kind !== "SYSTEM" && !prev.deleted_at &&
                            prev.author?.membership_id === m.author?.membership_id && prev.author?.user_id === m.author?.user_id &&
                            parseISO(m.created_at).getTime() - parseISO(prev.created_at).getTime() < GROUP_MS && (inThread || prev.reply_count === 0);
                        return <MessageItem key={m.client_message_id ?? m.id} message={m} compact={compact} onOpenThread={onOpenThread} inThread={inThread} canPost={canPost} focused={m.id === focusId} />;
                    })}
                </section>
            ))}
        </div>
    );
}
