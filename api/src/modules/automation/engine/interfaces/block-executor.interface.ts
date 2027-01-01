import { AutomationApprovalDecision, AutomationRule, AutomationRunMode, Prisma } from 'generated/prisma';
import { ConditionGroup, GraphNode, RunScope } from './rule-definition.interface';
import { ResolvedBlock } from '../../catalog/interfaces/block-registry.interface';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/** Run data a block may need (null while testing a single block from the builder). */
export interface BlockRun {
    id: string;
    organization_id: string;
    mode: AutomationRunMode;
    rule: AutomationRule;
    trigger_depth: number;
}

/** The step row of this node in this iteration, when the node ran before (resume after a wait / approval). */
export interface ExistingStep {
    id: string;
    status: string;
    output: Prisma.JsonValue;
    branch_taken: string | null;
    wait_until: Date | null;
    approval: { id: string; decision: AutomationApprovalDecision; approver_membership_id: string | null; comment: string | null } | null;
    waiter: { id: string; resolution: string | null; resolved_at: Date | null; expires_at: Date | null; matched_event: Prisma.JsonValue; entity_id: string | null } | null;
}

export interface BlockContext {
    node: GraphNode;
    block: ResolvedBlock;
    /** Inputs after template resolution. Condition inputs keep their paths; only their values are resolved. */
    inputs: Record<string, unknown>;
    scope: RunScope;
    ctx: OrgContext;
    mode: AutomationRunMode;
    run: BlockRun | null;
    stepId: string | null;
    existing: ExistingStep | null;
    /** Single-block test from the builder: writes only when `execute` is set. */
    test?: { execute: boolean };
}

export type BlockOutcome =
    | { kind: 'done'; port: string; output: unknown }
    | { kind: 'waiting'; until: Date | null }
    | { kind: 'awaiting_approval' }
    | { kind: 'stop'; status: 'succeeded' | 'failed'; message: string | null };

/** Approval gate requested by the engine (it owns approval rows, audit and notifications). */
export type ApprovalGate = (opts: { approverIds: string[]; message: string; expiresHours: number | null; policyId?: string; escalateAfterHours?: number | null; escalateTo?: string | null }) => Promise<BlockOutcome | null>;

/** Waiter created by the engine for "wait for event" blocks. */
export type WaiterFactory = (opts: { event_keys: string[]; entity_id: string | null; conditions: ConditionGroup | null; expires_at: Date | null }) => Promise<void>;

/** Child run started by the engine for "Run workflow". */
export type ChildRunStarter = (opts: { rule_id: string; payload: Record<string, unknown>; entity_id: string | null }) => Promise<{ id: string } | null>;

export interface EngineHooks {
    approval: ApprovalGate;
    waiter: WaiterFactory;
    startChild: ChildRunStarter;
    policies: { find(orgId: string, id: string): Promise<{ id: string; expires_after_hours: number | null; escalate_after_hours: number | null; escalate_to_membership_id: string | null } | null>; approvers(orgId: string, policy: unknown, ownerId: string | null): Promise<string[]> };
}
