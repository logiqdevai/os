import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useRealtime, useRealtimeEvent, useRealtimeResync } from "@/hooks/use-realtime";
import * as service from "../services/messaging.services";
import type { Message, MessagePage, MyChannel, Presence, ReactionGroup, TypingEvent } from "../interfaces/messaging.interfaces";
import { breakApartMessage } from "../utils/message-explosion";
import { MESSAGING_KEY, bumpReplyCount, markMessageDeleted, messagingKeys, patchMessageEverywhere, patchMyChannel, setReactions, upsertChannelMessage, upsertThreadReply } from "./use-messaging";

const TYPING_TTL_MS = 6000;
const TYPING_THROTTLE_MS = 3000;

export interface MessagingRealtimeState {
    /** The shared realtime stream is open. */
    connected: boolean;
    /** channel id (or `channel:threadRoot`) → people typing. */
    typing: Record<string, TypingEvent[]>;
    /** membership id → presence pushed since the last snapshot. */
    presence: Record<string, Presence>;
    /** Tell the realtime layer which channel is on screen (no unread bump for it; preview stream for open channels). */
    setActiveChannel: (channelId: string | null) => void;
    /** Throttled typing signal. */
    sendTyping: (channelId: string, threadRootId?: string | null) => void;
    /** Receive events of an open channel you have not joined (this tab only). */
    watchChannel: (channelId: string) => void;
}

export const typingKey = (channelId: string, threadRootId?: string | null) => (threadRootId ? `${channelId}:${threadRootId}` : channelId);

/**
 * Messaging on the shared realtime stream (`messaging.*` events): keeps the TanStack Query caches (messages, threads,
 * sidebar counts, presence, calls, files) in sync with the server, and resyncs them when events may have been missed.
 */
