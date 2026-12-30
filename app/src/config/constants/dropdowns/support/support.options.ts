import type { DropdownOption } from "@/lib/dropdown-option-label.utils";
import type { BadgeVariant } from "@/components/ui/badge";
import type {
    CallDirection,
    AiSuggestionStatus,
    CannedScope,
    IncidentSeverity,
    IncidentStatus,
    IncidentUpdateStatus,
    ConversationStatus,
    KnowledgeArticleStatus,
    KnowledgeVisibility,
    RoutingStrategy,
    SlaMetric,
    SupportChannelType,
    TicketPriority,
    TicketSource,
    TicketStatusCategory,
    TicketType,
} from "@/features/support/interfaces/support.interfaces";

/** Canonical labels for 13 Support enums. Filters spread the form lists. */
export const TicketPriorityFormOptions: DropdownOption<TicketPriority>[] = [
    { id: "URGENT", label: "Urgent" },
    { id: "HIGH", label: "High" },
    { id: "NORMAL", label: "Normal" },
    { id: "LOW", label: "Low" },
];
export const TicketPriorityFilterOptions: DropdownOption<TicketPriority | "all">[] = [{ id: "all", label: "Any priority" }, ...TicketPriorityFormOptions];

export const TicketTypeFormOptions: DropdownOption<TicketType>[] = [
    { id: "QUESTION", label: "Question" },
    { id: "BUG", label: "Bug" },
    { id: "FEATURE_REQUEST", label: "Feature request" },
    { id: "CHANGE_REQUEST", label: "Change request" },
    { id: "BILLING", label: "Billing" },
    { id: "ACCOUNT", label: "Account" },
    { id: "INCIDENT", label: "Incident" },
    { id: "OTHER", label: "Other" },
];
export const TicketTypeFilterOptions: DropdownOption<TicketType | "all">[] = [{ id: "all", label: "Any type" }, ...TicketTypeFormOptions];

export const TicketSourceOptions: DropdownOption<TicketSource>[] = [
    { id: "CONVERSATION", label: "Conversation" },
    { id: "EMAIL", label: "Email" },
    { id: "LIVE_CHAT", label: "Live chat" },
    { id: "WIDGET", label: "Widget" },
    { id: "PORTAL", label: "Client portal" },
    { id: "FORM", label: "Form" },
    { id: "AI_AGENT", label: "AI agent" },
    { id: "MANUAL", label: "Manual" },
    { id: "API", label: "API" },
    { id: "CHANNEL_MESSAGE", label: "Message" },
];
export const TicketSourceFilterOptions: DropdownOption<TicketSource | "all">[] = [{ id: "all", label: "Any source" }, ...TicketSourceOptions];

export const TicketStatusCategoryOptions: DropdownOption<TicketStatusCategory>[] = [
    { id: "NEW", label: "New" },
    { id: "OPEN", label: "Open" },
    { id: "PENDING_CUSTOMER", label: "Waiting on customer" },
    { id: "ON_HOLD", label: "On hold" },
    { id: "RESOLVED", label: "Resolved" },
    { id: "CLOSED", label: "Closed" },
];

export const TicketStateFilterOptions: DropdownOption<"open" | "closed" | "everything">[] = [
    { id: "open", label: "Open" },
    { id: "closed", label: "Resolved & closed" },
    { id: "everything", label: "All tickets" },
];

/** Archived toggle on support lists (`archived` query param; "all" = not filtered = active rows only). */
export const SupportArchivedFilterOptions: DropdownOption<"all" | "true">[] = [
    { id: "all", label: "Active" },
    { id: "true", label: "Archived" },
];

export const TicketSlaFilterOptions: DropdownOption<"breached" | "at_risk" | "ok" | "all">[] = [
    { id: "all", label: "Any SLA" },
    { id: "breached", label: "Breached" },
    { id: "at_risk", label: "At risk" },
    { id: "ok", label: "On track" },
];

export const TicketAssigneeFilterOptions: DropdownOption<"me" | "unassigned" | "all">[] = [
    { id: "all", label: "Anyone" },
    { id: "me", label: "Assigned to me" },
    { id: "unassigned", label: "Unassigned" },
];

