/** Frontend paths of the Messages app (module 12). */
export const MessagesRoutes = {
    root: "/messages",
    channel: (id: string) => `/messages/c/${id}`,
    thread: (channelId: string, rootId: string) => `/messages/c/${channelId}?thread=${rootId}`,
    /** 12 §30 — open a conversation (or a thread) scrolled to one message. */
    message: (channelId: string, messageId: string, threadRootId?: string | null) =>
        threadRootId ? `/messages/c/${channelId}?thread=${threadRootId}&message=${messageId}` : `/messages/c/${channelId}?message=${messageId}`,
    threads: "/messages/threads",
    mentions: "/messages/mentions",
    saved: "/messages/saved",
    search: "/messages/search",
    browse: "/messages/channels",
    create: "/messages/channels/new",
    calls: "/messages/calls",
    /** 12 §11 — my scheduled messages. */
    scheduled: "/messages/scheduled",
    /** 12 §56 — my end-to-end encryption keys on this device. */
    encryption: "/messages/encryption",
    admin: "/messages/admin",
    adminModeration: "/messages/admin/moderation",
    adminGuests: "/messages/admin/guests",
    adminRetention: "/messages/admin/retention",
    adminSettings: "/messages/admin/settings",
    adminIntegrations: "/messages/admin/integrations",
    adminEncryption: "/messages/admin/encryption",
} as const;
