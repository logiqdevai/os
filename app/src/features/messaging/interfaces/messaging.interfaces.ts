import type { PaginationMeta } from "@/components/ui/data-table";
import type { WorkFields } from "@/features/support/interfaces/support.interfaces";

export const ChannelKinds = {
    PUBLIC: "PUBLIC",
    PRIVATE: "PRIVATE",
    DIRECT: "DIRECT",
    GROUP_DIRECT: "GROUP_DIRECT",
    PROJECT: "PROJECT",
    CUSTOMER: "CUSTOMER",
    ANNOUNCEMENT: "ANNOUNCEMENT",
    RECORD: "RECORD",
} as const;
export type ChannelKind = (typeof ChannelKinds)[keyof typeof ChannelKinds];

export const CreatableChannelKinds = { PUBLIC: "PUBLIC", PRIVATE: "PRIVATE" } as const;
export type CreatableChannelKind = (typeof CreatableChannelKinds)[keyof typeof CreatableChannelKinds];

export const ChannelMemberRoles = { OWNER: "OWNER", ADMIN: "ADMIN", MEMBER: "MEMBER", GUEST: "GUEST", EXTERNAL: "EXTERNAL", READ_ONLY: "READ_ONLY" } as const;
export type ChannelMemberRole = (typeof ChannelMemberRoles)[keyof typeof ChannelMemberRoles];

export const PresenceStates = { ACTIVE: "ACTIVE", AWAY: "AWAY", DO_NOT_DISTURB: "DO_NOT_DISTURB", OFFLINE: "OFFLINE" } as const;
export type PresenceState = (typeof PresenceStates)[keyof typeof PresenceStates];

export interface Participant {
    membership_id: string | null;
    name: string;
    profile_photo_url: string | null;
    job_title?: string | null;
}

export interface ChannelSummary {
    id: string;
    kind: ChannelKind;
    status: "ACTIVE" | "ARCHIVED" | "DELETED";
    slug: string | null;
    name: string | null;
    display_name: string | null;
    description: string | null;
    topic: string | null;
    purpose: string | null;
    posting_policy: string;
    external_access_enabled: boolean;
    is_confidential: boolean;
    member_count: number;
    message_count: number;
    last_message_at: string | null;
    archived_at: string | null;
    created_at: string;
    /** 12 §56 — the whole conversation is end-to-end encrypted. */
    is_encrypted: boolean;
    /** 12 §56 — newest conversation key epoch (0 = never encrypted anything). */
    current_key_epoch: number;
}

/** Sidebar row (GET /messaging/channels). */
export interface MyChannel extends ChannelSummary {
    label: string;
    participants: Participant[];
    my_role: ChannelMemberRole;
    is_favorite: boolean;
    muted_until: string | null;
    unread_count: number;
    mention_count: number;
    last_read_message_id: string | null;
}

export interface BrowseChannel extends ChannelSummary {
    is_member: boolean;
}

export interface ChannelSources {
    teams: { id: string; name: string; member_ids: string[] }[];
    projects: { id: string; name: string; code: string | null; member_ids: string[] }[];
}

export interface ChannelDetail extends ChannelSummary {
    label: string;
    /** Team / project this channel is for (null when not linked, or the project is outside your access). */
    team: { id: string; name: string } | null;
    project: { id: string; name: string; code: string | null } | null;
    participants: Participant[];
    pin_count: number;
    is_member: boolean;
    my_role: ChannelMemberRole | null;
    is_favorite: boolean;
    muted_until: string | null;
    unread_count: number;
    mention_count: number;
    last_read_message_id: string | null;
    can_manage: boolean;
    can_post: boolean;
}

export interface ChannelMemberRow {
    id: string;
    role: ChannelMemberRole;
    membership_id: string | null;
    external_user_id: string | null;
    external: boolean;
    external_label: string | null;
    name: string;
    email: string | null;
    profile_photo_url: string | null;
    job_title: string | null;
    joined_at: string;
}