export const ConversationStatusOptions: DropdownOption<ConversationStatus>[] = [
    { id: "OPEN", label: "Open" },
    { id: "PENDING", label: "Pending" },
    { id: "SNOOZED", label: "Snoozed" },
    { id: "RESOLVED", label: "Resolved" },
];

/** Inbox status tabs (value is the `status` query, comma-separated). */
export const ConversationStatusFilterOptions: DropdownOption<string>[] = [
    { id: "OPEN,PENDING", label: "Open" },
    { id: "SNOOZED", label: "Snoozed" },
    { id: "RESOLVED", label: "Resolved" },
    { id: "all", label: "All" },
];

export const ConversationViewOptions: DropdownOption<"all" | "mine" | "unassigned" | "mentions">[] = [
    { id: "mine", label: "Assigned to me" },
    { id: "unassigned", label: "Unassigned" },
    { id: "mentions", label: "Mentions" },
    { id: "all", label: "All conversations" },
];

export const SupportChannelTypeOptions: DropdownOption<SupportChannelType>[] = [
    { id: "EMAIL", label: "Email" },
    { id: "LIVE_CHAT", label: "Live chat" },
    { id: "WIDGET", label: "Website widget" },
    { id: "PORTAL", label: "Client portal" },
    { id: "FORM", label: "Request form" },
    { id: "API", label: "API" },
    { id: "PHONE", label: "Phone" },
];
export const SupportChannelTypeFilterOptions: DropdownOption<SupportChannelType | "all">[] = [{ id: "all", label: "Any channel" }, ...SupportChannelTypeOptions];

export const SupportChannelTypeDescriptionOptions: Record<SupportChannelType, string> = {
    EMAIL: "Forward a support address; each email becomes a conversation.",
    LIVE_CHAT: "Real-time chat on your website.",
    WIDGET: "Embedded help and contact widget for websites and apps.",
    PORTAL: "Requests and messages from signed-in clients in the portal.",
    FORM: "A Docs form customers fill in; each response opens a conversation you answer by email.",
    API: "Your own systems open conversations through the API with this channel's id.",
    PHONE: "Log the calls your team takes or makes, so they sit with the customer's other conversations.",
};

export const RoutingStrategyOptions: DropdownOption<RoutingStrategy>[] = [
    { id: "MANUAL", label: "Manual" },
    { id: "ROUND_ROBIN", label: "Round robin" },
    { id: "LOAD_BALANCED", label: "Load balanced" },
    { id: "SKILL_BASED", label: "Skill based" },
];

export const SlaMetricOptions: DropdownOption<SlaMetric>[] = [
    { id: "FIRST_RESPONSE", label: "First response" },
    { id: "NEXT_RESPONSE", label: "Next response" },
    { id: "RESOLUTION", label: "Resolution" },
];

export const KnowledgeStatusOptions: DropdownOption<KnowledgeArticleStatus>[] = [
    { id: "DRAFT", label: "Draft" },
    { id: "IN_REVIEW", label: "In review" },
    { id: "PUBLISHED", label: "Published" },
    { id: "ARCHIVED", label: "Archived" },
];
export const KnowledgeStatusFilterOptions: DropdownOption<KnowledgeArticleStatus | "all">[] = [{ id: "all", label: "Any status" }, ...KnowledgeStatusOptions.filter((o) => o.id !== "ARCHIVED")];

export const KnowledgeVisibilityOptions: DropdownOption<KnowledgeVisibility>[] = [
    { id: "PUBLIC", label: "Public help center" },
    { id: "CUSTOMERS", label: "Clients only (portal)" },
    { id: "INTERNAL", label: "Internal (agents)" },
];
export const KnowledgeVisibilityFilterOptions: DropdownOption<KnowledgeVisibility | "all">[] = [{ id: "all", label: "Any visibility" }, ...KnowledgeVisibilityOptions];

export const CannedScopeOptions: DropdownOption<CannedScope>[] = [
    { id: "ORGANIZATION", label: "Everyone" },
    { id: "TEAM", label: "Team" },
    { id: "PERSONAL", label: "Only me" },
];
export const CannedScopeFilterOptions: DropdownOption<CannedScope | "all">[] = [{ id: "all", label: "All scopes" }, ...CannedScopeOptions];

