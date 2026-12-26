/** Pending MCP OAuth authorization shown on the consent screen. */
export interface McpAuthorizationRequest {
    client: { name: string; uri: string | null; logo_uri: string | null; software: string | null; registered_at: string };
    /** Where the browser goes back to after the decision (the MCP client's redirect URI host). */
    redirect_host: string;
    scopes: string[];
    organizations: { id: string; name: string; already_connected: boolean }[];
}

export interface McpAuthorizationDecision {
    redirect_url: string;
}
