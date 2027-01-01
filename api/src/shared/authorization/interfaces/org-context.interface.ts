import { ScopeType } from 'generated/prisma';

/**
 * Where a request came from (roles-and-permissions rule §5). Stored in the `channel` column of audit and activity rows.
 * `ui` only when the Logiqdev app sent the request (header `X-Lq-Client: web-app`); a user token used elsewhere is `api`.
 */
/** `assistant`: a tool call the in-app AI assistant makes for the signed-in member (21). */
export type AccessChannel = 'ui' | 'api' | 'mcp' | 'automation' | 'assistant';

/** An AI agent made the call: an MCP client or the in-app assistant (21). Use it where a person must decide, not an agent. */
export const isAgentChannel = (channel: AccessChannel | null | undefined) => channel === 'mcp' || channel === 'assistant';

/** Header the Logiqdev web app sends on every API request. */
export const WEB_APP_CLIENT_HEADER = 'x-lq-client';
export const WEB_APP_CLIENT_VALUE = 'web-app';

/** DB value of a context channel. */
export const channelColumn = (channel: AccessChannel | null | undefined) =>
    (channel ? channel.toUpperCase() : 'SYSTEM') as 'UI' | 'API' | 'MCP' | 'AUTOMATION' | 'ASSISTANT' | 'SYSTEM';

/**
 * Credential that authenticated the request (set on `request.user` by JwtGuard, or by McpOAuthGuard on /mcp).
 * `oauth` = an MCP client's OAuth access token: it acts as one member in one or more organizations (one McpOAuthGrant
 * each); `organization_id` / `membership_id` / `oauth_grant_id` are those of its default organization.
 */
export interface RequestPrincipal {
    kind: 'user' | 'api_key' | 'oauth';
    /** User id (null for API keys owned by a service account). */
    id: string | null;
    role?: string;
    session_id?: string | null;
    /** User sessions only: organizations an administrator signed this session out of (refused there, 401). */
    revoked_organization_ids?: string[];
    api_key_id?: string | null;
    /** For API keys the organization comes from the key, never from a header. */
    organization_id?: string | null;
    membership_id?: string | null;
    service_account_id?: string | null;
    api_key_scopes?: string[];
    /** OAuth (MCP) only: the connection and the client's registered name. */
    oauth_grant_id?: string | null;
    oauth_client_name?: string | null;
    /** OAuth (MCP) only: every organization the token acts in, default first (tools take an optional `organization_id`). */
    oauth_organizations?: { grant_id: string; organization_id: string; organization_name: string; membership_id: string }[];
}

/**
 * Where one permission applies for this principal. `organization` = everywhere in the tenant.
 * Otherwise the record must sit inside one of the listed branches / teams / projects / customers / resources.
 */
export interface PermissionScope {
    organization: boolean;
    branch_ids: string[];
    team_ids: string[];
    project_ids: string[];
    customer_ids: string[];
    resource_ids: string[];
}

export interface ScopedSource {
    scope_type: ScopeType;
    scope_id: string | null;
}

/** Serializable effective permission set (cached in Redis). */
export interface EffectivePermissions {
    /** key -> scope */
    permissions: Record<string, PermissionScope>;
    /** Enabled ModuleKey values for the organization. */
    modules: string[];
}

/**
 * Set on the context of one MCP tool call (McpService). Audit and activity rows written while the tool runs carry the
 * tool, client, call id and — for a confirmed sensitive call — the member who confirmed it. AuditService appends the ids
 * of the audit events it writes so the ApiCall row can link the event it caused.
 */
export interface McpCallContext {
    call_id: string;
    tool_name: string;
    client_name: string | null;
    confirmed_by_membership_id: string | null;
    audit_event_ids: string[];
}

/** Resolved tenant + identity context for one request, built by PermissionsGuard. Pass it to services. */
export interface OrgContext {
    organization_id: string;
    user_id: string | null;
    membership_id: string | null;
    service_account_id: string | null;
    api_key_id: string | null;
    /** MCP connection (McpOAuthGrant) when the request came from an OAuth-connected MCP client. */
    oauth_grant_id?: string | null;
    actor_type: 'USER' | 'SERVICE_ACCOUNT' | 'SYSTEM';
    channel: AccessChannel;
    /** Present while an MCP tool runs. */
    mcp?: McpCallContext | null;
    ip_address?: string | null;
    user_agent?: string | null;
    effective: EffectivePermissions;
    /** True when the principal holds the permission at any scope. */
    can(key: string): boolean;
    /** Scope of a permission (null when not held). */
    scopeOf(key: string): PermissionScope | null;
}
