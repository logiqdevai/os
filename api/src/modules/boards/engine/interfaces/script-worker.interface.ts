export interface ScriptWorkerInput {
    state: Uint8Array;
    code: string;
    page?: string | null;
    inputs?: Record<string, unknown> | null;
    selection?: string[] | null;
    limits: { logLines: number; logLineChars: number; resultBytes: number; syncTimeoutMs: number };
}

export type ScriptWorkerMessage =
    | { type: 'ready' }
    | { type: 'started' }
    | { type: 'log'; line: string }
    | { type: 'done'; ok: true; result: unknown; update: Uint8Array | null; changed: { created: number; updated: number; deleted: number; ids: string[] } }
    | { type: 'done'; ok: false; error: { name: string; message: string; line: number | null; column: number | null } };
