/** Authorization request parked while the member looks at the consent screen in the app. */
export interface PendingAuthorization {
    client_id: string;
    redirect_uri: string;
    code_challenge: string;
    state?: string;
    scopes: string[];
    resource?: string;
    created_at: string;
}

/** Authorization code issued after consent (single use, short-lived; only its hash is a key). */
export interface IssuedCode {
    /** One grant per organization the member picked. */
    grant_ids: string[];
    default_organization_id: string;
    client_id: string;
    redirect_uri: string;
    code_challenge: string;
    resource?: string;
}

/** One organization an MCP token acts in: the member's grant there. */
export interface McpConnectedOrganization {
    grant_id: string;
    organization_id: string;
    organization_name: string;
    membership_id: string;
}

/**
 * Extra data on a verified access token: who the MCP client acts as. `organizations` lists every organization it may
 * act in (still granted, member still active); the first one is the default, used when a tool call names none.
 */
export interface McpTokenExtra {
    user_id: string;
    client_name: string | null;
    organizations: McpConnectedOrganization[];
}
