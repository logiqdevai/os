import { McpToolMode } from 'generated/prisma';

/** The organization policy and (for a member's own agents) the member's modes, loaded once per request or call. */
export interface McpToolModes {
    policy: Map<string, McpToolMode>;
    mine: Map<string, McpToolMode>;
    /** Whether the member's own modes apply (a member's AI agent), or only the organization policy (service account, API key, automation). */
    member: boolean;
}

export interface EffectiveToolMode {
    /** What happens when the caller runs the tool now. Read-only tools are always ALLOW. */
    mode: McpToolMode;
    /** The loosest mode the member may choose (BLOCK: the organization blocked it; ASK: org policy or sensitive). */
    max: McpToolMode;
    /** Why the member cannot choose a looser mode (null when every mode is open). */
    locked_by: 'organization_block' | 'organization_ask' | 'sensitive' | null;
    org_mode: McpToolMode | null;
    member_mode: McpToolMode | null;
}

/** One write tool as the permission lists show it. */
export interface McpToolDescription {
    name: string;
    title: string;
    description: string;
    module: string;
    permission: string;
    sensitive: boolean;
}
