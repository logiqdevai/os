import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type {
    BrowseChannel, ChannelDetail, ChannelFile, ChannelMemberRow, CreateChannelDto, DirectoryMember, Draft, ForwardMessageDto, MentionItem, Message, MessagePage, MessageSearchParams, MessageSearchResult, MessageWithChannel, MyChannel, PostMessageDto, Presence, ReactionGroup, ReplaceAttachment, SavedItem, ThreadInboxItem, ThreadResponse, UpdateChannelDto, ChannelSources, ChannelEncryptionState, EncryptedContent, EnvelopeOut, KeyVerification, MyEncryptionKeys, PublicKey, CreateMessageWorkItemDto, MessageWorkDraft, MessageWorkItem, MessageWorkKind,
} from "../interfaces/messaging.interfaces";
import type { Paginated } from "@/interfaces/pagination/pagination.interface";

const R = () => ApiRoutes.messaging;

export const getMyChannels = async (): Promise<{ data: MyChannel[] }> => (await axiosInstance.get(R().channels.mine)).data;
/** My channels including archived ones (the archived view of the channel browser). */
export const getMyChannelsWithArchived = async (): Promise<{ data: MyChannel[] }> => (await axiosInstance.get(R().channels.mine, { params: { archived: true } })).data;
export const browseChannels = async (params: Record<string, unknown>): Promise<Paginated<BrowseChannel>> => (await axiosInstance.get(R().channels.browse, { params })).data;
export const getChannelSources = async (search?: string): Promise<ChannelSources> => (await axiosInstance.get(R().channels.sources, { params: { search: search || undefined } })).data;
export const getChannel = async (id: string): Promise<ChannelDetail> => (await axiosInstance.get(R().channels.detail(id))).data;
export const createChannel = async (dto: CreateChannelDto): Promise<ChannelDetail> => (await axiosInstance.post(R().channels.mine, dto)).data;
export const updateChannel = async ({ id, ...dto }: UpdateChannelDto & { id: string }): Promise<ChannelDetail> => (await axiosInstance.patch(R().channels.detail(id), dto)).data;
export const setChannelArchived = async ({ id, archived }: { id: string; archived: boolean }): Promise<ChannelDetail> =>
    (await axiosInstance.post(archived ? R().channels.archive(id) : R().channels.unarchive(id))).data;
export const joinChannel = async (id: string): Promise<ChannelDetail> => (await axiosInstance.post(R().channels.join(id))).data;
export const leaveChannel = async (id: string) => (await axiosInstance.post(R().channels.leave(id))).data;
export const getChannelMembers = async (id: string): Promise<{ data: ChannelMemberRow[] }> => (await axiosInstance.get(R().channels.members(id))).data;
export const addChannelMembers = async ({ id, membership_ids }: { id: string; membership_ids: string[] }): Promise<{ data: ChannelMemberRow[] }> =>
    (await axiosInstance.post(R().channels.members(id), { membership_ids })).data;
export const removeChannelMember = async ({ id, member_id }: { id: string; member_id: string }) => (await axiosInstance.delete(R().channels.member(id, member_id))).data;
/** Group conversations (the person who started it): remove someone / delete the conversation for everyone. */
export const removeGroupDmMember = async ({ id, member_id }: { id: string; member_id: string }) => (await axiosInstance.delete(R().dm_member(id, member_id))).data;
export const deleteGroupDm = async (id: string): Promise<{ success: boolean }> => (await axiosInstance.delete(R().dm(id))).data;
export const updateChannelPreferences = async ({ id, ...dto }: { id: string; is_favorite?: boolean; muted_until?: string | null }) =>
    (await axiosInstance.patch(R().channels.preferences(id), dto)).data;
export const openDm = async ({ membership_ids, encrypted }: { membership_ids: string[]; encrypted?: boolean }): Promise<ChannelDetail> => (await axiosInstance.post(R().dms, { membership_ids, ...(encrypted && { encrypted }) })).data;

export const getChannelFiles = async (channelId: string): Promise<{ data: ChannelFile[] }> => (await axiosInstance.get(R().channels.files(channelId), { params: { limit: 100 } })).data;

export const getMessages = async (channelId: string, params: { before?: string; after?: string; limit?: number }): Promise<MessagePage> =>
    (await axiosInstance.get(R().channels.messages(channelId), { params })).data;
export const postMessage = async ({ channelId, ...dto }: PostMessageDto & { channelId: string }): Promise<Message> => (await axiosInstance.post(R().channels.messages(channelId), dto)).data;
/** `replace_attachments`: files of the message swapped for new uploads (an edited snippet). */
export const editMessage = async ({ id, ...dto }: { id: string; body: string; encrypted?: EncryptedContent; mentioned_membership_ids?: string[]; mentions_channel?: boolean; replace_attachments?: ReplaceAttachment[] }): Promise<Message> =>
    (await axiosInstance.patch(R().messages.detail(id), dto)).data;