export interface ReactionGroup {
    emoji: string;
    count: number;
    membership_ids: string[];
}

export interface MessageAttachment {
    id: string;
    document_id: string;
    kind: string;
    file_name: string;
    mime_type: string | null;
    size_bytes: number | null;
    /** 12 §56 — stored encrypted; real name / type / key are in the message ciphertext. */
    is_encrypted?: boolean;
}

/** A file shared in a channel (GET /messaging/channels/:id/files — the channel Files tab). */
export interface ChannelFile extends MessageAttachment {
    message_id: string;
    parent_message_id: string | null;
    created_at: string;
    author: { membership_id: string; name: string } | null;
}

/** 12 §24 — a business record shared in a message. Only the reference: readers load it with their own permissions. */
/** 12 §24 — records that can be shared into a message as cards (matches the API's SHAREABLE_RECORD_TYPE_VALUES). */
export const SHAREABLE_RECORD_TYPES = ["PROJECT", "TASK", "CRM_COMPANY", "CRM_CONTACT", "CRM_DEAL", "TICKET", "INVOICE", "PROPOSAL", "CONTRACT", "WIKI_PAGE", "WIKI_CHECKLIST", "CUSTOM_FORM", "WIKI_POLL"] as const;
export type ShareableRecordType = (typeof SHAREABLE_RECORD_TYPES)[number];
export interface RecordShare {
    entity_type: ShareableRecordType;
    entity_id: string;
}

/** File uploaded for a message (POST /messaging/channels/:id/attachments), posted with the message. */
export interface UploadedAttachment {
    document_id: string;
    file_name: string;
    mime_type: string | null;
    size_bytes: number;
    kind: string;
}

/** 12 §22 — a file of a message replaced on edit (an edited snippet) by a new upload to the same channel. */
export interface ReplaceAttachment {
    attachment_id: string;
    document_id: string;
    file_name: string;
    mime_type?: string;
    size_bytes?: number;
}

export interface Message {
    id: string;
    channel_id: string;
    kind: "USER" | "SYSTEM" | "INTEGRATION" | "VOICE";
    visibility: "INTERNAL" | "EXTERNAL";
    status: string;
    body: string;
    body_plain: string | null;
    parent_message_id: string | null;
    reply_count: number;
    last_reply_at: string | null;
    is_edited: boolean;
    edited_at: string | null;
    deleted_at: string | null;
    pinned_at: string | null;
    system_event: string | null;
    /** INTEGRATION messages: the bot / source shown instead of an author. */
    integration_source?: string | null;
    client_message_id: string | null;
    /** 12 §56 — end-to-end encrypted: `body` is empty; the browser decrypts `encrypted`. */
    is_encrypted?: boolean;
    encrypted?: EncryptedContent | null;
    /** 12 §11 — scheduled (status SCHEDULED / FAILED, only I see it), self-destruct and forwarding. */
    scheduled_for?: string | null;
    sent_at?: string | null;
    failure_reason?: string | null;
    expires_at?: string | null;
    expire_after_seconds?: number | null;
    /** Deleted because its self-destruct time came. */
    expired?: boolean;
    forwarded_from_message_id?: string | null;
    forwarded?: { author_name: string; author_membership_id: string | null; channel_label: string | null; sent_at: string } | null;
    created_at: string;
    author: { membership_id: string | null; user_id: string; name: string; profile_photo_url: string | null; job_title: string | null; external: boolean } | null;
    reactions: ReactionGroup[];
    attachments: MessageAttachment[];
    /** 12 §24 — shared Docs pages, checklists and forms (in encrypted messages: inside the ciphertext, so empty here). */
    record_shares: RecordShare[];
    mentioned_membership_ids: string[];
    mentions_channel: boolean;
    is_saved?: boolean;
    /** Client-only: optimistic send state. */
    pending?: "sending" | "failed";
    /** Client-only: the plain content of an encrypted message this browser is sending (shown and re-sent on Retry). */
    local_plain?: { body: string; attachments: UploadedAttachment[]; records?: RecordShare[] };
    /** Client-only: the encrypted files of a message this browser is sending (keys for Retry). */
    encrypted_files?: import("@/lib/e2ee/crypto").EncryptedFileRef[];
}

