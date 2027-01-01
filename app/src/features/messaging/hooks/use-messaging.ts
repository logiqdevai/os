import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { restore, snapshot } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import * as service from "../services/messaging.services";
import type { Message, MessagePage, MessageSearchParams, MyChannel, ReactionGroup, ReplaceAttachment, ThreadResponse, UploadedAttachment } from "../interfaces/messaging.interfaces";
import type { ErrorToastMeta } from "@/lib/query/mutation-meta";

export const MESSAGING_KEY = ["messaging"] as const;
export const messagingKeys = {
    mine: [...MESSAGING_KEY, "channels", "mine"] as const,
    browse: (params: Record<string, unknown>) => [...MESSAGING_KEY, "channels", "browse", params] as const,
    channel: (id: string) => [...MESSAGING_KEY, "channel", id] as const,
    members: (id: string) => [...MESSAGING_KEY, "members", id] as const,
    messages: (channelId: string) => [...MESSAGING_KEY, "messages", channelId] as const,
    thread: (rootId: string) => [...MESSAGING_KEY, "thread", rootId] as const,
    pins: (channelId: string) => [...MESSAGING_KEY, "pins", channelId] as const,
    files: (channelId: string) => [...MESSAGING_KEY, "files", channelId] as const,
    draft: (channelId: string, threadRootId?: string) => [...MESSAGING_KEY, "draft", channelId, threadRootId ?? "root"] as const,
    threads: [...MESSAGING_KEY, "inbox", "threads"] as const,
    mentions: [...MESSAGING_KEY, "inbox", "mentions"] as const,
    saved: [...MESSAGING_KEY, "inbox", "saved"] as const,
    search: (params: Record<string, unknown>) => [...MESSAGING_KEY, "search", params] as const,
    directory: [...MESSAGING_KEY, "directory"] as const,
    presence: [...MESSAGING_KEY, "presence"] as const,
    /** 12 §11 — my scheduled messages (all, or one conversation). */
    scheduled: (channelId?: string) => [...MESSAGING_KEY, "scheduled", channelId ?? "all"] as const,
    /** 12 §64 — tasks and tickets created from a message. */
    workItems: (messageId: string) => [...MESSAGING_KEY, "work-items", messageId] as const,
};

// ------------------------------------------------------------------------------------------------
// Queries
// ------------------------------------------------------------------------------------------------

export const useMyChannels = () => useQuery({ queryKey: messagingKeys.mine, queryFn: service.getMyChannels, staleTime: 30_000 });
/** Archived channels I am a member of (private ones are not in the browser), for the Archived view of the channel browser. */
export const useMyArchivedChannels = (enabled: boolean) =>
    useQuery({
        queryKey: [...MESSAGING_KEY, "channels", "mine-archived"],
        queryFn: service.getMyChannelsWithArchived,
        select: (d) => d.data.filter((c) => c.status === "ARCHIVED" && c.kind !== "DIRECT" && c.kind !== "GROUP_DIRECT"),
        enabled,
    });
export const useBrowseChannels = (params: Record<string, unknown>) =>
    useQuery({ queryKey: messagingKeys.browse(params), queryFn: () => service.browseChannels(params), placeholderData: keepPreviousData });
/** Teams and projects a new channel can be created for (with their members). */
export const useChannelSources = (enabled = true) => useQuery({ queryKey: [...MESSAGING_KEY, "channel-sources"], queryFn: () => service.getChannelSources(), enabled, staleTime: 30_000 });
export const useChannel = (id: string | undefined) => useQuery({ queryKey: messagingKeys.channel(id ?? ""), queryFn: () => service.getChannel(id as string), enabled: !!id });
export const useChannelMembers = (id: string | undefined, enabled = true) =>
    useQuery({ queryKey: messagingKeys.members(id ?? ""), queryFn: () => service.getChannelMembers(id as string), enabled: !!id && enabled });
export const usePins = (channelId: string | undefined, enabled = true) =>
    useQuery({ queryKey: messagingKeys.pins(channelId ?? ""), queryFn: () => service.getPins(channelId as string), enabled: !!channelId && enabled });
/** Files shared in a channel (Files tab); refreshed when a message with files arrives. */
export const useChannelFiles = (channelId: string | undefined, enabled = true) =>
    useQuery({ queryKey: messagingKeys.files(channelId ?? ""), queryFn: () => service.getChannelFiles(channelId as string), enabled: !!channelId && enabled });