/** `placeholder`: the message stays as "This message was deleted" (organization setting, or it has replies). */
/** 12 §11 — scheduled messages and forwarding. */
export const getScheduledMessages = async (channelId?: string): Promise<{ data: MessageWithChannel[] }> =>
    (await axiosInstance.get(R().scheduled, { params: channelId ? { channel_id: channelId } : undefined })).data;
export const rescheduleMessage = async ({ id, scheduled_for }: { id: string; scheduled_for: string }): Promise<Message> => (await axiosInstance.patch(R().messages.schedule(id), { scheduled_for })).data;
/** 12 §11 — change when my message disappears: a timer from now, a date and time, or off. */
export const setMessageExpiry = async ({ id, ...body }: { id: string; expire_after_seconds?: number; expires_at?: string; off?: boolean }): Promise<Message> => (await axiosInstance.patch(R().messages.expiry(id), body)).data;
export const forwardMessage = async ({ id, ...dto }: ForwardMessageDto & { id: string }): Promise<{ data: Message[] }> => (await axiosInstance.post(R().messages.forward(id), dto)).data;
export const deleteMessage = async (id: string): Promise<{ success: boolean; placeholder: boolean }> => (await axiosInstance.delete(R().messages.detail(id))).data;
export const getThread = async (id: string): Promise<ThreadResponse> => (await axiosInstance.get(R().messages.thread(id))).data;
export const markThreadRead = async (id: string) => (await axiosInstance.post(R().messages.thread_read(id))).data;
export const setThreadFollow = async ({ id, follow }: { id: string; follow: boolean }) =>
    (follow ? await axiosInstance.put(R().messages.follow(id)) : await axiosInstance.delete(R().messages.follow(id))).data;
export const toggleReaction = async ({ id, emoji }: { id: string; emoji: string }): Promise<{ added: boolean; reactions: ReactionGroup[] }> =>
    (await axiosInstance.post(R().messages.reactions(id), { emoji })).data;
export const setPinned = async ({ id, pinned }: { id: string; pinned: boolean }): Promise<Message> =>
    (pinned ? await axiosInstance.put(R().messages.pin(id)) : await axiosInstance.delete(R().messages.pin(id))).data;
export const setSaved = async ({ id, saved }: { id: string; saved: boolean }): Promise<{ message_id: string; is_saved: boolean }> =>
    (saved ? await axiosInstance.put(R().messages.save(id), {}) : await axiosInstance.delete(R().messages.save(id))).data;
export const getPins = async (channelId: string): Promise<{ data: Message[] }> => (await axiosInstance.get(R().channels.pins(channelId))).data;
export const markChannelRead = async ({ id, message_id }: { id: string; message_id?: string }) => (await axiosInstance.post(R().channels.read(id), { message_id })).data;

export const getDraft = async (channelId: string, threadRootId?: string): Promise<Draft | null> =>
    (await axiosInstance.get(R().channels.draft(channelId), { params: { thread_root_message_id: threadRootId } })).data || null;
export const saveDraft = async ({ channelId, ...dto }: { channelId: string; body: string; thread_root_message_id?: string; encrypted?: { ciphertext: string; iv: string; epoch: number } }) =>
    (await axiosInstance.put(R().channels.draft(channelId), dto)).data;

// 12 §56 End-to-end encryption (keys are made and opened in the browser: lib/e2ee)
export const getKeyVerifications = async (): Promise<{ data: KeyVerification[] }> => (await axiosInstance.get(R().encryption.verifications)).data;
export const verifyKey = async ({ userId, ...body }: { userId: string; key_id: string; fingerprint: string; verifier_key_id: string; signature: string }): Promise<{ data: KeyVerification[] }> =>
    (await axiosInstance.put(R().encryption.verification(userId), body)).data;
export const unverifyKey = async (userId: string): Promise<{ data: KeyVerification[] }> => (await axiosInstance.delete(R().encryption.verification(userId))).data;
export const getMyEncryptionKeys = async (): Promise<MyEncryptionKeys> => (await axiosInstance.get(R().encryption.my_keys)).data;
export const registerEncryptionKeys = async (body: object): Promise<MyEncryptionKeys> => (await axiosInstance.post(R().encryption.my_keys, body)).data;
export const rewrapEncryptionKeys = async (body: object): Promise<MyEncryptionKeys> => (await axiosInstance.patch(R().encryption.my_keys, body)).data;
export const reportRecoveryUsed = async () => (await axiosInstance.post(R().encryption.recovery_used)).data;
export const getPublicKeys = async (params: { user_ids?: string[]; key_ids?: string[] }): Promise<{ data: PublicKey[] }> =>
    (await axiosInstance.get(R().encryption.public_keys, { params: { user_ids: params.user_ids?.join(",") || undefined, key_ids: params.key_ids?.join(",") || undefined } })).data;
