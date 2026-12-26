import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/** What an audit row of the portal activity feed needs to point at its record. */
export interface ActivityLinkInput {
    resource_type: string | null;
    resource_id: string | null;
    metadata: unknown;
}

/** Customer (CRM company) of portal records that have no page of their own (invitations, portal users), resolved in one query each. */
export interface ActivityLinkLookups {
    invitationCustomer: Map<string, string | null>;
    membershipCustomer: Map<string, string>;
}

const clientPage = (companyId: string | null | undefined) => (companyId ? `/client-portal/clients/${companyId}` : null);

/**
 * In-app page of the record an activity row refers to (07 activity feed, overview "Recent portal activity"), or null
 * when the record has no page or the viewer cannot open it. Portal records open in the Client portal app: invitations
 * and portal users on their client's page, profile changes on the review queue, settings on the settings page.
 */
export function portalActivityLink(ctx: OrgContext, row: ActivityLinkInput, lookups: ActivityLinkLookups): string | null {
    const id = row.resource_id;
    if (!row.resource_type || !id) return null;
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    const can = (perm: string) => ctx.can(perm);
    const portalAdmin = can('portal.users.read') || can('portal.users.manage') || can('portal.settings.manage');
    switch (row.resource_type) {
        case 'crm_company':
            return portalAdmin ? clientPage(id) : can('crm.companies.read') ? `/crm/companies/${id}` : null;
        case 'invitation':
            return portalAdmin ? clientPage(lookups.invitationCustomer.get(id) ?? (meta.customer_id as string | undefined)) : null;
        case 'customer_portal_membership':
        case 'notification_recipient_settings': // a portal user's own notification settings (resource id = portal membership)
            return portalAdmin ? clientPage(lookups.membershipCustomer.get(id) ?? (meta.customer_id as string | undefined)) : null;
        case 'customer_portal_profile_change_request':
            return can('portal.profile_changes.review') ? '/client-portal/profile-changes' : null;
        case 'customer_portal_settings':
            return portalAdmin ? '/client-portal/settings' : null;
        case 'ticket':
            return can('support.tickets.read') ? `/support/tickets/${id}` : null;
        case 'support_conversation':
            return can('support.conversations.read') ? `/support/c/${id}` : null;
        case 'document':
            return can('documents.documents.read') ? `/files/documents/${id}` : null;
        case 'project_deliverable':
            return can('projects.projects.read') && typeof meta.project_id === 'string' ? `/projects/${meta.project_id}?tab=deliverables` : null;
        case 'project':
            return can('projects.projects.read') ? `/projects/${id}` : null;
        case 'task':
            return can('tasks.tasks.read') ? `/tasks/${id}` : null;
        case 'crm_contact':
            return can('crm.contacts.read') ? `/crm/contacts/${id}` : null;
        case 'proposal':
            return can('proposals.proposals.read') ? `/proposals/${id}` : null;
        case 'contract':
            return can('contracts.contracts.read') ? `/contracts/${id}` : null;
        case 'wiki_page':
            return can('docs.pages.read') ? `/docs/pages/${id}` : null;
        default:
            return null;
    }
}
