import { ModuleKey } from 'generated/prisma';

export interface RuleSubject {
    organization_id: string;
    event_type_id: string;
    event_key: string;
    module: ModuleKey;
    entity_type?: string | null;
    entity_id?: string | null;
    actor_membership_id?: string | null;
}

export interface CoalesceUpdate {
    title: string;
    body?: string | null;
    link?: string | null;
}