export const useThread = (rootId: string | undefined) => useQuery({ queryKey: messagingKeys.thread(rootId ?? ""), queryFn: () => service.getThread(rootId as string), enabled: !!rootId });
export const useDraft = (channelId: string | undefined, threadRootId?: string) =>
    useQuery({ queryKey: messagingKeys.draft(channelId ?? "", threadRootId), queryFn: () => service.getDraft(channelId as string, threadRootId), enabled: !!channelId, staleTime: Infinity, gcTime: 0 });
export const useThreadsInbox = () => useQuery({ queryKey: messagingKeys.threads, queryFn: service.getThreadsInbox });
export const useMentions = () => useQuery({ queryKey: messagingKeys.mentions, queryFn: service.getMentions });
export const useSavedMessages = () => useQuery({ queryKey: messagingKeys.saved, queryFn: service.getSaved });
/** 12 §30 — message search; `enabled` false until there is text (2+ characters) or a filter. */
export const useMessageSearch = (params: MessageSearchParams, enabled = true) =>
    useQuery({ queryKey: messagingKeys.search(params as Record<string, unknown>), queryFn: () => service.searchMessages(params), enabled, placeholderData: keepPreviousData, staleTime: 15_000 });
export const useDirectory = () => useQuery({ queryKey: messagingKeys.directory, queryFn: () => service.getDirectory(), staleTime: STALE.config });
/** Snapshot of who is online. The realtime stream pushes every change and refetches this on (re)connect, so it is polled only while disconnected. */
export const useOnlinePresence = (live = false) => useQuery({ queryKey: messagingKeys.presence, queryFn: service.getOnlinePresence, staleTime: 15_000, refetchInterval: live ? false : 30_000 });

/** Channel messages, newest page first; `before` cursor loads older pages. */
export const useChannelMessages = (channelId: string | undefined) =>
    useInfiniteQuery({
        queryKey: messagingKeys.messages(channelId ?? ""),
        queryFn: ({ pageParam }) => service.getMessages(channelId as string, { before: pageParam, limit: 50 }),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (last) => (last.has_more ? last.data[0]?.id : undefined),
        enabled: !!channelId,
        staleTime: 60_000,
    });

/** Flatten pages into chronological order. */
export const flattenMessages = (data: InfiniteData<MessagePage> | undefined): Message[] => (data ? [...data.pages].reverse().flatMap((p) => p.data) : []);

// ------------------------------------------------------------------------------------------------
// Cache patching (used by mutations and the realtime stream)
// ------------------------------------------------------------------------------------------------

type MessagesCache = InfiniteData<MessagePage, string | undefined>;

const mapPages = (data: MessagesCache | undefined, fn: (m: Message) => Message | null): MessagesCache | undefined =>
    data && { ...data, pages: data.pages.map((p) => ({ ...p, data: p.data.map(fn).filter((m): m is Message => !!m) })) };

/** Insert or replace a top-level message (dedupe by id / client_message_id). */
export function upsertChannelMessage(qc: QueryClient, message: Message) {
    qc.setQueryData<MessagesCache>(messagingKeys.messages(message.channel_id), (data) => {
        if (!data) return data;
        let found = false;
        const pages = data.pages.map((p) => ({
            ...p,
            data: p.data.map((m) => {
                if (m.id === message.id || (message.client_message_id && m.client_message_id === message.client_message_id)) {
                    found = true;
                    // Client-only plaintext of an encrypted message goes once the server copy arrives (it is decrypted from then on).
                    return { ...m, ...message, is_saved: message.is_saved ?? m.is_saved, pending: message.pending, local_plain: message.local_plain, encrypted_files: message.encrypted_files };
                }
                return m;
            }),
        }));
        if (!found && pages.length) pages[0] = { ...pages[0], data: [...pages[0].data, message] };
        return { ...data, pages };
    });
}

export function patchMessageEverywhere(qc: QueryClient, channelId: string, id: string, patch: (m: Message) => Message | null) {
    qc.setQueryData<MessagesCache>(messagingKeys.messages(channelId), (data) => mapPages(data, (m) => (m.id === id ? patch(m) : m)));
    qc.setQueriesData<ThreadResponse>({ queryKey: [...MESSAGING_KEY, "thread"] }, (t) => {
        if (!t) return t;
        if (t.root.id === id) {
            const root = patch(t.root);
            return root ? { ...t, root } : t;
        }
        return { ...t, replies: t.replies.map((m) => (m.id === id ? patch(m) : m)).filter((m): m is Message => !!m) };
    });
}

