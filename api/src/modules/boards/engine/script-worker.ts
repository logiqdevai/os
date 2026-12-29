/**
 * 21 §8, §24, §28 — the isolated worker that runs one Figma Plugin API script (a user script or an organization plugin).
 *
 * Runs in its own `worker_threads` isolate, started by `BoardScriptRunner` with an empty environment (no platform
 * credentials), V8 heap limits and a wall-clock timeout that terminates the thread. The worker owns a whole headless
 * engine session: it loads the board's current Yjs state (sent as bytes), runs the script against a Figma Plugin API
 * over that scene, and posts back the Yjs update the script produced. The main thread applies that update through the
 * normal document path (stored, broadcast live) — the worker never touches the database or the network.
 *
 * Inside, the script runs in a `node:vm` context that only has `figma`, `console`, `inputs`, `selection` and a capped
 * `setTimeout` / `clearTimeout`. Code generation from strings is off in the context and the worker realm's Function
 * constructors are replaced before the script starts, so the usual `figma.constructor.constructor('return process')()`
 * escape fails; `process.binding`, `dlopen`, `fetch` and friends are removed from the worker as a second layer.
 *
 * Only relative imports here: the compiled file is started directly by `new Worker(path)`.
 */
import { parentPort } from 'node:worker_threads';
import * as vm from 'node:vm';
import { inspect } from 'node:util';
import { HeadlessBoardEngine } from './headless-board-engine';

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

export const SCRIPT_FILENAME = 'board-script.js';

/** REPL-style: the last bare expression is the script's result (as OpenPencil's own eval tool does). */
function wrapCode(code: string, acorn: any): string {
    const trimmed = code.replace(/\s+$/, '');
    let body: any[] = [];
    try {
        body = acorn.parse(trimmed, { ecmaVersion: 'latest', sourceType: 'script', allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true }).body;
    } catch (error) {
        const e = error as Error & { loc?: { line: number; column: number } };
        const err = new SyntaxError(e.message.replace(/\s*\(\d+:\d+\)$/, '')) as SyntaxError & { line?: number; column?: number };
        err.line = e.loc?.line;
        err.column = e.loc ? e.loc.column + 1 : undefined;
        throw err;
    }
    let src = trimmed;
    const last = body[body.length - 1];
    if (last?.type === 'ExpressionStatement') {
        src = `${trimmed.slice(0, last.start)}return (${trimmed.slice(last.start, last.end).replace(/;\s*$/, '')});${trimmed.slice(last.end)}`;
    }
    // Same line numbers as the user's code: the wrapper's header sits on line 0 (lineOffset -1).
    return `(async () => {\n${src}\n})()`;
}

/** Line / column of the script frame in an error's stack. */
function scriptPosition(error: unknown): { line: number | null; column: number | null } {
    const e = error as { line?: number; column?: number; stack?: unknown };
    if (typeof e?.line === 'number') return { line: e.line, column: e.column ?? null };
    const stack = typeof e?.stack === 'string' ? e.stack : '';
    const match = stack.match(new RegExp(`${SCRIPT_FILENAME.replace('.', '\\.')}:(\\d+)(?::(\\d+))?`));
    return match ? { line: Number(match[1]), column: match[2] ? Number(match[2]) : null } : { line: null, column: null };
}

function errorText(error: unknown): { name: string; message: string } {
    try {
        if (error && typeof error === 'object' && 'message' in error) {
            return { name: String((error as Error).name ?? 'Error').slice(0, 60), message: String((error as Error).message).slice(0, 2000) };
        }
        return { name: 'Error', message: String(error).slice(0, 2000) };
    } catch {
        return { name: 'Error', message: 'The script threw a value that has no message' };
    }
}