export const SnoozeOptions: DropdownOption<string>[] = [
    { id: "1h", label: "1 hour" },
    { id: "4h", label: "4 hours" },
    { id: "tomorrow", label: "Tomorrow 9:00" },
    { id: "next_week", label: "Next Monday 9:00" },
];

export const AnalyticsRangeOptions: DropdownOption<string>[] = [
    { id: "7", label: "Last 7 days" },
    { id: "30", label: "Last 30 days" },
    { id: "90", label: "Last 90 days" },
];

/** Badge tones (visual only). */
export const PriorityTone: Record<TicketPriority, BadgeVariant> = { URGENT: "danger", HIGH: "warning", NORMAL: "info", LOW: "neutral" };
export const StatusCategoryTone: Record<TicketStatusCategory, BadgeVariant> = { NEW: "info", OPEN: "info", PENDING_CUSTOMER: "warning", ON_HOLD: "neutral", RESOLVED: "success", CLOSED: "neutral" };
export const ConversationStatusTone: Record<ConversationStatus, BadgeVariant> = { OPEN: "info", PENDING: "warning", SNOOZED: "violet", RESOLVED: "success" };
export const KnowledgeStatusTone: Record<KnowledgeArticleStatus, BadgeVariant> = { DRAFT: "neutral", IN_REVIEW: "warning", PUBLISHED: "success", ARCHIVED: "warning" };

export const WidgetPositionOptions: DropdownOption<"right" | "left">[] = [
    { id: "right", label: "Bottom right" },
    { id: "left", label: "Bottom left" },
];

export const IncidentStatusOptions: DropdownOption<IncidentStatus>[] = [
    { id: "DETECTED", label: "Detected" },
    { id: "CONFIRMED", label: "Confirmed" },
    { id: "RESOLVED", label: "Resolved" },
    { id: "DISMISSED", label: "Dismissed" },
];
export const IncidentStatusFilterOptions: DropdownOption<IncidentStatus | "all">[] = [{ id: "all", label: "Any status" }, ...IncidentStatusOptions];
export const IncidentStatusTone: Record<IncidentStatus, BadgeVariant> = { DETECTED: "warning", CONFIRMED: "danger", RESOLVED: "success", DISMISSED: "neutral" };

export const IncidentSeverityOptions: DropdownOption<IncidentSeverity>[] = [
    { id: "MINOR", label: "Minor" },
    { id: "MAJOR", label: "Major" },
    { id: "CRITICAL", label: "Critical" },
];
export const IncidentSeverityFilterOptions: DropdownOption<IncidentSeverity | "all">[] = [{ id: "all", label: "Any severity" }, ...IncidentSeverityOptions];
export const IncidentSeverityTone: Record<IncidentSeverity, BadgeVariant> = { MINOR: "info", MAJOR: "warning", CRITICAL: "danger" };

export const IncidentUpdateStatusOptions: DropdownOption<IncidentUpdateStatus>[] = [
    { id: "INVESTIGATING", label: "Investigating" },
    { id: "IDENTIFIED", label: "Identified" },
    { id: "MONITORING", label: "Monitoring" },
    { id: "RESOLVED", label: "Resolved" },
];

export const AiSuggestionStatusFilterOptions: DropdownOption<AiSuggestionStatus>[] = [
    { id: "PENDING", label: "Waiting for review" },
    { id: "ACCEPTED", label: "Accepted" },
    { id: "REJECTED", label: "Rejected" },
    { id: "AUTO_APPLIED", label: "Applied automatically" },
    { id: "EXPIRED", label: "Expired" },
];
export const AiSuggestionKindOptions: DropdownOption<string>[] = [
    { id: "REPLY", label: "Reply draft" },
    { id: "REWRITE", label: "Rewrite" },
    { id: "SUMMARY", label: "Summary" },
    { id: "TRANSLATION", label: "Translation" },
    { id: "CLASSIFICATION", label: "Classification" },
    { id: "PRIORITY", label: "Priority" },
    { id: "ASSIGNMENT", label: "Assignment" },
    { id: "ARTICLE_RECOMMENDATION", label: "Article recommendation" },
    { id: "FOLLOW_UP_QUESTION", label: "Follow-up question" },
    { id: "TROUBLESHOOTING", label: "Troubleshooting steps" },
    { id: "ACTION_ITEMS", label: "Action items" },
    { id: "DUPLICATE_TICKET", label: "Duplicate ticket" },
    { id: "TASK_CREATION", label: "Task proposal" },
    { id: "TICKET_CREATION", label: "Ticket proposal" },
    { id: "KNOWLEDGE_GAP", label: "Knowledge gap" },
    { id: "ARTICLE_DRAFT", label: "Article draft" },
    { id: "INCIDENT_GROUPING", label: "Incident grouping" },
    { id: "FEEDBACK_EXTRACTION", label: "Feedback" },
];
export const AiSuggestionKindFilterOptions: DropdownOption<string>[] = [{ id: "all", label: "Any kind" }, ...AiSuggestionKindOptions];

