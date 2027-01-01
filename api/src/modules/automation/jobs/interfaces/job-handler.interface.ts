import { ModuleKey } from 'generated/prisma';

export interface JobHandlerContext {
    job: { id: string; key: string; organization_id: string | null; branch_id: string | null; module: ModuleKey; rule_id: string | null };
    run_id: string;
    payload: Record<string, unknown>;
    /** Tick time the run was scheduled for. */
    scheduled_for: Date;
    triggered_by_membership_id: string | null;
}

export interface JobHandler {
    /** Stable key stored in `ScheduledJob.handler`, e.g. `finance.dunning.tick`. */
    key: string;
    module: ModuleKey;
    name: string;
    description: string;
    /** Members with automation.jobs.manage may create jobs with this handler from the UI / API. */
    user_creatable?: boolean;
    /** Returns counters stored as `ScheduledJobRun.output`. Throw to fail the run (retried with backoff). */
    run: (ctx: JobHandlerContext) => Promise<Record<string, unknown> | void>;
}