/** 12 §56 — encrypted content as the API returns and accepts it. */
export interface EncryptedContent {
    ciphertext: string;
    iv: string;
    epoch: number;
    algorithm: string;
    sender_key_id: string;
}

export interface MessageWithChannel extends Message {
    channel: { id: string; name: string | null; kind: ChannelKind; slug: string | null };
}

/** 12 §30 — what a found message must have. */
export type MessageSearchHas = "link" | "file" | "reaction" | "pin" | "record";

/** 12 §30 — GET /messaging/search parameters (lists are sent comma-separated). */
export interface MessageSearchParams {
    q?: string;
    channel_ids?: string[];
    from?: string[];
    mentions?: string[];
    conversation_type?: "channels" | "dms";
    has?: MessageSearchHas[];
    threads_only?: boolean;
    saved?: boolean;
    /** ISO 8601, inclusive. */
    after?: string;
    /** ISO 8601, exclusive. */
    before?: string;
    sort?: "newest" | "oldest";
    page?: number;
    limit?: number;
}

export interface MessageSearchResult extends Paginated<MessageWithChannel> {
    /** Words and phrases to highlight in the results. */
    terms: string[];
}

export interface MessagePage {
    data: Message[];
    has_more: boolean;
}

export interface ThreadResponse {
    root: Message;
    replies: Message[];
    following: boolean;
}

export interface ThreadInboxItem {
    root: MessageWithChannel;
    last_replies: Message[];
    unread: boolean;
}

export interface MentionItem {
    id: string;
    read_at: string | null;
    created_at: string;
    message: MessageWithChannel;
}

export interface SavedItem {
    id: string;
    note: string | null;
    saved_at: string;
    message: MessageWithChannel;
}

export interface Presence {
    membership_id: string;
    state: PresenceState;
    status_text: string | null;
    status_emoji: string | null;
    last_seen_at: string | null;
}

export interface DirectoryMember {
    membership_id: string;
    user_id: string;
    name: string;
    email: string;
    job_title: string | null;
    profile_photo_url: string | null;
    is_me: boolean;
    presence: Presence;
}

export interface Draft {
    id: string;
    channel_id: string;
    thread_root_message_id: string | null;
    body: string;
    /** 12 §56 — draft of an encrypted message. */
    encrypted: { ciphertext: string; iv: string; epoch: number } | null;
    updated_at: string;
}

export interface Paginated<T> {
    data: T[];
    pagination: PaginationMeta & { has_next: boolean; has_prev: boolean };
}

export interface CreateChannelDto {
    name: string;
    kind?: CreatableChannelKind;
    description?: string;
    topic?: string;
    purpose?: string;
    team_id?: string;
    project_id?: string;
    membership_ids?: string[];
    /** 12 §56 — private channels only. */
    encrypted?: boolean;
}
export type UpdateChannelDto = Partial<Pick<CreateChannelDto, "name" | "description" | "topic" | "purpose">>;

export interface PostMessageDto {
    body: string;
    parent_message_id?: string;
    client_message_id?: string;
    attachments?: UploadedAttachment[];
    /** 12 §24 — shared records (plain messages only; encrypted ones carry them inside the ciphertext). */
    record_shares?: RecordShare[];
    /** 12 §56 — encrypted message (body ""): content, and who it mentions (the server cannot read the text). */
    encrypted?: EncryptedContent;
    mentioned_membership_ids?: string[];
    mentions_channel?: boolean;
    /** 12 §11 — send later; self-destruct after a time once sent, or at a time. */
    scheduled_for?: string;
    expire_after_seconds?: number;
    expires_at?: string;
}

export interface ForwardMessageDto {
    channel_ids: string[];
    comment?: string;
}

