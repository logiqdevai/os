import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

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
