import { AutomationSettingsService } from '../../settings/automation-settings.service';
import { RuleDefinition, RunScope } from './rule-definition.interface';
import { AutomationRunMode, Prisma } from 'generated/prisma';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { GraphIndex } from './graph.interface';

export type Settings = Awaited<ReturnType<AutomationSettingsService['forOrganization']>>;

/** Event snapshot stored on the run (`AutomationRun.input.event`) and exposed to templates as `event`. */
export type EventSnapshot = RunScope['event'];

export interface StartRunOptions {
    mode: AutomationRunMode;
    event: EventSnapshot;
    depth?: number;
    parent_run_id?: string | null;
    idempotency_key?: string;
    actor_membership_id?: string | null;
    scheduled_job_run_id?: string | null;
    /** "Run workflow" step of the parent run that waits for this run. */
    parent_run_step_id?: string | null;
    /** TEST / DRY_RUN of an unpublished draft. */
    definition?: RuleDefinition;
}

export type LoadedRun = Prisma.AutomationRunGetPayload<{ include: { rule: true; steps: { include: { approval: true; waiter: true } } } }>;

export type ExistingStepRow = LoadedRun['steps'][number];

export interface WalkState {
    run: LoadedRun;
    ctx: OrgContext;
    settings: Settings;
    idx: GraphIndex;
    /** `${node id}|${iteration}` → step row. */
    existing: Map<string, ExistingStepRow>;
    nextIndex: number;
    executions: number;
}
