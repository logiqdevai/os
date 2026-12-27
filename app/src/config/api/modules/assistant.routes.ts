/** In-app AI assistant API routes: api/src/modules/assistant. Permission platform.assistant.use, members only. */
export const AssistantApiRoutes = {
    status: "/assistant/status",
    conversations: "/assistant/conversations",
    conversation: (id: string) => `/assistant/conversations/${id}`,
    /** POST, text/event-stream. */
    messages: "/assistant/messages",
    /** POST, text/event-stream. */
    approvals: (id: string) => `/assistant/conversations/${id}/approvals`,
};
