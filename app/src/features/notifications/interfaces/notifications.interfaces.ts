import type { AvatarPerson } from "@/components/ui/member-avatar";
import type { PaginationMeta } from "@/components/ui/data-table";
import type { AccessChannel } from "@/interfaces/access-channel/access-channel.interface";

export interface Paginated<T> {
    data: T[];
    pagination: PaginationMeta & { has_next: boolean; has_prev: boolean };
}

export const NotificationStates = {
    UNREAD: "unread",
    ALL: "all",
    ACTION: "action",
    READ: "read",
    SNOOZED: "snoozed",
    ARCHIVED: "archived",
} as const;
export type NotificationState = (typeof NotificationStates)[keyof typeof NotificationStates];

export type NotificationCategory =
    | "GENERAL" | "MENTION" | "DIRECT_MESSAGE" | "REPLY" | "REACTION" | "ASSIGNMENT" | "APPROVAL" | "STATUS_CHANGE" | "REMINDER"
    | "DUE_DATE" | "INVITATION" | "SHARE" | "SLA" | "SECURITY" | "BILLING" | "ANNOUNCEMENT" | "SYSTEM";
export type NotificationPriority = "LOW" | "NORMAL" | "IMPORTANT" | "CRITICAL";
export type NotificationChannel = "IN_APP" | "EMAIL" | "SMS" | "PUSH" | "DESKTOP";
export type NotificationLevel = "ALL" | "IMPORTANT_ONLY" | "MENTIONS_AND_DIRECT" | "NONE";
export type DigestFrequency = "IMMEDIATE" | "HOURLY" | "DAILY" | "WEEKLY";
export type AnnouncementStatus = "DRAFT" | "SCHEDULED" | "LIVE" | "EXPIRED" | "WITHDRAWN";

export interface MemberUser {
    id: string;
    email: string;
    display_name: string | null;
    first_name: string | null;
    last_name: string | null;
    profile_photo_url: string | null;
}

export interface NotificationAction {
    key: string;
    label: string;
    style?: "primary" | "default" | "danger";
}

export interface NotificationItem {
    id: string;
    event_key: string;
    module: string;
    category: NotificationCategory;
    priority: NotificationPriority;
    title: string;
    body: string | null;
    action_url: string | null;
    entity_type: string | null;
    entity_id: string | null;
    entity_label: string | null;
    is_mandatory: boolean;
    requires_action: boolean;
    actions: NotificationAction[] | null;
    action_taken: string | null;
    action_taken_at: string | null;
    data: Record<string, unknown> | null;
    seen_at: string | null;
    read_at: string | null;
    archived_at: string | null;
    snoozed_until: string | null;
    created_at: string;
    last_event_at: string;
    actor: { id: string; user: MemberUser } | null;
    event_type: { id: string; key: string; name: string; description?: string | null } | null;
}

export interface NotificationCounts {
    unread: number;
    unseen: number;
    action: number;
}

export interface RecipientSettings {
    level: NotificationLevel;
    in_app_enabled: boolean;
    email_enabled: boolean;
    sms_enabled: boolean;
    push_enabled: boolean;
    sound_enabled: boolean;
    show_previews: boolean;
    dnd_enabled: boolean;
    dnd_start_time: string | null;
    dnd_end_time: string | null;
    dnd_weekdays: number[];
    dnd_until: string | null;
    timezone: string | null;
    dnd_allow_critical: boolean;
    digest_frequency: DigestFrequency;
    organization: { enabled_channels: NotificationChannel[]; sms_available: boolean };
    /** Where channels reach me: email, masked profile phone, active push browsers. */
    contact: { email: string | null; phone_masked: string | null; push_devices: number };
}
export type UpdateRecipientSettingsDto = Partial<Omit<RecipientSettings, "organization" | "contact">>;

/** 14 §5 — one of my push targets (tokens and subscription keys are never returned). */
export interface PushDevice {
    id: string;
    platform: "IOS" | "ANDROID" | "WEB" | "DESKTOP";
    provider: string;
    device_name: string | null;
    app_version: string | null;
    locale: string | null;
    last_seen_at: string | null;
    failure_count: number;
    disabled_at: string | null;
    created_at: string;
}
export interface PushConfig {
    public_key: string;
    organization_enabled: boolean;
}
export interface RegisterPushDeviceDto {
    platform: "WEB";
    subscription: PushSubscriptionJSON;
    device_name?: string | null;
    app_version?: string | null;
    locale?: string | null;
}
export interface PushTestResult {
    ok: boolean;
    removed?: boolean;
    error: string | null;
}

/** 14 §8 — my digest history. */
export interface MyDigest {
    id: string;
    frequency: DigestFrequency;
    channel: NotificationChannel;
    module: string | null;
    status: "OPEN" | "SCHEDULED" | "SENDING" | "SENT" | "EMPTY" | "FAILED";
    item_count: number;
    period_start: string;
    period_end: string;
    scheduled_for: string;
    sent_at: string | null;
    failure_reason: string | null;
}

export interface EventPreferenceRow {
    event_type: { id: string; key: string; name: string; description: string | null; module: string; category: NotificationCategory; priority: NotificationPriority };
    mandatory: boolean;
    channels: { channel: NotificationChannel; enabled: boolean; source: "own" | "organization" | "platform"; locked: boolean }[];
}

export interface ActivityItem {
    id: string;
    event_key: string;
    module: string;
    summary: string;
    entity_type: string | null;
    entity_id: string | null;
    entity_label: string | null;
    project_id: string | null;
    company_id: string | null;
    occurred_at: string;
    actor: { id: string; user: MemberUser } | null;
    /** Channel and credential behind the change ("via API", "via MCP (client)"). */
    channel: AccessChannel;
    mcp_client_name: string | null;
    mcp_tool_name: string | null;
    service_account: { id: string; name: string } | null;
    api_key: { id: string; name: string; key_prefix: string } | null;
    confirmed_by: { id: string; user: MemberUser } | null;
    /** Set when the caller may undo this row now (registered inverse, permission held, record unchanged since). */
    undo: { label: string } | null;
}

/** GET /activity/actors — members to filter the feed by. */
export interface ActivityActor {
    id: string;
    status: string;
    user: MemberUser;
}

export interface AnnouncementAudience {
    membership_ids?: string[];
    team_ids?: string[];
    branch_ids?: string[];
}

export interface AnnouncementAudienceOptions {
    members: { id: string; name: string; email: string; user: AvatarPerson }[];
    teams: { id: string; name: string; member_count: number }[];
    branches: { id: string; name: string }[];
}

export interface Announcement {
    id: string;
    title: string;
    body: string;
    severity: NotificationPriority;
    audience: AnnouncementAudience | null;
    requires_ack: boolean;
    status: AnnouncementStatus;
    publish_at: string | null;
    published_at: string | null;
    expires_at: string | null;
    withdrawn_at: string | null;
    created_at: string;
    created_by?: { id: string; user: MemberUser } | null;
    _count?: { acknowledgements: number };
    acknowledged_at?: string | null;
}

export interface AnnouncementDetail extends Announcement {
    audience_size: number;
    acknowledgements: { id: string; acknowledged_at: string; membership: { id: string; user: MemberUser } | null }[];
}

export interface AnnouncementDto {
    title: string;
    body: string;
    severity?: NotificationPriority;
    requires_ack?: boolean;
    audience?: AnnouncementAudience | null;
    publish_at?: string | null;
    expires_at?: string | null;
    /** Publish right after saving instead of keeping a draft. */
    publish_now?: boolean;
}
