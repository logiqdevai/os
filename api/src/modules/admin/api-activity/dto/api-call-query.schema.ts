import { z } from 'zod';
import { AccessChannel, ApiCallStatus } from 'generated/prisma';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

/** Actor filter: calls by a service account, by an API key (any owner) or by a member (OAuth MCP client or user token). */
/** `scim`: an identity provider's SCIM provisioning calls (ApiCall.scim_token_id, 01 §68). */
export const ApiCallActorKinds = ['service_account', 'api_key', 'member', 'scim'] as const;

export const ApiCallQuerySchema = BaseListQuerySchema.extend({
    /** MCP or API (UI requests are never logged). */
    channel: z.enum([AccessChannel.MCP, AccessChannel.ASSISTANT, AccessChannel.API]).optional(),
    status: z.nativeEnum(ApiCallStatus).optional(),
    actor: z.enum(ApiCallActorKinds).optional(),
    operation: z.string().max(200).optional(),
    service_account_id: z.string().uuid().optional(),
    api_key_id: z.string().uuid().optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
});
export type ApiCallQuery = z.infer<typeof ApiCallQuerySchema>;
