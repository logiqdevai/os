import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AuditOutcome, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { channelColumn, OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

export interface AuditRecordInput {
    resource_type?: string | null;
    resource_id?: string | null;
    branch_id?: string | null;
    metadata?: Record<string, unknown> | null;
    outcome?: AuditOutcome;
}

const SECRET_KEYS = /(password|secret|token|key_hash|api_key|credential|authorization)/i;

/** Strip anything that looks like a secret before it reaches the audit table. */
function redact(value: unknown, depth = 0): unknown {
    if (depth > 6 || value === null || value === undefined) return value;
    if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, depth + 1));
    if (typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            out[k] = SECRET_KEYS.test(k) ? '[redacted]' : redact(v, depth + 1);
        }
        return out;
    }
    if (typeof value === 'string' && value.length > 2000) return `${value.slice(0, 2000)}…`;
    return value;
}

/**
 * Writes immutable audit events (01 §99). Every write from every channel goes through here.
 * The channel, acting membership, API key and — for MCP calls — tool, client, call id and confirming member are
 * stored in their own columns so the audit log can filter by them.
 */
@Injectable()
export class AuditService {
    private readonly logger = new Logger(AuditService.name);

    constructor(private readonly prisma: PrismaService) { }

    async record(ctx: OrgContext | null, eventType: string, input: AuditRecordInput = {}, tx?: Prisma.TransactionClient, id: string = randomUUID()) {
        const client = tx ?? this.prisma;
        // The MCP call that caused this event links to it (McpToolCall.audit_event_id).
        if (ctx?.mcp && !ctx.mcp.audit_event_ids.includes(id)) ctx.mcp.audit_event_ids.push(id);
        try {
            return await client.auditEvent.create({
                data: {
                    id,
                    organization_id: ctx?.organization_id ?? null,
                    actor_type: ctx?.actor_type ?? 'SYSTEM',
                    actor_user_id: ctx?.user_id ?? null,
                    actor_service_account_id: ctx?.service_account_id ?? null,
                    actor_membership_id: ctx?.membership_id ?? null,
                    api_key_id: ctx?.api_key_id ?? null,
                    channel: channelColumn(ctx?.channel),
                    mcp_tool_name: ctx?.mcp?.tool_name ?? null,
                    mcp_client_name: ctx?.mcp?.client_name ?? null,
                    mcp_tool_call_id: ctx?.mcp?.call_id ?? null,
                    confirmed_by_membership_id: ctx?.mcp?.confirmed_by_membership_id ?? null,
                    event_type: eventType,
                    resource_type: input.resource_type ?? null,
                    resource_id: input.resource_id ?? null,
                    branch_id: input.branch_id ?? null,
                    outcome: input.outcome ?? AuditOutcome.SUCCESS,
                    metadata: redact(input.metadata ?? {}) as Prisma.InputJsonValue,
                    ip_address: ctx?.ip_address ?? null,
                    user_agent: ctx?.user_agent ?? null,
                },
            });
        } catch (error) {
            this.logger.error(`audit write failed for ${eventType}: ${(error as Error).message}`);
            if (tx) throw error;
            return null;
        }
    }

    /** Fire-and-forget audit (outside a transaction). */
    recordAsync(ctx: OrgContext | null, eventType: string, input: AuditRecordInput = {}) {
        // The id is chosen now so an MCP call finishing before the write still links to it.
        const id = randomUUID();
        if (ctx?.mcp) ctx.mcp.audit_event_ids.push(id);
        setImmediate(async () => {
            try {
                await this.record(ctx, eventType, input, undefined, id);
            } catch {
                /* never surfaces */
            }
        });
    }

    recordDenied(ctx: OrgContext, permissions: string[], route: string) {
        this.recordAsync(ctx, 'authorization.denied', { outcome: AuditOutcome.DENIED, metadata: { permissions, route } });
    }
}
