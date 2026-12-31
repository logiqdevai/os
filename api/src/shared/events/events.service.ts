import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter } from 'events';
import { ModuleKey, PlatformEventSource, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { channelColumn, OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

export interface PublishEventInput {
    /** Stable key from the trigger catalog, e.g. `crm.deal.stage_changed`. */
    event_key: string;
    module: ModuleKey;
    entity_type?: RecordEntityType | null;
    entity_kind?: string | null;
    entity_id?: string | null;
    payload?: Record<string, unknown>;
    changes?: Record<string, unknown> | null;
    /** When set, also writes an ActivityEvent (14 activity feed). */
    activity?: {
        summary: string;
        entity_label?: string | null;
        project_id?: string | null;
        company_id?: string | null;
        branch_id?: string | null;
        customer_visible?: boolean;
    };
    dedupe_key?: string | null;
}

const LIFECYCLE = /\.(archived|unarchived|restored)$/;
const LABEL_FIELDS = ['name', 'title', 'subject', 'number', 'identifier', 'reference'] as const;

/**
 * Archiving or restoring a business record (an event with `entity_type`) always shows in the activity feed, so people
 * see who put a record away and who brought it back — from any channel. Publishers that already pass `activity` keep
 * their own wording; configuration items (pipelines, rates, templates: `entity_kind` only) stay audit-only.
 */
export function withLifecycleActivity(input: PublishEventInput): PublishEventInput {
    const verb = input.event_key.match(LIFECYCLE)?.[1];
    if (input.activity || !verb || !input.entity_type || !input.entity_id) return input;
    const payload = input.payload ?? {};
    const label = LABEL_FIELDS.map((k) => payload[k]).find((v): v is string => typeof v === 'string' && v.trim().length > 0)?.trim().slice(0, 200) ?? null;
    const kind = String(input.entity_type).replace(/^CRM_/, '').toLowerCase().replace(/_/g, ' ');
    const action = verb === 'archived' ? 'archived' : 'restored';
    return { ...input, activity: { summary: `${action} ${kind}${label ? ` ${label}` : ''}`, entity_label: label } };
}

export interface PublishedEvent extends PublishEventInput {
    id: string;
    organization_id: string;
    actor_membership_id: string | null;
    actor_type: OrgContext['actor_type'];
}

/** 20 §2 — event source per request channel: the web app is the module itself; REST and MCP stay apart. */
const SOURCE_BY_CHANNEL: Record<string, PlatformEventSource> = {
    ui: PlatformEventSource.MODULE,
    api: PlatformEventSource.API,
    mcp: PlatformEventSource.MCP,
    // The in-app assistant is an AI agent acting through the MCP tools (21).
    assistant: PlatformEventSource.MCP,
    automation: PlatformEventSource.AUTOMATION,
};

/**
 * Event bus publisher (20 §2). Writes PlatformEvent (consumed by automation rules, notifications and
 * outbound webhooks) and optionally the human-readable ActivityEvent feed row. Never blocks the request:
 * call `publish` after the write committed.
 */
@Injectable()
export class EventsService {
    private readonly logger = new Logger(EventsService.name);
    /** In-process subscribers (automation engine, notifications fan-out, websocket push). */
    readonly bus = new EventEmitter();

    constructor(private readonly prisma: PrismaService) {
        this.bus.setMaxListeners(50);
    }

    publish(ctx: OrgContext, rawInput: PublishEventInput) {
        const input = withLifecycleActivity(rawInput);
        setImmediate(async () => {
            try {
                const event = await this.prisma.platformEvent.create({
                    data: {
                        organization_id: ctx.organization_id,
                        event_key: input.event_key,
                        module: input.module,
                        source: SOURCE_BY_CHANNEL[ctx.channel] ?? PlatformEventSource.SYSTEM,
                        entity_type: input.entity_type ?? null,
                        entity_kind: input.entity_kind ?? null,
                        entity_id: input.entity_id ?? null,
                        payload: (input.payload ?? {}) as Prisma.InputJsonValue,
                        changes: (input.changes ?? undefined) as Prisma.InputJsonValue,
                        actor_type: ctx.actor_type,
                        actor_user_id: ctx.user_id,
                        actor_membership_id: ctx.membership_id,
                        actor_service_account_id: ctx.service_account_id,
                        dedupe_key: input.dedupe_key ?? null,
                    },
                });
                if (input.activity) {
                    await this.prisma.activityEvent.create({
                        data: {
                            organization_id: ctx.organization_id,
                            event_key: input.event_key,
                            module: input.module,
                            summary: input.activity.summary,
                            entity_type: input.entity_type ?? null,
                            entity_id: input.entity_id ?? null,
                            entity_label: input.activity.entity_label ?? null,
                            actor_membership_id: ctx.membership_id,
                            actor_user_id: ctx.user_id,
                            actor_service_account_id: ctx.service_account_id,
                            api_key_id: ctx.api_key_id,
                            channel: channelColumn(ctx.channel),
                            mcp_tool_name: ctx.mcp?.tool_name ?? null,
                            mcp_client_name: ctx.mcp?.client_name ?? null,
                            confirmed_by_membership_id: ctx.mcp?.confirmed_by_membership_id ?? null,
                            audit_event_id: ctx.mcp?.audit_event_ids[0] ?? null,
                            project_id: input.activity.project_id ?? null,
                            company_id: input.activity.company_id ?? null,
                            branch_id: input.activity.branch_id ?? null,
                            customer_visible: input.activity.customer_visible ?? false,
                            data: (input.payload ?? {}) as Prisma.InputJsonValue,
                        },
                    });
                }
                const published: PublishedEvent = { ...input, id: event.id, organization_id: ctx.organization_id, actor_membership_id: ctx.membership_id, actor_type: ctx.actor_type };
                this.bus.emit('event', published);
            } catch (error) {
                this.logger.warn(`event ${input.event_key} not published: ${(error as Error).message}`);
            }
        });
    }
}
