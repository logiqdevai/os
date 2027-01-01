import { ModuleKey, ScheduledJobKind, ScheduledJobStatus } from 'generated/prisma';

export interface EnsureJobInput {
    organization_id: string;
    module: ModuleKey;
    key: string;
    name: string;
    description?: string | null;
    handler: string;
    kind: ScheduledJobKind;
    cron_expression?: string | null;
    interval_seconds?: number | null;
    run_at?: Date | null;
    timezone?: string;
    payload?: Record<string, unknown> | null;
    rule_id?: string | null;
    branch_id?: string | null;
    status?: ScheduledJobStatus;
}
