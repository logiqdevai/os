import { Worker } from 'node:worker_threads';

export interface ScriptRunError {
    name: string;
    message: string;
    line: number | null;
    column: number | null;
}

export interface ScriptRunOutcome {
    ok: boolean;
    logs: string[];
    result: unknown;
    /** Yjs update the script produced (null = no change, or the run failed — failed runs change nothing). */
    update: Uint8Array | null;
    changed: { created: number; updated: number; deleted: number; ids: string[] };
    duration_ms: number;
    error: ScriptRunError | null;
}

export interface WarmWorker {
    worker: Worker;
    /** Resolves when the engine is loaded in the worker; rejects when it failed or exited first. */
    ready: Promise<void>;
    /** Messages after `ready` (the runner attaches its handler when it takes the worker). */
    logs: string[];
}
