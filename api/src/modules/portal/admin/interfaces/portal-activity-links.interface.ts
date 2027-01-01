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
