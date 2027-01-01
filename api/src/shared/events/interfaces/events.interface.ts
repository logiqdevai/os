import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

export interface PublishEventInput {
    /** Stable key from the trigger catalog, e.g. `crm.deal.stage_changed`. */
    event_key: string;
    module: ModuleKey;
    entity_type?: RecordEntityType | null;
    entity_kind?: string | null;
    entity_id?: string | null;
    payload?: Record<string, unknown>;
    changes?: Record<string, unknown> | null;
    /** When set, also writes an ActivityEvent (14 activity feed). */
    activity?: {
        summary: string;
        entity_label?: string | null;
        project_id?: string | null;
        company_id?: string | null;
        branch_id?: string | null;
        customer_visible?: boolean;
    };
    dedupe_key?: string | null;
}

export interface PublishedEvent extends PublishEventInput {
    id: string;
    organization_id: string;
    actor_membership_id: string | null;
    actor_type: OrgContext['actor_type'];
}
