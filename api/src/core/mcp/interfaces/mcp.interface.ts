import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { McpConnectedOrganization } from '../oauth/interfaces/mcp-oauth.interface';

/** One readable MCP resource (`resources/list`). */
export interface McpResource {
    uri: string;
    name: string;
    title?: string;
    description?: string;
    mimeType: string;
}

/**
 * A source of MCP resources (e.g. the Guide registers `guide://` articles). `permission` gates the whole provider like a
 * tool's permission; `read` returns null when the URI is not one of its resources.
 */
export interface McpResourceProvider {
    scheme: string;
    permission: string;
    list(ctx: OrgContext): McpResource[];
    read(ctx: OrgContext, uri: string): { uri: string; mimeType: string; text: string } | null;
}

export interface JsonRpcRequest {
    jsonrpc: '2.0';
    id?: string | number | null;
    method: string;
    params?: Record<string, any>;
}

/**
 * An OAuth MCP token that acts in more than one organization (McpController builds it). Tools then take an optional
 * `organization_id`; `contextIn` returns the member's own context in one of the token's organizations (the central
 * authorization service; never an organization the token has no grant for).
 */
export interface McpConnection {
    /** Default organization first. */
    organizations: McpConnectedOrganization[];
    contextIn(organizationId: string): Promise<OrgContext>;
}
