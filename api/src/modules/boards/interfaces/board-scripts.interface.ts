import { ScriptRunOutcome } from '../engine/interfaces/script-runner.interface';

export interface ScriptRunResponse {
    ok: boolean;
    logs: string[];
    result: unknown;
    /** Layers created, changed or deleted (0 when the run failed: a failed run changes nothing). */
    changed_nodes: number;
    changed: { created: number; updated: number; deleted: number; ids: string[] };
    duration_ms: number;
    error: ScriptRunOutcome['error'];
}