/** Remove what a script could use to leave the sandbox, in the worker's own realm (defense in depth). */
function lockDownWorkerRealm() {
    const g = globalThis as any;
    for (const name of ['fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest', 'Request', 'Response', 'Headers', 'FormData', 'navigator']) {
        try { delete g[name]; } catch { /* not configurable */ }
    }
    const proc = process as any;
    for (const name of ['binding', '_linkedBinding', 'dlopen', 'mainModule', 'chdir', 'kill', 'abort', 'setuid', 'setgid', 'setgroups', 'initgroups']) {
        try { Object.defineProperty(proc, name, { value: undefined, writable: false, configurable: false }); } catch { /* ignore */ }
    }
    // A script that changed the stack-trace hook could read raw frames.
    try { Object.defineProperty(Error, 'prepareStackTrace', { get: () => undefined, set: () => undefined, configurable: false }); } catch { /* ignore */ }
}

/** Replace the worker realm's Function constructors (reachable from any outer object's `.constructor.constructor`). */
function blockCodeGeneration() {
    const blocked = function () { throw new EvalError('Code generation is not allowed in board scripts'); };
    const ctors = [
        Function,
        Object.getPrototypeOf(async function () { /* */ }).constructor,
        Object.getPrototypeOf(function* () { /* */ }).constructor,
        Object.getPrototypeOf(async function* () { /* */ }).constructor,
    ];
    for (const ctor of ctors) {
        try { Object.defineProperty(ctor.prototype, 'constructor', { value: blocked, writable: false, configurable: false }); } catch { /* ignore */ }
    }
    Object.defineProperty(blocked, 'prototype', { value: Object.freeze(Object.create(null)), writable: false });
}

const post = (msg: ScriptWorkerMessage, transfer?: ArrayBuffer[]) => parentPort!.postMessage(msg, transfer ?? []);

