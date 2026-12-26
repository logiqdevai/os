/** OAuth 2.1 settings of the MCP server (MCP authorization spec, 2025-06-18). */
export const MCP_OAUTH = {
    /** The only scope: tools run with the member's own permissions, so there is nothing finer to consent to. */
    SCOPE: 'mcp',
    ACCESS_TOKEN_TTL_SECONDS: 60 * 60,
    REFRESH_TOKEN_TTL_SECONDS: 60 * 60 * 24 * 30,
    AUTHORIZATION_CODE_TTL_SECONDS: 5 * 60,
    /** How long the consent screen may stay open before the client must start over. */
    AUTHORIZATION_REQUEST_TTL_SECONDS: 15 * 60,
    ACCESS_TOKEN_PREFIX: 'lqm_at_',
    REFRESH_TOKEN_PREFIX: 'lqm_rt_',
    /** App route of the consent screen. */
    CONSENT_PATH: '/oauth/authorize',
} as const;

export const MCP_PATH = '/mcp';

/** Public URLs derived from API_URL (the issuer) — the MCP endpoint is the protected resource. */
export function mcpUrls(apiUrl: string) {
    const issuer = new URL(apiUrl.replace(/\/+$/, '') + '/');
    const resource = new URL(MCP_PATH, issuer);
    return {
        issuer,
        resource,
        /** RFC 9728 protected resource metadata (advertised in WWW-Authenticate on 401). */
        resourceMetadata: new URL(`/.well-known/oauth-protected-resource${MCP_PATH}`, issuer),
        authorizationServerMetadata: new URL('/.well-known/oauth-authorization-server', issuer),
    };
}

export const redisKeys = {
    request: (id: string) => `mcp:oauth:request:${id}`,
    code: (hash: string) => `mcp:oauth:code:${hash}`,
};
