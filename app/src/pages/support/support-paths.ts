/** Frontend paths of the Support app (13). */
export const SUPPORT_PATHS = {
    inbox: "/support",
    conversation: (id: string) => `/support/c/${id}`,
    tickets: "/support/tickets",
    newTicket: "/support/tickets/new",
    ticket: (reference: string) => `/support/tickets/${reference}`,
    knowledge: "/support/knowledge",
    newArticle: "/support/knowledge/new",
    article: (id: string) => `/support/knowledge/${id}`,
    sla: "/support/sla",
    macros: "/support/macros",
    channels: "/support/channels",
    channel: (id: string) => `/support/channels/${id}`,
    analytics: "/support/analytics",
    settings: "/support/settings",
    incidents: "/support/incidents",
    incident: (id: string) => `/support/incidents/${id}`,
    automation: "/support/automation",
    aiQueue: "/support/ai-review",
} as const;

/** Page of a ticket or task created from a support message (tickets by reference, tasks by identifier). */
export const workItemPath = (item: { kind: "TICKET" | "TASK"; reference: string }) => (item.kind === "TICKET" ? SUPPORT_PATHS.ticket(item.reference) : `/tasks/${item.reference}`);