async function runJob(input: ScriptWorkerInput, engine: HeadlessBoardEngine, m: any, acorn: any) {

    let lines = 0;
    const log = (level: string, args: unknown[]) => {
        if (lines >= input.limits.logLines) return;
        lines++;
        let text: string;
        try {
            text = args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 3, breakLength: 120, maxArrayLength: 50, maxStringLength: 1000 }))).join(' ');
        } catch {
            text = '[unprintable value]';
        }
        const prefix = level === 'log' ? '' : `[${level}] `;
        post({ type: 'log', line: `${prefix}${text}`.slice(0, input.limits.logLineChars) });
        if (lines === input.limits.logLines) post({ type: 'log', line: `… more output was cut (limit ${input.limits.logLines} lines)` });
    };
    // Engine warnings stay out of the script's output; only `figma.notify` messages are shown.
    console.warn = (...args: unknown[]) => {
        if (typeof args[0] === 'string' && args[0].startsWith('[figma.notify]')) log('notify', [args[0].slice(15)]);
    };


    const { result, update } = await engine.session(input.state, async (s) => {
        const noNetwork = async () => { throw new Error('Network access is not available in board scripts'); };
        const figma = new m.figmaApi.FigmaAPI(s.editor.graph, { fetch: noNetwork });
        if (input.page) {
            const page = figma.getNodeById(input.page);
            if (!page || page.type !== 'PAGE') throw Object.assign(new Error(`Page ${input.page} not found on this board`), { name: 'PageNotFound' });
            await figma.setCurrentPageAsync(page);
        }
        if (input.selection?.length) {
            const nodes = input.selection.map((id) => figma.getNodeById(id)).filter((n: any) => n && n.type !== 'PAGE' && n.type !== 'DOCUMENT');
            try { (figma.currentPage as any).selection = nodes; } catch { /* selection is a convenience */ }
        }

        const changed = { created: new Set<string>(), updated: new Set<string>(), deleted: new Set<string>() };
        const unbind = s.graph.onNodeEvents({
            created: (node: any) => changed.created.add(node.id),
            updated: (id: string) => changed.updated.add(id),
            deleted: (id: string) => changed.deleted.add(id),
            reparented: (id: string) => changed.updated.add(id),
            reordered: (id: string) => changed.updated.add(id),
        });

        // The context: only what a plugin script needs. Plain data is rebuilt inside the context (no outer objects).
        const pending = new Map<number, NodeJS.Timeout>();
        let timerSeq = 0;
        const sandbox: Record<string, unknown> = Object.create(null);
        const context = vm.createContext(sandbox, { name: 'board-script', codeGeneration: { strings: false, wasm: false } });
        const fromJson = vm.runInContext('(s) => JSON.parse(s)', context) as (s: string) => unknown;
        const consoleObj = fromJson('{}') as Record<string, unknown>;
        for (const level of ['log', 'info', 'warn', 'error', 'debug']) consoleObj[level] = (...args: unknown[]) => log(level, args);
        sandbox.console = consoleObj;
        sandbox.figma = figma;
        sandbox.inputs = fromJson(JSON.stringify(input.inputs ?? {}));
        sandbox.selection = fromJson(JSON.stringify(input.selection ?? []));
        sandbox.setTimeout = (fn: unknown, ms?: unknown) => {
            if (typeof fn !== 'function') throw new TypeError('setTimeout needs a function');
            if (pending.size >= 100) throw new Error('Too many timers (limit 100)');
            const id = ++timerSeq;
            const delay = Math.min(Math.max(Number(ms) || 0, 0), 5_000);
            pending.set(id, setTimeout(() => { pending.delete(id); (fn as () => void)(); }, delay));
            return id;
        };
        sandbox.clearTimeout = (id: unknown) => {
            const t = pending.get(Number(id));
            if (t) { clearTimeout(t); pending.delete(Number(id)); }
        };

        const wrapped = wrapCode(input.code, acorn);
        const script = new vm.Script(wrapped, { filename: SCRIPT_FILENAME, lineOffset: -1 });
        blockCodeGeneration();
        post({ type: 'started' });
        let value: unknown;
        try {
            value = await script.runInContext(context, { timeout: input.limits.syncTimeoutMs, breakOnSigint: false });
        } finally {
            for (const t of pending.values()) clearTimeout(t);
            pending.clear();
            unbind();
        }
        // Printing the result runs script code too (toJSON); keep it inside the guarded region.
        let json: string | undefined;
        try {
            json = value === undefined ? undefined : JSON.stringify(value);
        } catch (error) {
            throw new Error(`The script's result is not JSON-serializable: ${errorText(error).message}`);
        }
        const out = json === undefined ? null : json.length > input.limits.resultBytes ? { truncated: true, preview: json.slice(0, 2000), bytes: json.length } : JSON.parse(json);
        for (const id of changed.created) changed.updated.delete(id);
        const ids = [...new Set([...changed.created, ...changed.updated, ...changed.deleted])];
        return { out, changed: { created: changed.created.size, updated: changed.updated.size, deleted: changed.deleted.size, ids: ids.slice(0, 500) } };
    });
    const bytes = update ? new Uint8Array(update) : null;
    post({ type: 'done', ok: true, result: result.out, update: bytes, changed: result.changed }, bytes ? [bytes.buffer as ArrayBuffer] : []);
}

function reportFailure(error: unknown) {
    const { name, message } = errorText(error);
    const timedOut = /Script execution timed out/.test(message);
    post({
        type: 'done', ok: false,
        error: { name: timedOut ? 'TimeoutError' : name, message: timedOut ? 'The script ran longer than the time limit and was stopped' : message, ...scriptPosition(error) },
    });
}

/**
 * Single-use worker: it boots (locks the realm down, loads the engine — the slow part), says `ready`, runs exactly one
 * job and is then terminated by the runner. The runner may start the next worker ahead of time so a run does not wait
 * for the engine to load; a worker never runs a second script (a script could have changed the worker realm).
 */
async function boot() {
    lockDownWorkerRealm();
    console.log = console.info = console.debug = console.error = console.warn = () => undefined;
    const acorn = require('acorn');
    const engine = new HeadlessBoardEngine();
    const m = await engine.load();
    parentPort!.once('message', (job: ScriptWorkerInput) => {
        runJob(job, engine, m, acorn).catch(reportFailure);
    });
    post({ type: 'ready' });
}

if (parentPort) boot().catch(reportFailure);
