import { z } from 'zod';
import { BusinessHours, isWithinBusinessHours, nextBusinessOpening, parseBusinessHours } from '../sla/business-hours.utils';

/**
 * Typed parts of SupportChannel.config (13 §3, §5). The column is free-form JSON for widget appearance; two keys are
 * owned by dedicated endpoints and validated here:
 * - `ai`            — AI auto-answer per channel (PUT /support/channels/:id/ai-agent, support.ai.configure)
 * - `office_hours`  — live-chat office hours (PUT /support/channels/:id/office-hours, support.inboxes.manage)
 * - `page_rules`    — where a widget shows (PUT /support/channels/:id/page-rules, support.inboxes.manage)
 * - `work_detection` — AI spots incoming messages that should become a ticket or task (PUT /support/channels/:id/work-detection, support.ai.configure)
 * - `inbound_secret` / `identity_secret` — encrypted email webhook and widget identity secrets (never returned)
 * SupportChannel.ai_agent_enabled mirrors `ai.mode !== 'OFF'` so queries can filter on it.
 */

export const CHANNEL_AI_MODES = ['OFF', 'SUGGEST', 'AUTO_REPLY'] as const;
export type ChannelAiMode = (typeof CHANNEL_AI_MODES)[number];

export const ChannelAiConfigSchema = z.object({
    /** OFF · SUGGEST (draft for an agent to review) · AUTO_REPLY (answer the customer when grounded and confident). */
    mode: z.enum(CHANNEL_AI_MODES).default('OFF').describe('`OFF`: no AI answers. `SUGGEST`: the AI drafts a reply for an agent to review. `AUTO_REPLY`: the AI answers the customer when grounded and confident enough. Default: `OFF`.'),
    /** Minimum model confidence (0.5–0.99) for an automatic reply; below it the draft goes to an agent. */
    min_confidence: z.number().min(0.5).max(0.99).default(0.75).describe('Minimum confidence (0.5 to 0.99) for an automatic reply; below it the draft goes to an agent. Default: 0.75.'),
    /** Hand over to a human after this many AI answers in one session. */
    max_turns: z.number().int().min(1).max(10).default(3).describe('Number of AI answers in one session (1 to 10) before the conversation is handed to a person. Default: 3.'),
    /** Extra phrases that make the AI hand over at once (in addition to "human", "agent", …). */
    handover_phrases: z.array(z.string().trim().min(2).max(60)).max(20).default([]).meta({ description: 'Extra phrases (up to 20) that make the AI hand over to a person at once, in addition to built-in ones such as "human" and "agent".', example: ['talk to sales'] }),
});
export type ChannelAiConfig = z.infer<typeof ChannelAiConfigSchema>;

/** OFF: only the manual "Create with AI" button on a message · SUGGEST: the AI proposes, a person accepts / edits / rejects · AUTO: the AI creates it. */
export const WORK_DETECTION_MODES = ['OFF', 'SUGGEST', 'AUTO'] as const;
export type WorkDetectionMode = (typeof WORK_DETECTION_MODES)[number];

export const WorkDetectionSchema = z.object({
    mode: z.enum(WORK_DETECTION_MODES).default('OFF').describe('`OFF`: no automatic detection. `SUGGEST`: the AI proposes and a person accepts, edits or rejects. `AUTO`: the AI creates the ticket or task. Default: `OFF`.'),
    /** What the AI may propose / create from a customer message. */
    kinds: z.array(z.enum(['TICKET', 'TASK'])).min(1).max(2).default(['TICKET', 'TASK']).describe('What the AI may propose or create from a customer message. Default: both.'),
    /** Minimum detection confidence (0.5–0.99). Below it nothing is proposed. */
    min_confidence: z.number().min(0.5).max(0.99).default(0.7).describe('Minimum detection confidence (0.5 to 0.99); below it nothing is proposed. Default: 0.7.'),
    /** Team of the tasks it creates (gives the task key and workflow); null = no team. */
    task_team_id: z.string().uuid().nullable().default(null).describe('Team of the tasks it creates, which gives the task key and workflow (ID). `null` for no team.'),
});
export type WorkDetectionConfig = z.infer<typeof WorkDetectionSchema>;

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24 h)');
const DayWindow = z.object({ start: HHMM, end: HHMM }).refine((d) => d.end > d.start, { message: 'End must be after start' }).nullable().optional();

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export const OfficeHoursSchema = z.object({
    /** Off = the chat is always "online". */
    enabled: z.boolean().default(false).describe('Turn office hours on. When `false` the chat is always online. Default: `false`.'),
    /** Use Organization.business_hours / working_days / default_timezone (Admin → Organization). */
    use_organization_hours: z.boolean().default(true).describe('Use the organization business hours, working days and time zone instead of `days`. Default: `true`.'),
    /** IANA time zone for custom hours (null = organization default). */
    timezone: z.string().trim().max(64).nullable().optional().meta({ description: 'IANA time zone for the hours. `null` or omitted: the organization default.', example: 'Europe/Athens' }),
    /** Custom hours per weekday; a missing / null day is closed. */
    days: z.object({ mon: DayWindow, tue: DayWindow, wed: DayWindow, thu: DayWindow, fri: DayWindow, sat: DayWindow, sun: DayWindow }).optional().meta({ description: 'Custom hours per weekday as `{ start, end }` in 24-hour `HH:MM`; a missing or `null` day is closed. Used when `use_organization_hours` is `false`.', example: { mon: { start: '09:00', end: '17:00' }, sat: null } }),
    /** Shown to visitors outside office hours above the "we'll reply by email" form. */
    offline_message: z.string().trim().max(500).nullable().optional().describe('Text shown to visitors outside office hours, above the form to leave an email for a reply.'),
});
export type OfficeHoursConfig = z.infer<typeof OfficeHoursSchema>;