export function useMessagingRealtime(myMembershipId: string | undefined): MessagingRealtimeState {
    const qc = useQueryClient();
    const { connected, ready } = useRealtime();
    const connectionId = connected ? ready?.connection_id ?? null : null;
    const activeRef = useRef<string | null>(null);
    const watchedRef = useRef<string | null>(null);
    const lastTypingRef = useRef<Record<string, number>>({});
    const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
    const [typing, setTyping] = useState<Record<string, TypingEvent[]>>({});
    const [presence, setPresence] = useState<Record<string, Presence>>({});

    const clearTyping = useCallback((key: string, membershipId: string | null) => {
        setTyping((prev) => (prev[key]?.some((t) => t.membership_id === membershipId) ? { ...prev, [key]: prev[key].filter((t) => t.membership_id !== membershipId) } : prev));
    }, []);
    useEffect(() => () => typingTimers.current.forEach(clearTimeout), []);

    // Every (re)connect: presence is not replayed, take a fresh snapshot; a preview stream must be requested again.
    useEffect(() => {
        if (!connectionId) {
            setPresence({}); // events missed while offline would leave stale dots; the next connect refetches the snapshot
            return;
        }
        qc.invalidateQueries({ queryKey: messagingKeys.presence });
        if (watchedRef.current) void service.watchChannel({ channel_id: watchedRef.current, connection_id: connectionId, watching: true }).catch(() => undefined);
    }, [connectionId, qc]);
    // Missed events (long offline, server restart): reload everything Messaging shows.
    useRealtimeResync(() => qc.invalidateQueries({ queryKey: MESSAGING_KEY }));

    useRealtimeEvent<{ channel_id: string; message: Message }>("messaging.message.created", ({ channel_id, message }) => {
        const mine = message.author?.membership_id === myMembershipId;
        if (message.attachments?.length) qc.invalidateQueries({ queryKey: messagingKeys.files(channel_id) });
        if (message.parent_message_id) {
            upsertThreadReply(qc, message);
            bumpReplyCount(qc, channel_id, message.parent_message_id, mine ? 0 : 1, message.created_at);
            qc.invalidateQueries({ queryKey: messagingKeys.threads });
            return;
        }
        upsertChannelMessage(qc, message);
        const row = qc.getQueryData<{ data: MyChannel[] }>(messagingKeys.mine)?.data.find((c) => c.id === channel_id);
        if (!row) {
            qc.invalidateQueries({ queryKey: messagingKeys.mine });
            return;
        }
        const counts = !mine && message.kind !== "SYSTEM" && activeRef.current !== channel_id ? { unread_count: row.unread_count + 1 } : {};
        patchMyChannel(qc, channel_id, { last_message_at: message.created_at, ...counts });
        if (message.author) clearTyping(typingKey(channel_id), message.author.membership_id);
    });
    // 12 §11 — my scheduled messages changed (scheduled, edited, failed, sent, cancelled): only I receive these.
    useRealtimeEvent<{ channel_id: string }>("messaging.message.scheduled", () => qc.invalidateQueries({ queryKey: [...MESSAGING_KEY, "scheduled"] }));
    useRealtimeEvent<{ channel_id: string }>("messaging.message.unscheduled", () => qc.invalidateQueries({ queryKey: [...MESSAGING_KEY, "scheduled"] }));
    useRealtimeEvent<{ channel_id: string; message: Message }>("messaging.message.updated", ({ channel_id, message }) => {
        patchMessageEverywhere(qc, channel_id, message.id, (old) => ({ ...old, ...message, is_saved: old.is_saved }));
    });
    useRealtimeEvent<{ channel_id: string; message_id: string; parent_message_id: string | null; placeholder: boolean; expired?: boolean }>("messaging.message.deleted", ({ channel_id, message_id, parent_message_id, placeholder, expired }) => {
        // A self-destructing message on screen breaks apart first (12 §11), then it is replaced.
        const replace = () => markMessageDeleted(qc, channel_id, message_id, placeholder, expired);
        if (!expired || !breakApartMessage(message_id, replace)) replace();
        qc.invalidateQueries({ queryKey: messagingKeys.files(channel_id) });
        if (parent_message_id) {
            bumpReplyCount(qc, channel_id, parent_message_id, -1);
            qc.setQueryData(messagingKeys.thread(parent_message_id), (t: { root: Message; replies: Message[] } | undefined) =>
                t && { ...t, root: { ...t.root, reply_count: Math.max(0, t.root.reply_count - 1) } });
        }
    });
    useRealtimeEvent<{ channel_id: string; message_id: string; reactions: ReactionGroup[] }>("messaging.reaction.updated", ({ channel_id, message_id, reactions }) => setReactions(qc, channel_id, message_id, reactions));
    useRealtimeEvent<{ channel_id: string }>("messaging.read", ({ channel_id }) => patchMyChannel(qc, channel_id, { unread_count: 0, mention_count: 0 }));
    useRealtimeEvent<{ channel_id: string }>("messaging.mention.created", ({ channel_id }) => {
        const row = qc.getQueryData<{ data: MyChannel[] }>(messagingKeys.mine)?.data.find((c) => c.id === channel_id);
        if (row && activeRef.current !== channel_id) patchMyChannel(qc, channel_id, { mention_count: row.mention_count + 1 });
        qc.invalidateQueries({ queryKey: messagingKeys.mentions });
    });
    useRealtimeEvent<{ message_id: string; is_saved: boolean }>("messaging.saved.updated", ({ message_id, is_saved }) => {
        qc.setQueriesData<InfiniteData<MessagePage>>({ queryKey: [...MESSAGING_KEY, "messages"] }, (d) =>
            d && { ...d, pages: d.pages.map((p) => ({ ...p, data: p.data.map((m) => (m.id === message_id ? { ...m, is_saved } : m)) })) });
        qc.invalidateQueries({ queryKey: messagingKeys.saved });
    });
    const refreshChannel = ({ channel_id }: { channel_id: string }) => {
        qc.invalidateQueries({ queryKey: messagingKeys.mine });
        qc.invalidateQueries({ queryKey: messagingKeys.channel(channel_id) });
        qc.invalidateQueries({ queryKey: messagingKeys.members(channel_id) });
        qc.invalidateQueries({ queryKey: messagingKeys.pins(channel_id) });
    };
    useRealtimeEvent("messaging.channel.created", refreshChannel);
    useRealtimeEvent("messaging.channel.updated", refreshChannel);
    useRealtimeEvent("messaging.channel.removed", refreshChannel);
    useRealtimeEvent("messaging.member.updated", refreshChannel);
    // Huddles / calls (12 §44): refresh the call bars and the calls page (a call that ended disappears at once).
    useRealtimeEvent("messaging.call.updated", () => qc.invalidateQueries({ queryKey: [...MESSAGING_KEY, "calls"] }));
    useRealtimeEvent<TypingEvent>("messaging.typing", (e) => {
        if (e.membership_id === myMembershipId) return;
        const key = typingKey(e.channel_id, e.thread_root_id);
        setTyping((prev) => ({ ...prev, [key]: [...(prev[key] ?? []).filter((t) => t.membership_id !== e.membership_id), e] }));
        const timerKey = `${key}|${e.membership_id}`;
        clearTimeout(typingTimers.current.get(timerKey));
        typingTimers.current.set(timerKey, setTimeout(() => clearTyping(key, e.membership_id), TYPING_TTL_MS));
    });
    useRealtimeEvent<Presence>("messaging.presence", (p) => setPresence((prev) => ({ ...prev, [p.membership_id]: p })));

    const setActiveChannel = useCallback((channelId: string | null) => {
        activeRef.current = channelId;
        const watched = watchedRef.current;
        if (watched && watched !== channelId) {
            watchedRef.current = null;
            if (connectionId) void service.watchChannel({ channel_id: watched, connection_id: connectionId, watching: false }).catch(() => undefined);
        }
    }, [connectionId]);

    const sendTyping = useCallback((channelId: string, threadRootId?: string | null) => {
        const key = typingKey(channelId, threadRootId);
        const now = Date.now();
        if (now - (lastTypingRef.current[key] ?? 0) < TYPING_THROTTLE_MS) return;
        lastTypingRef.current[key] = now;
        void service.sendTyping({ channel_id: channelId, thread_root_id: threadRootId }).catch(() => undefined);
    }, []);

    const watchChannel = useCallback((channelId: string) => {
        watchedRef.current = channelId;
        if (connectionId) void service.watchChannel({ channel_id: channelId, connection_id: connectionId, watching: true }).catch(() => undefined);
    }, [connectionId]);

    return { connected, typing, presence, setActiveChannel, sendTyping, watchChannel };
}
