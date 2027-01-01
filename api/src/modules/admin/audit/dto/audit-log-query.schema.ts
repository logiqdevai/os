import { BaseListQuerySchema, csv } from '@/shared/utils/pagination/pagination.utils';
import { z } from 'zod';
import { AccessChannel, AuditActorType, AuditOutcome } from 'generated/prisma';

export const AuditQuerySchema = BaseListQuerySchema.extend({
    event_type: csv(z.string().max(120)).meta({ description: 'Only these event types, comma-separated.', example: 'membership.role_assigned,api_key.created' }),
    actor_user_id: z.string().uuid().optional().describe('Only events by this user (user ID, not membership ID).'),
    actor_type: z.nativeEnum(AuditActorType).optional().describe('Only events by this kind of actor: `USER`, `SERVICE_ACCOUNT`, `SYSTEM` (background jobs) or `PLATFORM_ADMIN` (Logiqdev staff).'),
    resource_type: z.string().max(80).optional().meta({ description: 'Only events on this resource type.', example: 'membership' }),
    resource_id: z.string().max(80).optional().describe('Only events on this resource ID.'),
    outcome: z.nativeEnum(AuditOutcome).optional().describe('Only events with this outcome: `SUCCESS`, `FAILURE` or `DENIED`.'),
    branch_id: z.string().uuid().optional().describe('Only events recorded for this branch.'),
    channel: csv(z.nativeEnum(AccessChannel)).meta({ description: 'Only events from these channels, comma-separated: `UI`, `API`, `MCP`, `ASSISTANT`, `AUTOMATION`, `SYSTEM`.', example: 'API,MCP' }),
    api_key_id: z.string().uuid().optional().describe('Only events made with this API key.'),
    actor_service_account_id: z.string().uuid().optional().describe('Only events by this service account.'),
    mcp_tool_name: z.string().max(120).optional().describe('Only events caused by this MCP tool (exact name).'),
    mcp_client_name: z.string().max(200).optional().describe('Only events from MCP clients whose name contains this text (case-insensitive).'),
    mcp_tool_call_id: z.string().uuid().optional().describe('Only events caused by this MCP tool call.'),
    from: z.coerce.date().optional().meta({ description: 'Only events at or after this time (ISO 8601).', example: '2026-12-01T00:00:00Z' }),
    to: z.coerce.date().optional().meta({ description: 'Only events at or before this time (ISO 8601).', example: '2026-12-31T23:59:59Z' }),
    limit: z.coerce.number().int().min(1).max(200).optional().default(50).describe('Page size, 1 to 200. Defaults to 50.'),
});

export type AuditQuery = z.infer<typeof AuditQuerySchema>;