/** 13 §3 — AI auto-answer mode per channel. */
export const ChannelAiModeOptions: DropdownOption<"OFF" | "SUGGEST" | "AUTO_REPLY">[] = [
    { id: "OFF", label: "Off" },
    { id: "SUGGEST", label: "Suggest only (an agent reviews)" },
    { id: "AUTO_REPLY", label: "Auto-reply when confident" },
];

export const ChannelAiModeBadge: Record<"OFF" | "SUGGEST" | "AUTO_REPLY", { label: string; variant: BadgeVariant }> = {
    OFF: { label: "AI off", variant: "neutral" },
    SUGGEST: { label: "AI suggests", variant: "info" },
    AUTO_REPLY: { label: "AI auto-replies", variant: "violet" },
};

export const WorkDetectionModeOptions: DropdownOption<"OFF" | "SUGGEST" | "AUTO">[] = [
    { id: "OFF", label: "Off (manual button only)" },
    { id: "SUGGEST", label: "AI proposes, a person accepts" },
    { id: "AUTO", label: "AI creates them automatically" },
];

export const WorkDetectionModeBadge: Record<"OFF" | "SUGGEST" | "AUTO", { label: string; variant: BadgeVariant }> = {
    OFF: { label: "Tickets & tasks: manual", variant: "neutral" },
    SUGGEST: { label: "AI proposes tickets & tasks", variant: "info" },
    AUTO: { label: "AI creates tickets & tasks", variant: "violet" },
};

export const WorkKindOptions: DropdownOption<"TICKET" | "TASK">[] = [
    { id: "TICKET", label: "Tickets" },
    { id: "TASK", label: "Tasks" },
];

/** Weekday rows of the office-hours editor (keys match the API). */
export const WeekdayOptions: DropdownOption<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun">[] = [
    { id: "mon", label: "Monday" },
    { id: "tue", label: "Tuesday" },
    { id: "wed", label: "Wednesday" },
    { id: "thu", label: "Thursday" },
    { id: "fri", label: "Friday" },
    { id: "sat", label: "Saturday" },
    { id: "sun", label: "Sunday" },
];

/** 13 §3 — why the AI assistant stopped answering (SupportAiSession.status). */
export const AiSessionStatusOptions: DropdownOption<"ACTIVE" | "RESOLVED_BY_AI" | "HANDED_OVER" | "ABANDONED" | "FAILED">[] = [
    { id: "ACTIVE", label: "AI answering" },
    { id: "RESOLVED_BY_AI", label: "Resolved by AI" },
    { id: "HANDED_OVER", label: "Handed over" },
    { id: "ABANDONED", label: "Abandoned" },
    { id: "FAILED", label: "AI did not answer" },
];

/** Direction of a logged phone call (SupportMessage.call_direction). */
export const CallDirectionOptions: DropdownOption<CallDirection>[] = [
    { id: "INBOUND", label: "Incoming — the customer called" },
    { id: "OUTBOUND", label: "Outgoing — we called them" },
];

/** "4 min" / "45 s" for a logged call. */
export function formatCallDuration(seconds: number | null | undefined) {
    if (seconds === null || seconds === undefined) return null;
    if (seconds < 60) return `${seconds} s`;
    const m = Math.round(seconds / 60);
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim();
}
