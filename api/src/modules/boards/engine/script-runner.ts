import { Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { ScriptWorkerInput, ScriptWorkerMessage } from './script-worker';

/** 21 §24 — limits of one script / plugin run. */
export const SCRIPT_LIMITS = {
    /** Wall clock from the script's first line; the worker thread is terminated when it is exceeded. */
    timeoutMs: 10_000,
    /** Loading the engine, then the board, in the worker (each, before the script starts). */
    startupTimeoutMs: 60_000,
    /** V8 old-generation heap of the worker. */
    heapMb: 256,
    logLines: 200,
    logLineChars: 2_000,
    /** JSON size of the returned value; larger results come back as a preview. */
    resultBytes: 256 * 1024,
    /** Script source size. */
    codeBytes: 200 * 1024,
    /** Workers running at once on this API instance; more runs wait. */
    concurrency: 2,
    queueLimit: 20,
} as const;

/** A pre-started worker is kept this long after the last run. */
const SPARE_IDLE_MS = 5 * 60_000;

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

export const codeHash = (code: string) => createHash('sha256').update(code).digest('hex');

/**
 * Runs Figma Plugin API scripts in an isolated `worker_threads` worker (see script-worker.ts): an empty environment, heap
 * limits, a wall-clock timeout that terminates the thread, no network, no database. The caller passes the board's
 * current state and gets back the Yjs update to apply through the normal document path.
 */
/** The error of a failed `done` message (the API compiles without strictNullChecks, so `ok` does not narrow). */
const failedOf = (msg: ScriptWorkerMessage) => (msg as Extract<ScriptWorkerMessage, { ok: false }>).error;

interface WarmWorker {
    worker: Worker;
    /** Resolves when the engine is loaded in the worker; rejects when it failed or exited first. */
    ready: Promise<void>;
    /** Messages after `ready` (the runner attaches its handler when it takes the worker). */
    logs: string[];
}

@Injectable()
export class BoardScriptRunner implements OnModuleDestroy {
    private readonly logger = new Logger(BoardScriptRunner.name);
    private running = 0;
    private readonly queue: (() => void)[] = [];
    /** One pre-started worker (engine loaded), so a run does not wait for the engine. Dropped after a quiet period. */
    private spare: WarmWorker | null = null;
    private spareTimer: NodeJS.Timeout | null = null;

    onModuleDestroy() {
        this.dropSpare();
    }

    private workerPath(): { file: string; execArgv: string[] } {
        const js = join(__dirname, 'script-worker.js');
        if (existsSync(js)) return { file: js, execArgv: [] };
        // ts-node / jest: run the TypeScript source through ts-node in the worker.
        return { file: join(__dirname, 'script-worker.ts'), execArgv: ['-r', 'ts-node/register/transpile-only'] };
    }

    private async slot(): Promise<() => void> {
        if (this.running >= SCRIPT_LIMITS.concurrency) {
            if (this.queue.length >= SCRIPT_LIMITS.queueLimit) {
                throw new ServiceUnavailableException({ message: 'Too many scripts are running right now. Try again in a moment.', code: 'board_script_busy' });
            }
            await new Promise<void>((resolve) => this.queue.push(resolve));
        }
        this.running++;
        return () => {
            this.running--;
            this.queue.shift()?.();
        };
    }

    /** Start a worker: empty environment (no platform credentials), heap limits, engine output dropped. */
    private start(): WarmWorker {
        const { file, execArgv } = this.workerPath();
        const worker = new Worker(file, {
            execArgv,
            env: {},
            stdout: true,
            stderr: true,
            resourceLimits: { maxOldGenerationSizeMb: SCRIPT_LIMITS.heapMb, maxYoungGenerationSizeMb: 32, codeRangeSizeMb: 64, stackSizeMb: 4 },
        });
        worker.stdout?.resume();
        worker.stderr?.resume();
        worker.unref();
        const ready = new Promise<void>((resolve, reject) => {
            const onMessage = (msg: ScriptWorkerMessage) => {
                if (msg.type === 'ready') { cleanup(); resolve(); }
                else if (msg.type === 'done' && !msg.ok) { cleanup(); reject(new Error(failedOf(msg).message)); }
            };
            const onError = (error: Error) => { cleanup(); reject(error); };
            const onExit = (code: number) => { cleanup(); reject(new Error(`The script worker stopped while starting (exit code ${code})`)); };
            const cleanup = () => { worker.off('message', onMessage); worker.off('error', onError); worker.off('exit', onExit); };
            worker.on('message', onMessage);
            worker.on('error', onError);
            worker.on('exit', onExit);
        });
        ready.catch(() => undefined);
        return { worker, ready, logs: [] };
    }

    private dropSpare() {
        if (this.spareTimer) clearTimeout(this.spareTimer);
        this.spareTimer = null;
        if (this.spare) void this.spare.worker.terminate().catch(() => undefined);
        this.spare = null;
    }

    /** Keep one warm worker for the next run; it is terminated after SPARE_IDLE_MS without runs. */
    private refillSpare() {
        if (this.spare) return;
        this.spare = this.start();
        const own = this.spare;
        own.ready.catch(() => { if (this.spare === own) this.spare = null; });
        if (this.spareTimer) clearTimeout(this.spareTimer);
        this.spareTimer = setTimeout(() => this.dropSpare(), SPARE_IDLE_MS);
        this.spareTimer.unref?.();
    }

    private take(): WarmWorker {
        const w = this.spare ?? this.start();
        this.spare = null;
        return w;
    }

    async run(input: { state: Uint8Array; code: string; page?: string | null; inputs?: Record<string, unknown> | null; selection?: string[] | null }): Promise<ScriptRunOutcome> {
        const release = await this.slot();
        try {
            const warm = this.take();
            this.refillSpare();
            return await this.execute(warm, input);
        } finally {
            release();
        }
    }

    private async execute(warm: WarmWorker, input: { state: Uint8Array; code: string; page?: string | null; inputs?: Record<string, unknown> | null; selection?: string[] | null }): Promise<ScriptRunOutcome> {
        const { worker } = warm;
        const logs: string[] = [];
        const started = Date.now();
        const empty = { created: 0, updated: 0, deleted: 0, ids: [] as string[] };
        const failure = (name: string, message: string, line: number | null = null, column: number | null = null): ScriptRunOutcome =>
            ({ ok: false, result: null, update: null, changed: empty, logs, duration_ms: Date.now() - started, error: { name, message, line, column } });

        // Wait for the engine (only when no warm worker was ready).
        let bootTimer: NodeJS.Timeout | undefined;
        try {
            await Promise.race([
                warm.ready,
                new Promise<never>((_, reject) => { bootTimer = setTimeout(() => reject(new Error('The board could not be loaded for the script in time')), SCRIPT_LIMITS.startupTimeoutMs); }),
            ]);
        } catch (error) {
            void worker.terminate().catch(() => undefined);
            return failure('TimeoutError', (error as Error).message);
        } finally {
            clearTimeout(bootTimer);
        }

        const state = new Uint8Array(input.state); // own copy: its buffer is transferred to the worker
        const job: ScriptWorkerInput = {
            state, code: input.code, page: input.page ?? null, inputs: input.inputs ?? null, selection: input.selection ?? null,
            limits: { logLines: SCRIPT_LIMITS.logLines, logLineChars: SCRIPT_LIMITS.logLineChars, resultBytes: SCRIPT_LIMITS.resultBytes, syncTimeoutMs: SCRIPT_LIMITS.timeoutMs },
        };
        let scriptStart = 0;

        return new Promise<ScriptRunOutcome>((resolve) => {
            let settled = false;
            let timer: NodeJS.Timeout | undefined;
            const finish = (outcome: ScriptRunOutcome) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                void worker.terminate().catch(() => undefined);
                resolve({ ...outcome, duration_ms: Date.now() - (scriptStart || started) });
            };
            // Loading the board state (before the script's first line) has its own cap.
            timer = setTimeout(() => finish(failure('TimeoutError', 'The board could not be loaded for the script in time')), SCRIPT_LIMITS.startupTimeoutMs);

            worker.on('message', (msg: ScriptWorkerMessage) => {
                if (msg.type === 'started') {
                    scriptStart = Date.now();
                    clearTimeout(timer);
                    timer = setTimeout(() => finish(failure('TimeoutError', `The script ran longer than ${SCRIPT_LIMITS.timeoutMs / 1000} s and was stopped`)), SCRIPT_LIMITS.timeoutMs);
                } else if (msg.type === 'log') {
                    if (logs.length <= SCRIPT_LIMITS.logLines) logs.push(msg.line);
                } else if (msg.type === 'done') {
                    if (msg.ok) finish({ ok: true, result: msg.result ?? null, update: msg.update && msg.update.length ? new Uint8Array(msg.update) : null, changed: msg.changed, logs, duration_ms: 0, error: null });
                    else {
                        const e = failedOf(msg);
                        finish(failure(e.name, e.message, e.line, e.column));
                    }
                }
            });
            worker.on('error', (error: Error & { code?: string }) => {
                if (error.code === 'ERR_WORKER_OUT_OF_MEMORY') finish(failure('MemoryError', `The script used more than ${SCRIPT_LIMITS.heapMb} MB of memory and was stopped`));
                else {
                    this.logger.warn(`script worker error: ${error.message}`);
                    finish(failure(error.name || 'Error', error.message.slice(0, 2000)));
                }
            });
            worker.on('exit', (code) => finish(failure('Error', `The script worker stopped unexpectedly (exit code ${code})`)));
            worker.postMessage(job, [state.buffer as ArrayBuffer]);
        });
    }
}
