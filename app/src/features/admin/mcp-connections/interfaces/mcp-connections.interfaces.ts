import type { PaginationMeta } from "@/interfaces/pagination/pagination.interface";
import type { McpToolMode } from "@/features/admin/mcp-tool-permissions/interfaces/mcp-tool-permissions.interfaces";

interface PersonRef {
    id: string;
    user: { id: string; email: string; display_name: string | null; first_name: string | null; last_name: string | null; profile_photo_key: string | null };
}

/** An MCP connection = McpOAuthGrant: a member allowed an OAuth MCP client to act as them in this organization. */
export interface McpConnection {
    id: string;
    membership_id: string;
    scopes: string[];
    created_at: string;
    last_used_at: string | null;
    revoked_at: string | null;
    client: { id: string; client_id: string; client_name: string | null; client_uri: string | null; logo_uri: string | null; software_id: string | null; software_version: string | null; redirect_uris: string[]; created_at: string };
    member: PersonRef | null;
    revoked_by: PersonRef | null;
    active_sessions: number;
    calls_30d: number;
    is_mine: boolean;
    can_revoke: boolean;
}

export interface McpConnectionList {
    data: McpConnection[];
    pagination: PaginationMeta & { has_next: boolean; has_prev: boolean };
    can: { read_all: boolean; manage: boolean };
}

export interface McpTool {
    name: string;
    description: string;
    permission: string;
    module: string;
    /** Deletes, sends, payments, approvals: the MCP client asks for confirmation before it runs. */
    sensitive: boolean;
    /** Only reads data (MCP readOnlyHint). */
    read_only: boolean;
    /** Effective mode for the member's AI agents (tools set to BLOCK are not returned). */
    mode: McpToolMode;
}

/** How to connect an MCP client (GET /mcp-connections/server). */
export interface McpServerInfo {
    mcp_url: string;
    protected_resource_metadata_url: string;
    authorization_server_metadata_url: string;
    issuer: string;
    scopes: string[];
    access_token_ttl_seconds: number;
    refresh_token_ttl_days: number;
    tools: McpTool[];
}