export function upsertThreadReply(qc: QueryClient, message: Message) {
    if (!message.parent_message_id) return;
    qc.setQueryData<ThreadResponse>(messagingKeys.thread(message.parent_message_id), (t) => {
        if (!t) return t;
        const idx = t.replies.findIndex((m) => m.id === message.id || (!!message.client_message_id && m.client_message_id === message.client_message_id));
        if (idx >= 0) {
            const replies = [...t.replies];
            replies[idx] = { ...replies[idx], ...message, pending: message.pending, local_plain: message.local_plain, encrypted_files: message.encrypted_files };
            return { ...t, replies };
        }
        return { ...t, replies: [...t.replies, message], root: { ...t.root, reply_count: t.root.reply_count + 1, last_reply_at: message.created_at } };
    });
}

export function bumpReplyCount(qc: QueryClient, channelId: string, rootId: string, delta: number, at?: string) {
    qc.setQueryData<MessagesCache>(messagingKeys.messages(channelId), (data) =>
        mapPages(data, (m) => (m.id === rootId ? { ...m, reply_count: Math.max(0, m.reply_count + delta), last_reply_at: at ?? m.last_reply_at } : m)),
    );
}

export function setReactions(qc: QueryClient, channelId: string, id: string, reactions: ReactionGroup[]) {
    patchMessageEverywhere(qc, channelId, id, (m) => ({ ...m, reactions }));
}

export function patchMyChannel(qc: QueryClient, channelId: string, patch: Partial<MyChannel>) {
    qc.setQueryData<{ data: MyChannel[] }>(messagingKeys.mine, (d) => d && { data: d.data.map((c) => (c.id === channelId ? { ...c, ...patch } : c)) });
}

// ------------------------------------------------------------------------------------------------
// Mutations — Linear-style: the UI changes at once, a refused request rolls back, failures are toasted once by the
// global MutationCache (meta.errorTitle). No success toasts. The realtime stream keeps every cache in sync afterwards.
// ------------------------------------------------------------------------------------------------

/** Message caches touched by message-level changes: the channel's pages and every open thread. */
const messageRoots = (channelId: string): QueryKey[] => [messagingKeys.messages(channelId), [...MESSAGING_KEY, "thread"]];

/**
 * Optimistic messaging mutation: `apply` patches the caches under `roots` before the request, a failure restores them.
 * Nothing is refetched on success (the response / realtime event carries the result) unless `refresh` says so.
 */
function useMessagingOptimistic<TVars, TData>({ mutationFn, roots, apply, onDone, refresh, meta }: {
    mutationFn: (v: TVars) => Promise<TData>;
    roots: (v: TVars) => QueryKey[];
    apply: (qc: QueryClient, v: TVars) => void;
    onDone?: (qc: QueryClient, data: TData, v: TVars) => void;
    refresh?: (v: TVars) => QueryKey[];
    meta: ErrorToastMeta;
}) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn,
        meta,
        onMutate: async (v: TVars) => {
            const snap = await snapshot(qc, roots(v));
            apply(qc, v);
            return { snap };
        },
        onError: (_e, _v, ctx) => restore(qc, ctx?.snap),
        onSuccess: (data, v) => onDone?.(qc, data, v),
        onSettled: (_d, _e, v) => { for (const queryKey of refresh?.(v) ?? []) qc.invalidateQueries({ queryKey }); },
    });
}

function useInvalidating<TVars, TData>(fn: (v: TVars) => Promise<TData>, meta: ErrorToastMeta, keys: (v: TVars, data?: TData) => QueryKey[] = () => [MESSAGING_KEY]) {
    const qc = useQueryClient();
    return useMutation({ mutationFn: fn, meta, onSettled: (d, _e, v) => { for (const queryKey of keys(v, d)) qc.invalidateQueries({ queryKey }); } });
}

