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
    grant_id: string;
    client_id: string;
    redirect_uri: string;
    code_challenge: string;
    resource?: string;
}

/** Extra data on a verified access token: who the MCP client acts as. */
export interface McpTokenExtra {
    grant_id: string;
    organization_id: string;
    membership_id: string;
    user_id: string;
    client_name: string | null;
}