const asObject = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Effective AI config of a channel (defaults when absent or invalid). */
export function readAiConfig(config: unknown): ChannelAiConfig {
    const parsed = ChannelAiConfigSchema.safeParse(asObject(config).ai ?? {});
    return parsed.success ? parsed.data : ChannelAiConfigSchema.parse({});
}

export function readWorkDetection(config: unknown): WorkDetectionConfig {
    const parsed = WorkDetectionSchema.safeParse(asObject(config).work_detection ?? {});
    return parsed.success ? parsed.data : WorkDetectionSchema.parse({});
}

export function readOfficeHours(config: unknown): OfficeHoursConfig {
    const parsed = OfficeHoursSchema.safeParse(asObject(config).office_hours ?? {});
    return parsed.success ? parsed.data : OfficeHoursSchema.parse({});
}

/** Widget page rules (13 §5): where the bubble shows by default. Paths match location.pathname (or `#/…` hash routes); `*` matches anything. */
export const PAGE_RULE_MODES = ['all', 'only', 'except'] as const;
export const PageRulesSchema = z.object({
    mode: z.enum(PAGE_RULE_MODES).default('all').describe('`all`: show on every page. `only`: show only on the listed paths. `except`: show everywhere but the listed paths. Default: `all`.'),
    paths: z.array(z.string().trim().min(1).max(200).regex(/^[/#*]/, 'Start each path with / (or #/ for hash routes)')).max(50).default([]).meta({ description: 'Up to 50 page paths. Each starts with `/`, or `#/` for hash routes; `*` matches anything.', example: ['/pricing', '/app/*'] }),
});
export type PageRules = z.infer<typeof PageRulesSchema>;

export function readPageRules(config: unknown): PageRules {
    const parsed = PageRulesSchema.safeParse(asObject(config).page_rules ?? {});
    return parsed.success ? parsed.data : PageRulesSchema.parse({});
}

/** Keys written only by dedicated endpoints (secrets are encrypted); a generic channel update never sets or drops them. */
const OWNED_KEYS = ['ai', 'office_hours', 'page_rules', 'work_detection', 'inbound_secret', 'inbound_secret_set_at', 'identity_secret', 'identity_secret_set_at'] as const;

/** Keep the keys owned by the dedicated endpoints when the generic channel update replaces `config`. */
export function mergeOwnedConfigKeys(next: Record<string, unknown>, before: unknown): Record<string, unknown> {
    const prev = asObject(before);
    const rest: Record<string, unknown> = { ...next };
    for (const k of OWNED_KEYS) delete rest[k];
    for (const k of OWNED_KEYS) if (prev[k] !== undefined) rest[k] = prev[k];
    return rest;
}

/**
 * A channel as returned by the API: encrypted secrets never leave the server. It carries `has_inbound_secret` (email)
 * and `has_identity_secret` / `identity_secret_set_at` (widget identity verification) instead.
 */
export function presentChannel<T extends { config: unknown }>(channel: T): T & { has_inbound_secret: boolean; has_identity_secret: boolean; identity_secret_set_at: string | null } {
    const { inbound_secret, identity_secret, identity_secret_set_at, ...config } = asObject(channel.config);
    return {
        ...channel,
        config: channel.config == null ? channel.config : config,
        has_inbound_secret: typeof inbound_secret === 'string',
        has_identity_secret: typeof identity_secret === 'string',
        identity_secret_set_at: typeof identity_secret_set_at === 'string' ? identity_secret_set_at : null,
    };
}

export function withConfigKey(config: unknown, key: 'ai' | 'office_hours' | 'page_rules' | 'work_detection', value: unknown): Record<string, unknown> {
    return { ...asObject(config), [key]: value };
}

export interface OrganizationHoursSource {
    business_hours: unknown;
    working_days: unknown;
    default_timezone: string | null;
}

/** Resolve the office hours to a BusinessHours window set (null = always open). */
export function officeHoursWindows(oh: OfficeHoursConfig, org: OrganizationHoursSource): BusinessHours | null {
    if (!oh.enabled) return null;
    if (oh.use_organization_hours || !oh.days) return parseBusinessHours(org.business_hours, org.working_days, oh.timezone || org.default_timezone || 'UTC');
    const days: Record<string, { start: string; end: string }> = {};
    for (const k of DAY_KEYS) {
        const d = oh.days[k];
        if (d) days[k] = d;
    }
    // No open day at all means "always closed" — parseBusinessHours would fall back to Mon–Fri, so model it explicitly.
    if (!Object.keys(days).length) return { timezone: oh.timezone || org.default_timezone || 'UTC', days: new Map() };
    return parseBusinessHours(days, null, oh.timezone || org.default_timezone || 'UTC');
}

export interface OfficeHoursStatus {
    enabled: boolean;
    open: boolean;
    /** Next opening (ISO) when closed; null when unknown or open. */
    next_open_at: string | null;
    timezone: string | null;
}

export function officeHoursStatus(oh: OfficeHoursConfig, org: OrganizationHoursSource, now = new Date()): OfficeHoursStatus {
    const windows = officeHoursWindows(oh, org);
    if (!windows) return { enabled: false, open: true, next_open_at: null, timezone: null };
    const open = isWithinBusinessHours(now, windows);
    const next = open || !windows.days.size ? null : nextBusinessOpening(now, windows);
    return { enabled: true, open, next_open_at: next ? next.toISOString() : null, timezone: windows.timezone };
}