/** 12 §56 — turn on end-to-end encryption for a whole conversation (one-way). */
export const useEnableEncryption = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.enableChannelEncryption,
        meta: { errorTitle: "Could not turn on encryption" },
        // The header badge and the composer switch at once; the rest refreshes behind.
        onSuccess: (c) => qc.setQueryData(messagingKeys.channel(c.id), c),
        onSettled: () => { for (const queryKey of [messagingKeys.mine, [...MESSAGING_KEY, "encryption"]]) qc.invalidateQueries({ queryKey }); },
    });
};
export const useDisableEncryption = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.disableChannelEncryption,
        meta: { errorTitle: "Could not turn off encryption" },
        onSuccess: (c) => qc.setQueryData(messagingKeys.channel(c.id), c),
        onSettled: (_c, _e, id) => {
            for (const queryKey of [messagingKeys.mine, [...MESSAGING_KEY, "encryption"], messagingKeys.draft(id)]) qc.invalidateQueries({ queryKey });
        },
    });
};
/** Creating is explicit (dialog); the new channel opens. */
export const useCreateChannel = () => useInvalidating(service.createChannel, { errorTitle: "Could not create the channel" });
/** Channel name / topic / description edits show at once in the header and the sidebar. */
const useChannelUpdate = (meta: ErrorToastMeta) =>
    useMessagingOptimistic({
        mutationFn: service.updateChannel,
        meta,
        roots: (v) => [messagingKeys.channel(v.id), messagingKeys.mine],
        apply: (qc, { id, ...patch }) => {
            qc.setQueryData(messagingKeys.channel(id), (c: object | undefined) => c && { ...c, ...patch });
            patchMyChannel(qc, id, patch as Partial<MyChannel>);
        },
        onDone: (qc, c) => qc.setQueryData(messagingKeys.channel(c.id), c),
        refresh: () => [messagingKeys.mine],
    });
export const useUpdateChannel = () => useChannelUpdate({ errorTitle: "Could not update the channel" });
/** Autosaved channel details dialog: failures show in its <SaveStatus />. */
export const useAutosaveChannel = () => useChannelUpdate({ errorToast: false });
/** Archive / restore shows at once on the channel; the sidebar refreshes. */
export const useSetChannelArchived = () =>
    useMessagingOptimistic({
        mutationFn: service.setChannelArchived,
        meta: { errorTitle: "Could not update the channel" },
        roots: (v) => [messagingKeys.channel(v.id)],
        apply: (qc, v) => qc.setQueryData(messagingKeys.channel(v.id), (c: object | undefined) => c && { ...c, status: v.archived ? "ARCHIVED" : "ACTIVE", archived_at: v.archived ? new Date().toISOString() : null }),
        refresh: () => [MESSAGING_KEY],
    });
export const useJoinChannel = () => useInvalidating(service.joinChannel, { errorTitle: "Could not join the channel" });
/** The channel leaves the sidebar at once. */
export const useLeaveChannel = () =>
    useMessagingOptimistic({
        mutationFn: service.leaveChannel,
        meta: { errorTitle: "Could not leave the channel" },
        roots: () => [messagingKeys.mine],
        apply: (qc, id: string) => qc.setQueryData<{ data: MyChannel[] }>(messagingKeys.mine, (d) => d && { data: d.data.filter((c) => c.id !== id) }),
        refresh: () => [MESSAGING_KEY],
    });
export const useAddChannelMembers = () => useInvalidating(service.addChannelMembers, { errorTitle: "Could not add the members" }, (v) => [messagingKeys.members(v.id), messagingKeys.channel(v.id)]);
/** The member row disappears at once. `group` uses the group-conversation route (no channel roles there). */
export const useRemoveChannelMember = () =>
    useMessagingOptimistic({
        mutationFn: ({ group, ...v }: { id: string; member_id: string; group?: boolean }) => (group ? service.removeGroupDmMember(v) : service.removeChannelMember(v)),
        meta: { errorTitle: "Could not remove the member" },
        roots: (v) => [messagingKeys.members(v.id)],
        apply: (qc, v) => qc.setQueryData<{ data: { id: string }[] }>(messagingKeys.members(v.id), (d) => d && { ...d, data: d.data.filter((m) => m.id !== v.member_id) }),
        refresh: (v) => [messagingKeys.members(v.id), messagingKeys.channel(v.id)],
    });
/** Star / mute flips at once in the sidebar and the channel header. */
export const useChannelPreferences = () =>
    useMessagingOptimistic({
        mutationFn: service.updateChannelPreferences,
        meta: { errorTitle: "Could not update the channel" },
        roots: (v) => [messagingKeys.mine, messagingKeys.channel(v.id)],
        apply: (qc, v) => {
            const patch = { ...(v.is_favorite !== undefined && { is_favorite: v.is_favorite }), ...(v.muted_until !== undefined && { muted_until: v.muted_until }) };
            patchMyChannel(qc, v.id, patch);
            qc.setQueryData(messagingKeys.channel(v.id), (c: object | undefined) => c && { ...c, ...patch });
        },
        refresh: (v) => [messagingKeys.mine, messagingKeys.channel(v.id)],
    });
