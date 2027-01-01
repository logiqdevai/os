import { AutomationTriggerKind, ModuleKey, RecordEntityType } from 'generated/prisma';

/** A field of the trigger payload that the rule builder offers for conditions and input templates. */
export interface CatalogField {
    path: string;
    label: string;
    type: 'string' | 'number' | 'boolean' | 'date' | 'id';
}

export interface TriggerCatalogEntry {
    /** Stable event key modules publish (`<module>.<entity>.<action>`). */
    key: string;
    module: ModuleKey;
    name: string;
    description: string;
    kind: AutomationTriggerKind;
    entity_type?: RecordEntityType;
    /** The rule author (or run-as principal) must hold this key to build a rule on the trigger (20 §10). */
    required_permission?: string;
    /** Payload fields (relative to `event.payload`) for the condition builder. */
    fields?: CatalogField[];
    sample_payload?: Record<string, unknown>;
    /** DATE_RELATIVE: label of the watched date ("due date"). */
    date_label?: string;
}