// ------------------------------------------------------------------------------------------------
// 12 §56 End-to-end encryption
// ------------------------------------------------------------------------------------------------

export type EncryptableKind = "PRIVATE" | "PROJECT" | "DIRECT" | "GROUP_DIRECT";
export interface Sealed {
    iv: string;
    ciphertext: string;
}

/** GET /messaging/encryption/keys/me */
export interface MyEncryptionKeys {
    policy: { enabled: boolean; allowed_kinds: EncryptableKind[] };
    can_use: boolean;
    key: {
        id: string;
        public_agreement_key: string;
        public_signing_key: string;
        fingerprint: string;
        encrypted_private_keys: Sealed;
        master_key_by_passphrase: Sealed;
        passphrase_kdf: { algorithm: "PBKDF2-SHA256"; iterations: number; salt: string };
        master_key_by_recovery: Sealed;
        recovery_kdf: { algorithm: "HKDF-SHA256"; salt: string };
        created_at: string;
    } | null;
    last_revoked: { revoked_at: string | null; revoke_reason: string | null } | null;
}

export interface PublicKey {
    id: string;
    user_id: string;
    public_agreement_key: string;
    public_signing_key: string;
    fingerprint: string;
    status: "ACTIVE" | "REVOKED";
}

/** 12 §56 — my "compared safety codes" mark for a person, signed by my key (checked in the browser). */
export interface KeyVerification {
    subject_user_id: string;
    subject_key_id: string;
    fingerprint: string;
    verifier_key_id: string;
    signature: string;
    created_at: string;
    updated_at: string;
}

export interface KeyEnvelope {
    epoch: number;
    recipient_key_id: string;
    wrapped_key: string;
    ephemeral_public_key: string;
    wrapped_by_key_id: string;
    wrapped_by_user_id: string;
    wrapper_signing_key: string;
    signature: string;
}

export interface EnvelopeOut {
    recipient_key_id: string;
    wrapped_key: string;
    ephemeral_public_key: string;
    signature: string;
}

/** GET /messaging/channels/:id/encryption */
export interface ChannelEncryptionState {
    channel_id: string;
    kind: ChannelKind;
    is_encrypted: boolean;
    current_key_epoch: number;
    share_history_with_new_members: boolean;
    available: boolean;
    can_use: boolean;
    has_external_members: boolean;
    rotation_required: boolean;
    members: {
        user_id: string;
        membership_id: string | null;
        name: string;
        external: boolean;
        key: { key_id: string; fingerprint: string; public_agreement_key: string; public_signing_key: string } | null;
        has_current_key: boolean;
    }[];
    my_envelopes: KeyEnvelope[];
    pending: { recipient_key_id: string; recipient_user_id: string; public_agreement_key: string; epochs: number[] }[];
}

export interface TypingEvent {
    channel_id: string;
    thread_root_id: string | null;
    membership_id: string;
    name: string;
}

// ------------------------------------------------------------------------------------------------
// 12 §64 — tasks and tickets from a chat message
// ------------------------------------------------------------------------------------------------

export type MessageWorkKind = "TICKET" | "TASK";
export type MessageWorkPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";

/** POST /messaging/messages/:id/work-items/draft */
export interface MessageWorkDraft {
    kind: MessageWorkKind;
    message_id: string;
    channel_id: string;
    title: string;
    description: string;
    priority: MessageWorkPriority;
    ticket_type: string;
    project: { id: string; name: string; code: string | null } | null;
    team: { id: string; name: string; task_key: string | null } | null;
    ai: { available: true; model: string } | { available: false; reason: string; message: string };
}

/** `task` (fields of POST /tasks) or `ticket` (fields of POST /support/tickets), whichever `kind` names. */
export interface CreateMessageWorkItemDto extends WorkFields {
    kind: MessageWorkKind;
}

export interface MessageWorkItem {
    kind: MessageWorkKind;
    id: string;
    reference: string;
    title: string;
}