/** Delete a group conversation for everyone: it leaves the sidebar at once. */
export const useDeleteGroupDm = () =>
    useMessagingOptimistic({
        mutationFn: service.deleteGroupDm,
        meta: { errorTitle: "Could not delete the conversation" },
        roots: () => [messagingKeys.mine],
        apply: (qc, id: string) => qc.setQueryData<{ data: MyChannel[] }>(messagingKeys.mine, (d) => d && { data: d.data.filter((c) => c.id !== id) }),
        refresh: () => [messagingKeys.mine],
    });
export const useOpenDm = () => useInvalidating(service.openDm, { errorTitle: "Could not open the conversation" }, () => [messagingKeys.mine]);

/**
 * Send a message. Pass `optimistic` (the message as it should look, with a client_message_id) and it shows in the
 * channel / thread at once as "sending"; the REST response and the realtime echo merge into it. A refused message stays
 * in place marked "failed" with Retry (send the same vars again).
 */
export const usePostMessage = () => {
    const qc = useQueryClient();
    const put = (m: Message) => (m.parent_message_id ? upsertThreadReply(qc, m) : upsertChannelMessage(qc, m));
    return useMutation({
        meta: { errorTitle: "Message not sent" },
        /** `encrypt` (12 §56): turns the plain content into ciphertext right before sending (also on Retry). */
        mutationFn: async ({ optimistic: _o, encrypt, ...v }: Parameters<typeof service.postMessage>[0] & { optimistic?: Message; encrypt?: () => Promise<Partial<Parameters<typeof service.postMessage>[0]>> }) =>
            service.postMessage({ ...v, ...(encrypt && (await encrypt())) }),
        onMutate: (v) => { if (v.optimistic) put({ ...v.optimistic, pending: "sending" }); },
        onSuccess: (m) => {
            // 12 §11 — a scheduled message is not in the conversation yet: only in my scheduled list.
            if (m.status === "SCHEDULED") return void qc.invalidateQueries({ queryKey: [...MESSAGING_KEY, "scheduled"] });
            put({ ...m, pending: undefined });
        },
        onError: (_e, v) => { if (v.optimistic) put({ ...v.optimistic, pending: "failed" }); },
    });
};
/** The new text shows at once ("edited"); the previous text comes back if the API refuses. */
export const useEditMessage = () =>
    useMessagingOptimistic({
        /**
         * Encrypted message (12 §56): `body` is the new plain text shown at once, `local_files` its files meanwhile; `encrypt`
         * makes the ciphertext that is sent. `replace_attachments`: files swapped for new uploads (an edited snippet).
         */
        mutationFn: async ({ channel_id: _c, encrypt, local_files: _f, ...v }: { id: string; body: string; channel_id: string; replace_attachments?: ReplaceAttachment[]; local_files?: UploadedAttachment[]; encrypt?: () => Promise<Omit<Parameters<typeof service.editMessage>[0], "id" | "replace_attachments">> }) =>
            service.editMessage(encrypt ? { id: v.id, replace_attachments: v.replace_attachments, ...(await encrypt()) } : v),
        meta: { errorTitle: "Could not edit the message" },
        roots: (v) => messageRoots(v.channel_id),
        apply: (qc, v) => patchMessageEverywhere(qc, v.channel_id, v.id, (m) => ({ ...m, ...(v.encrypt ? { local_plain: { body: v.body, attachments: v.local_files ?? [] } } : { body: v.body }), is_edited: true, edited_at: new Date().toISOString() })),
        onDone: (qc, m) => patchMessageEverywhere(qc, m.channel_id, m.id, (old) => ({ ...old, ...m, local_plain: undefined, is_saved: old.is_saved })),
    });
/** Turn a message into the "This message was deleted" placeholder (`keep`) or drop it from every cache. */
export function markMessageDeleted(qc: QueryClient, channelId: string, id: string, keep: boolean, expired = false) {
    patchMessageEverywhere(qc, channelId, id, (m) => (keep ? { ...m, deleted_at: m.deleted_at ?? new Date().toISOString(), body: "", body_plain: "", reactions: [], attachments: [], encrypted: null, expired: expired || m.expired } : null));
}

