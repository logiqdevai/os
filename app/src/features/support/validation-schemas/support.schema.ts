import { z } from "zod";

export const ticketFormSchema = z.object({
    subject: z.string().trim().min(1, "Enter a subject").max(300),
    description: z.string().trim().max(50000).optional(),
    type: z.enum(["QUESTION", "BUG", "FEATURE_REQUEST", "CHANGE_REQUEST", "BILLING", "ACCOUNT", "INCIDENT", "OTHER"]),
    priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]),
    category_id: z.string().optional(),
    inbox_id: z.string().optional(),
    assignee_membership_id: z.string().nullable().optional(),
    company_id: z.string().nullable().optional(),
    project_id: z.string().nullable().optional(),
    requester_email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]).optional(),
    requester_name: z.string().trim().max(200).optional(),
});
export type TicketFormValues = z.infer<typeof ticketFormSchema>;

export const articleFormSchema = z.object({
    title: z.string().trim().min(1, "Enter a title").max(200),
    summary: z.string().trim().max(500).optional(),
    body: z.string().max(200000),
    category_id: z.string().optional(),
    project_id: z.string().nullable(),
    visibility: z.enum(["PUBLIC", "CUSTOMERS", "INTERNAL"]),
    is_faq: z.boolean(),
    keywords: z.string().optional(),
    change_note: z.string().max(500).optional(),
});
export type ArticleFormValues = z.infer<typeof articleFormSchema>;

export const cannedFormSchema = z.object({
    name: z.string().trim().min(1, "Enter a name").max(120),
    shortcut: z.union([z.literal(""), z.string().regex(/^\/[a-z0-9-]{1,40}$/, "Like /refund (lowercase, digits, dashes)")]).optional(),
    category: z.string().trim().max(80).optional(),
    body: z.string().trim().min(1, "Write the reply").max(20000),
    scope: z.enum(["ORGANIZATION", "TEAM", "PERSONAL"]),
});
export type CannedFormValues = z.infer<typeof cannedFormSchema>;

const minutes = z.union([z.literal(""), z.coerce.number().int().min(1).max(525600)]).optional();
export const slaFormSchema = z.object({
    name: z.string().trim().min(1, "Enter a name").max(120),
    description: z.string().trim().max(2000).optional(),
    is_default: z.boolean(),
    use_business_hours: z.boolean(),
    at_risk_threshold_percent: z.coerce.number().min(1).max(100),
    targets: z.array(z.object({ priority: z.enum(["URGENT", "HIGH", "NORMAL", "LOW"]), first_response_minutes: minutes, next_response_minutes: minutes, resolution_minutes: minutes })),
});
export type SlaFormValues = z.input<typeof slaFormSchema>;

export const inboxFormSchema = z.object({
    name: z.string().trim().min(1, "Enter a name").max(120),
    description: z.string().trim().max(1000).optional(),
    routing_strategy: z.enum(["MANUAL", "ROUND_ROBIN", "LOAD_BALANCED", "SKILL_BASED"]),
    signature: z.string().max(20000).optional(),
    auto_reply_body: z.string().max(4000).optional(),
    project_id: z.string().nullable(),
});
export type InboxFormValues = z.infer<typeof inboxFormSchema>;

export const channelFormSchema = z
    .object({
        inbox_id: z.string().min(1, "Pick an inbox"),
        type: z.enum(["EMAIL", "LIVE_CHAT", "WIDGET", "PORTAL", "FORM", "API", "PHONE"]),
        name: z.string().trim().min(1, "Enter a name").max(120),
        email_address: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]).optional(),
        allowed_origins: z.string().optional(),
        form_id: z.string().optional(),
        phone_number: z.union([z.literal(""), z.string().trim().regex(/^\+?[0-9 ()./-]{3,40}$/, "Enter a phone number like +1 555 010 2000")]).optional(),
    })
    .refine((v) => v.type !== "EMAIL" || !!v.email_address, { path: ["email_address"], message: "An email channel needs an address" })
    .refine((v) => v.type !== "FORM" || !!v.form_id, { path: ["form_id"], message: "Pick the form customers fill in" });
export type ChannelFormValues = z.infer<typeof channelFormSchema>;

/** Website chat widget appearance (SupportChannel.config) and allowed sites. */
export const widgetAppearanceSchema = z.object({
    title: z.string().trim().max(80).optional(),
    welcome_message: z.string().trim().max(500).optional(),
    color: z.union([z.literal(""), z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #2563eb")]).optional(),
    position: z.enum(["right", "left"]),
    require_email: z.boolean(),
    allowed_origins: z.string().optional(),
});
export type WidgetAppearanceValues = z.infer<typeof widgetAppearanceSchema>;

export const incidentFormSchema = z.object({
    title: z.string().trim().min(1, "Enter a title").max(200),
    description: z.string().trim().max(10000).optional(),
    severity: z.enum(["MINOR", "MAJOR", "CRITICAL"]),
    affected_services: z.string().max(1000).optional(),
});
export type IncidentFormValues = z.infer<typeof incidentFormSchema>;

export const incidentUpdateFormSchema = z.object({
    status: z.enum(["INVESTIGATING", "IDENTIFIED", "MONITORING", "RESOLVED"]),
    body: z.string().trim().min(1, "Write the update").max(10000),
    customer_visible: z.boolean(),
});
export type IncidentUpdateFormValues = z.infer<typeof incidentUpdateFormSchema>;

/** AI auto-answer of a channel (PUT /support/channels/:id/ai-agent). Confidence is edited as a percentage. */
export const channelAiFormSchema = z.object({
    mode: z.enum(["OFF", "SUGGEST", "AUTO_REPLY"]),
    min_confidence_pct: z.number({ error: "Enter a percentage" }).int("Whole percent").min(50, "At least 50%").max(99, "At most 99%"),
    max_turns: z.number({ error: "Enter a number" }).int().min(1, "At least 1").max(10, "At most 10"),
    handover_phrases: z.string().max(1200).optional(),
});
export type ChannelAiFormValues = z.infer<typeof channelAiFormSchema>;

/** Tickets and tasks from incoming messages (PUT /support/channels/:id/work-detection). */
export const workDetectionFormSchema = z.object({
    mode: z.enum(["OFF", "SUGGEST", "AUTO"]),
    tickets: z.boolean(),
    tasks: z.boolean(),
    min_confidence_pct: z.number({ error: "Enter a percentage" }).int("Whole percent").min(50, "At least 50%").max(99, "At most 99%"),
    task_team_id: z.string().nullable(),
}).refine((v) => v.mode === "OFF" || v.tickets || v.tasks, { message: "Pick tickets, tasks or both", path: ["tasks"] });
export type WorkDetectionFormValues = z.infer<typeof workDetectionFormSchema>;

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM");
const officeDay = z.object({ open: z.boolean(), start: hhmm, end: hhmm }).refine((d) => !d.open || d.end > d.start, { message: "End after start", path: ["end"] });

/** Office hours of a widget channel (PUT /support/channels/:id/office-hours). */
export const officeHoursFormSchema = z.object({
    enabled: z.boolean(),
    use_organization_hours: z.boolean(),
    timezone: z.string().trim().max(64).optional(),
    offline_message: z.string().trim().max(500).optional(),
    days: z.object({ mon: officeDay, tue: officeDay, wed: officeDay, thu: officeDay, fri: officeDay, sat: officeDay, sun: officeDay }),
});
export type OfficeHoursFormValues = z.infer<typeof officeHoursFormSchema>;
