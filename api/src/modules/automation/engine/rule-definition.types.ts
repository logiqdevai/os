import { AutomationTriggerKind } from 'generated/prisma';

export type ConditionOperator =
    | 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte'
    | 'contains' | 'not_contains' | 'starts_with' | 'ends_with'
    | 'in' | 'not_in' | 'exists' | 'not_exists' | 'changed';

export interface ConditionPredicate {
    /** Dotted path into the run scope, e.g. `event.payload.amount`, `steps.find_company.output.name`, `item.total`. */
    path: string;
    operator: ConditionOperator;
    value?: unknown;
}

/** 20 §2 — condition tree (trigger filter, If / Filter blocks, Wait for event). Groups nest. */
export interface ConditionGroup {
    all?: ConditionNode[];
    any?: ConditionNode[];
    not?: ConditionNode[];
}

export type ConditionNode = ConditionPredicate | ConditionGroup;

/** The start node of every graph. Its configuration lives in the rule's trigger columns. */
export const TRIGGER_NODE_ID = 'trigger';

/** 20 §2, §4 — one block on the canvas. */
export interface GraphNode {
    /** Unique within the graph; later nodes read its output as `{{steps.<id>.output.…}}`. */
    id: string;
    /** Block key: `trigger`, `logic.if`, `flow.wait`, `ai.step`, `tool.crm_companies_update`, `tasks.create` … */
    type: string;
    name?: string;
    inputs: Record<string, unknown>;
    position?: { x: number; y: number };
    /** stop = fail the run · continue = fire the main port with `{ error }` · route = fire the `error` port. */
    on_error?: 'stop' | 'continue' | 'route';
    /** Disabled nodes pass their input through without running. */
    disabled?: boolean;
    /** Pinned sample output (from "Test step"), used by the builder's variable picker only. */
    sample?: unknown;
}

export interface GraphEdge {
    id: string;
    source: string;
    /** Output port of the source: out, true, false, case:<key>, default, each, done, approved, rejected, timeout, error. */
    source_port?: string;
    target: string;
}

export interface WorkflowGraph {
    nodes: GraphNode[];
    edges: GraphEdge[];
}

/** Trigger config per kind: EVENT `{}` · SCHEDULE `{ cron, timezone }` or `{ interval_seconds }` · INBOUND_WEBHOOK `{ slug }` · MANUAL `{ entity_type? }`. */
export interface TriggerConfig {
    cron?: string;
    timezone?: string;
    interval_seconds?: number;
    slug?: string;
    /** MANUAL: show a "Run workflow" button on records of this type (DEAL, COMPANY, TICKET, PROJECT, TASK …). */
    entity_type?: string;
    [key: string]: unknown;
}

export interface RuleDefinition {
    trigger_kind: AutomationTriggerKind;
    trigger_key: string;
    trigger_config?: TriggerConfig | null;
    conditions?: ConditionGroup | null;
    graph: WorkflowGraph;
}

/** What templates and conditions can read during a run. */
export interface RunScope {
    event: {
        id: string | null;
        event_key: string;
        entity_type: string | null;
        entity_id: string | null;
        payload: Record<string, unknown>;
        changes: Record<string, unknown> | null;
        actor_membership_id: string | null;
        occurred_at: string;
    };
    rule: { id: string; name: string; version: number };
    run: { id: string; mode: string };
    /** Outputs of nodes that ran, keyed by node id (inside a loop: the current iteration's body outputs win). */
    steps: Record<string, { output: unknown }>;
    /** Inside a loop: the current item, its 0-based index and the loop node id. */
    item?: unknown;
    index?: number;
    loop?: { id: string; count: number };
    now: string;
}