// ------------------------------------------------------------------------------------------------
// 12 §11 Scheduled messages and forwarding
// ------------------------------------------------------------------------------------------------

export const useScheduledMessages = (channelId?: string, enabled = true) =>
    useQuery({ queryKey: messagingKeys.scheduled(channelId), queryFn: () => service.getScheduledMessages(channelId), enabled, staleTime: 15_000 });
const invalidateScheduled = (qc: QueryClient) => qc.invalidateQueries({ queryKey: [...MESSAGING_KEY, "scheduled"] });
/** Reschedule (a time that has passed sends it now). */
export const useRescheduleMessage = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.rescheduleMessage,
        meta: { errorTitle: "Could not reschedule the message" },
        onSuccess: (m) => {
            if (m.status !== "SENT") return;
            if (m.parent_message_id) upsertThreadReply(qc, m);
            else upsertChannelMessage(qc, m);
        },
        onSettled: () => invalidateScheduled(qc),
    });
};
/** 12 §11 — change when my message disappears (a new timer, a date and time, or off). */
export const useSetMessageExpiry = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.setMessageExpiry,
        meta: { errorTitle: "Could not change the timer" },
        onSuccess: (m) => {
            patchMessageEverywhere(qc, m.channel_id, m.id, (old) => ({ ...old, ...m, is_saved: old.is_saved }));
            if (m.status !== "SENT") invalidateScheduled(qc);
        },
    });
};
/** Cancel a scheduled message (it is removed: nobody saw it). */
export const useCancelScheduled = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id }: { id: string }) => service.deleteMessage(id),
        meta: { errorTitle: "Could not cancel the message" },
        onSettled: () => invalidateScheduled(qc),
    });
};
export const useForwardMessage = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.forwardMessage,
        meta: { errorTitle: "Could not forward the message" },
        onSuccess: (res) => res.data.forEach((m) => upsertChannelMessage(qc, m)),
    });
};
/** The message becomes "deleted" at once; when the server says no placeholder is kept, it then disappears. */
export const useDeleteMessage = () =>
    useMessagingOptimistic({
        mutationFn: ({ id }: { id: string; channel_id: string }) => service.deleteMessage(id),
        meta: { errorTitle: "Could not delete the message" },
        roots: (v) => messageRoots(v.channel_id),
        apply: (qc, v) => markMessageDeleted(qc, v.channel_id, v.id, true),
        onDone: (qc, res, v) => { if (!res.placeholder) markMessageDeleted(qc, v.channel_id, v.id, false); },
    });

/** Add / remove my reaction locally (the server's groups replace it when the request returns). */
function toggleMyReaction(reactions: ReactionGroup[], emoji: string, me: string | undefined): ReactionGroup[] {
    if (!me) return reactions;
    const group = reactions.find((r) => r.emoji === emoji);
    if (!group) return [...reactions, { emoji, count: 1, membership_ids: [me] }];
    const mine = group.membership_ids.includes(me);
    const next = { ...group, count: group.count + (mine ? -1 : 1), membership_ids: mine ? group.membership_ids.filter((x) => x !== me) : [...group.membership_ids, me] };
    return next.count > 0 ? reactions.map((r) => (r.emoji === emoji ? next : r)) : reactions.filter((r) => r.emoji !== emoji);
}
/** Pass `me` (your membership id) so the reaction shows at once. */
export const useToggleReaction = () =>
    useMessagingOptimistic({
        mutationFn: ({ id, emoji }: { id: string; emoji: string; channel_id: string; me?: string }) => service.toggleReaction({ id, emoji }),
        meta: { errorTitle: "Could not react" },
        roots: (v) => messageRoots(v.channel_id),
        apply: (qc, v) => patchMessageEverywhere(qc, v.channel_id, v.id, (m) => ({ ...m, reactions: toggleMyReaction(m.reactions, v.emoji, v.me) })),
        onDone: (qc, r, v) => setReactions(qc, v.channel_id, v.id, r.reactions),
    });
