import { z } from 'zod';
import { AccessChannel, ApiCallStatus } from 'generated/prisma';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

/** Actor filter: calls by a service account, by an API key (any owner) or by a member (OAuth MCP client or user token). */
/** `scim`: an identity provider's SCIM provisioning calls (ApiCall.scim_token_id, 01 §68). */
export const ApiCallActorKinds = ['service_account', 'api_key', 'member', 'scim'] as const;

export const ApiCallQuerySchema = BaseListQuerySchema.extend({
    /** MCP or API (UI requests are never logged). */
    channel: z.enum([AccessChannel.MCP, AccessChannel.ASSISTANT, AccessChannel.API]).optional().describe('Only calls from this channel: `MCP` (external agents), `ASSISTANT` (the in-app AI assistant) or `API` (REST requests).'),
    status: z.nativeEnum(ApiCallStatus).optional().describe('Only calls with this outcome: `SUCCEEDED`, `FAILED`, `DENIED` (blocked by permissions), `AWAITING_CONFIRMATION`, `REJECTED` or `EXPIRED`.'),
    actor: z.enum(ApiCallActorKinds).optional().describe('Only calls by this kind of caller: `service_account`, `api_key` (any owner), `member` (OAuth MCP client or user token, without a key or service account) or `scim` (identity provider provisioning).'),
    operation: z.string().max(200).optional().describe('Exact operation name: the MCP tool name or the REST operation.'),
    service_account_id: z.string().uuid().optional().describe('Only calls made by this service account.'),
    api_key_id: z.string().uuid().optional().describe('Only calls made with this API key.'),
    from: z.coerce.date().optional().meta({ description: 'Only calls made at or after this time (ISO 8601).', example: '2026-12-01T00:00:00Z' }),
    to: z.coerce.date().optional().meta({ description: 'Only calls made at or before this time (ISO 8601).', example: '2026-12-31T23:59:59Z' }),
});
export type ApiCallQuery = z.infer<typeof ApiCallQuerySchema>;
