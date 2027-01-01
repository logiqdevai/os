import { AccessChannel, OrgContext, PermissionScope } from '@/shared/authorization/interfaces/org-context.interface';

const ORG_SCOPE: PermissionScope = { organization: true, branch_ids: [], team_ids: [], project_ids: [], customer_ids: [], resource_ids: [] };

/**
 * Trusted context: holds EVERY permission on one organization. For jobs that act for the platform itself (billing cron,
 * recurring expenses, verified provider webhooks); audit rows carry actor_type SYSTEM. Jobs only touch records of
 * `organizationId` and only do what the schedule or the verified event says. When the code only needs to say which
 * organization it works for, use `backgroundContext`, which holds no permissions.
 */
export function systemContext(organizationId: string): OrgContext {
    const ctx: OrgContext = {
        organization_id: organizationId,
        user_id: null,
        membership_id: null,
        service_account_id: null,
        api_key_id: null,
        actor_type: 'SYSTEM',
        channel: 'automation',
        effective: { permissions: {}, modules: [] },
        can: () => true,
        scopeOf: () => ORG_SCOPE,
    };
    return ctx;
}

/**
 * Context for background jobs and public endpoints (scheduled announcements, calendar reminders, public bookings):
 * the organization comes from the record being processed, never from input. Holds no permissions.
 */
export function backgroundContext(organization_id: string, membership_id: string | null = null, channel: AccessChannel = 'automation'): OrgContext {
    return {
        organization_id,
        user_id: null,
        membership_id,
        service_account_id: null,
        api_key_id: null,
        actor_type: 'SYSTEM',
        channel,
        effective: { permissions: {}, modules: [] },
        can: () => false,
        scopeOf: () => null,
    };
}

/**
 * Context for actions taken by an external party through a token link (customer, signer). There is no member identity:
 * audit rows get actor_type SYSTEM with the customer details in metadata, and the event bus still fans out (owner notifications).
 * It holds no permissions, so it can never be passed to a permission-checked service method by mistake.
 */
export function externalContext(organizationId: string, meta: { ip?: string | null; user_agent?: string | null } = {}): OrgContext {
    return {
        organization_id: organizationId,
        user_id: null,
        membership_id: null,
        service_account_id: null,
        api_key_id: null,
        actor_type: 'SYSTEM',
        channel: 'api',
        ip_address: meta.ip ?? null,
        user_agent: meta.user_agent ?? null,
        effective: { permissions: {}, modules: [] },
        can: () => false,
        scopeOf: () => null,
    };
}