/** Pass `channel_id`: the pin shows at once; the pins list and channel header refresh. */
export const useSetPinned = () =>
    useMessagingOptimistic({
        mutationFn: ({ channel_id: _c, ...v }: { id: string; pinned: boolean; channel_id: string }) => service.setPinned(v),
        meta: { errorTitle: "Could not pin the message" },
        roots: (v) => [...messageRoots(v.channel_id), messagingKeys.pins(v.channel_id)],
        apply: (qc, v) => {
            patchMessageEverywhere(qc, v.channel_id, v.id, (m) => ({ ...m, pinned_at: v.pinned ? new Date().toISOString() : null }));
            if (!v.pinned) qc.setQueryData<{ data: Message[] }>(messagingKeys.pins(v.channel_id), (d) => d && { data: d.data.filter((m) => m.id !== v.id) });
        },
        onDone: (qc, m) => patchMessageEverywhere(qc, m.channel_id, m.id, (old) => ({ ...old, pinned_at: m.pinned_at })),
        refresh: (v) => [messagingKeys.pins(v.channel_id), messagingKeys.channel(v.channel_id)],
    });
/** The bookmark flips at once. */
export const useSetSaved = () =>
    useMessagingOptimistic({
        mutationFn: ({ id, saved }: { id: string; saved: boolean; channel_id: string }) => service.setSaved({ id, saved }),
        meta: { errorTitle: "Could not save the message" },
        roots: (v) => [...messageRoots(v.channel_id), messagingKeys.saved],
        apply: (qc, v) => {
            patchMessageEverywhere(qc, v.channel_id, v.id, (m) => ({ ...m, is_saved: v.saved }));
            if (!v.saved) qc.setQueryData<{ data: { id: string; message?: { id: string } }[] }>(messagingKeys.saved, (d) => d && { data: d.data.filter((x) => x.id !== v.id && x.message?.id !== v.id) });
        },
        refresh: () => [messagingKeys.saved],
    });
/** Background read state: the unread badge clears at once; failures stay silent. */
export const useMarkChannelRead = () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: service.markChannelRead, meta: { errorToast: false }, onMutate: (v) => patchMyChannel(qc, v.id, { unread_count: 0, mention_count: 0 }) });
};
export const useMarkThreadRead = () => useInvalidating(service.markThreadRead, { errorToast: false }, () => [messagingKeys.threads]);
/** Follow / unfollow shows at once in the thread panel. */
export const useSetThreadFollow = () =>
    useMessagingOptimistic({
        mutationFn: service.setThreadFollow,
        meta: { errorTitle: "Could not update the thread" },
        roots: (v) => [messagingKeys.thread(v.id)],
        apply: (qc, v) => qc.setQueryData<ThreadResponse>(messagingKeys.thread(v.id), (t) => t && { ...t, following: v.follow }),
        refresh: (v) => [messagingKeys.thread(v.id), messagingKeys.threads],
    });
/** Draft autosave of the composer: background, never interrupts with a toast. */
export const useSaveDraft = () => useMutation({ mutationFn: service.saveDraft, meta: { errorToast: false } });
export const useMarkMentionsRead = () => useInvalidating(service.markMentionsRead, { errorToast: false }, () => [messagingKeys.mentions]);
export const useUpdateMyPresence = () => useInvalidating(service.updateMyPresence, { errorTitle: "Could not update your status" }, () => [messagingKeys.presence]);

/** Remind me about a message: the calendar (reminders) refreshes; a toast confirms the time. */
export const useRemindMessage = () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: service.remindMessage, meta: { errorTitle: "Could not set the reminder" }, onSuccess: () => qc.invalidateQueries({ queryKey: ["calendar"] }) });
};

// ------------------------------------------------------------------------------------------------
// 12 §64 — tasks and tickets from a chat message
// ------------------------------------------------------------------------------------------------

/** AI draft of a task or ticket from a message (errors are shown in the dialog). */
export const useDraftMessageWorkItem = () => useMutation({ mutationFn: service.draftMessageWorkItem, meta: { errorToast: false } });
export const useMessageWorkItems = (messageId: string | undefined, enabled = true) =>
    useQuery({ queryKey: messagingKeys.workItems(messageId ?? ""), queryFn: () => service.getMessageWorkItems(messageId as string), enabled: !!messageId && enabled });
export const useCreateMessageWorkItem = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.createMessageWorkItem,
        meta: { errorToast: false },
        onSuccess: (_r, v) => {
            void qc.invalidateQueries({ queryKey: messagingKeys.workItems(v.id) });
            void qc.invalidateQueries({ queryKey: ["tasks"] });
            void qc.invalidateQueries({ queryKey: ["support"] });
        },
    });
};
