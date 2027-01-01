import { ChecklistRunRecordType } from '../dto/checklist.dto';

/** The record a run is about, as returned to clients. `label` is null when the reader cannot read that record type. */
export type ChecklistRunRecord = { entity_type: ChecklistRunRecordType; entity_id: string; label: string | null };