export const getChannelEncryption = async (channelId: string): Promise<ChannelEncryptionState> => (await axiosInstance.get(R().channels.encryption(channelId))).data;
export const enableChannelEncryption = async ({ id, share_history_with_new_members }: { id: string; share_history_with_new_members?: boolean }): Promise<ChannelDetail> =>
    (await axiosInstance.post(R().channels.encryption(id), { share_history_with_new_members })).data;
/** 12 §56 — turn encryption off again: new messages are plain; earlier encrypted ones stay encrypted. */
export const disableChannelEncryption = async (id: string): Promise<ChannelDetail> => (await axiosInstance.delete(R().channels.encryption(id))).data;
export const createKeyEpoch = async ({ channelId, ...body }: { channelId: string; epoch: number; envelopes: EnvelopeOut[] }): Promise<ChannelEncryptionState> =>
    (await axiosInstance.post(R().channels.key_epochs(channelId), body)).data;
export const addKeyEnvelopes = async ({ channelId, envelopes }: { channelId: string; envelopes: (EnvelopeOut & { epoch: number })[] }): Promise<{ added: number }> =>
    (await axiosInstance.post(R().channels.key_envelopes(channelId), { envelopes })).data;

export const searchMessages = async (params: MessageSearchParams): Promise<MessageSearchResult> => {
    const list = (v?: string[]) => (v?.length ? v.join(",") : undefined);
    const query = { ...params, q: params.q || undefined, channel_ids: list(params.channel_ids), from: list(params.from), mentions: list(params.mentions), has: list(params.has), threads_only: params.threads_only || undefined, saved: params.saved || undefined };
    return (await axiosInstance.get(R().search, { params: query })).data;
};
export const getThreadsInbox = async (): Promise<{ data: ThreadInboxItem[] }> => (await axiosInstance.get(R().threads)).data;
export const getMentions = async (): Promise<{ data: MentionItem[] }> => (await axiosInstance.get(R().mentions)).data;
export const markMentionsRead = async () => (await axiosInstance.post(R().mentions_read)).data;
export const getSaved = async (): Promise<{ data: SavedItem[] }> => (await axiosInstance.get(R().saved)).data;
export const getDirectory = async (search?: string): Promise<{ data: DirectoryMember[] }> => (await axiosInstance.get(R().directory, { params: { search, limit: 500 } })).data;
export const getOnlinePresence = async (): Promise<{ data: Presence[] }> => (await axiosInstance.get(R().presence)).data;
export const updateMyPresence = async (dto: { manual_state?: string | null; status_text?: string | null; status_emoji?: string | null; status_expires_at?: string | null }): Promise<Presence> =>
    (await axiosInstance.put(R().presence_me, dto)).data;

// Realtime helpers (the stream itself is shared: components/providers/realtime-provider.tsx)
/** "I am typing" (live only; callers throttle). */
export const sendTyping = async ({ channel_id, thread_root_id }: { channel_id: string; thread_root_id?: string | null }) =>
    (await axiosInstance.post(R().channels.typing(channel_id), { thread_root_id: thread_root_id ?? null })).data;
/** Preview an open channel you have not joined: its events reach this tab (`connection_id` from the realtime stream). */
export const watchChannel = async ({ channel_id, connection_id, watching }: { channel_id: string; connection_id: string; watching: boolean }) =>
    (await axiosInstance.post(watching ? R().channels.watch(channel_id) : R().channels.unwatch(channel_id), { connection_id })).data;

/** 12 — "Remind me about this message" (notified at the time, shown on my calendar, synced to my connected calendar). */
export const remindMessage = async ({ id, ...body }: { id: string; preset?: "later_today" | "tomorrow" | "next_week"; remind_at?: string; note?: string }): Promise<{ id: string; remind_at: string }> =>
    (await axiosInstance.post(ApiRoutes.messaging.messages.reminders(id), body)).data;

// 12 §64 — tasks and tickets from a chat message.
export const draftMessageWorkItem = async ({ id, kind }: { id: string; kind: MessageWorkKind }): Promise<MessageWorkDraft> => (await axiosInstance.post(R().messages.work_items_draft(id), { kind })).data;
export const createMessageWorkItem = async ({ id, ...dto }: CreateMessageWorkItemDto & { id: string }): Promise<MessageWorkItem> => (await axiosInstance.post(R().messages.work_items(id), dto)).data;
export const getMessageWorkItems = async (id: string): Promise<{ data: MessageWorkItem[] }> => (await axiosInstance.get(R().messages.work_items(id))).data;
