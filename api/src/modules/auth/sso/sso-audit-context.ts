import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/**
 * Audit-only context for events written before or outside a session (SSO sign-in, provisioning, tests, single logout):
 * the organization and the person involved, channel `ui`. It carries no permissions and is never used for authorization.
 */
export function ssoAuditContext(organizationId: string, meta: { ip_address?: string | null; user_agent?: string | null }, userId: string | null, membershipId: string | null): OrgContext {
    return {
        organization_id: organizationId,
        user_id: userId,
        membership_id: membershipId,
        service_account_id: null,
        api_key_id: null,
        actor_type: userId ? 'USER' : 'SYSTEM',
        channel: 'ui',
        ip_address: meta.ip_address ?? null,
        user_agent: meta.user_agent ?? null,
    } as unknown as OrgContext;
}
