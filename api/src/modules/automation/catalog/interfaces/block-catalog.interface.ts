import { AutomationActionKind, ModuleKey } from 'generated/prisma';

/** One input of a block, rendered by the canvas builder's side panel. Values may contain `{{…}}` templates. */
export interface BlockField {
    key: string;
    label: string;
    type:
        | 'text' | 'textarea' | 'number' | 'boolean' | 'json' | 'select'
        | 'member' | 'members' | 'webhook' | 'conditions' | 'approval_policy'
        /** Record picker backed by GET /automation/lookup?kind=<record>. */
        | 'record'
        /** Event key picker (trigger catalog). */
        | 'event'
        /** Another workflow of the organization. */
        | 'workflow'
        /** Several MCP tools (AI agent). */
        | 'tools'
        /** Switch cases: [{ key, label, value }]. */
        | 'cases'
        /** Key → template rows: [{ key, value }]. */
        | 'fields_map'
        /** AI extract fields: [{ key, description }]. */
        | 'extract_fields';
    required?: boolean;
    placeholder?: string;
    help?: string;
    options?: { id: string; label: string }[];
    default?: unknown;
    /** For `record`: which lookup (company, contact, deal, project, task, ticket, channel, space, member …). */
    record?: string;
    /** Show only when another input has one of these values. */
    show_when?: { key: string; values: unknown[] };
}

export type BlockExecutor =
    /** Executed by the engine itself (logic, flow, AI, notify, webhook). */
    | { type: 'builtin' }
    /** Executed through a module's MCP tool (same service, zod validation and permission as REST). */
    | { type: 'mcp'; tool: string; map?: (inputs: Record<string, unknown>) => Record<string, unknown> };

export type BlockCategory = 'logic' | 'flow' | 'data' | 'ai' | 'people' | 'communication' | 'module';

export interface BlockDefinition {
    key: string;
    module: ModuleKey;
    category: BlockCategory;
    name: string;
    description: string;
    kind: AutomationActionKind;
    executor: BlockExecutor;
    /** Output ports. A function derives them from the inputs (Switch cases). */
    ports: string[] | ((inputs: Record<string, unknown>) => string[]);
    required_permission?: string;
    /** 20 §6 — delete, payment, external send: needs explicit enablement and (by default) approval. */
    is_destructive?: boolean;
    is_customer_facing?: boolean;
    retryable?: boolean;
    fields: BlockField[];
    /** Builder hint: what the output looks like (for the variable picker before a test run). */
    output_example?: Record<string, unknown>;
}
