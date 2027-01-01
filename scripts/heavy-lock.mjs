#!/usr/bin/env node
/**
 * Runs one memory-heavy command at a time on this machine (whole-program tsc, OpenAPI generation), so parallel agents
 * queue instead of each taking 4–11 GB of RAM at once.
 *
 *   node scripts/heavy-lock.mjs <label> -- <command> [args...]
 *
 * The lock is the directory `.typecheck.lock/` at the repo root (same one the old typecheck.sh used), holding owner.json
 * with the pid. A lock whose owner process is gone is stale and is taken over; a live one is waited for, however long.
 * The command's exit code is passed through. Use it through the npm scripts: `npm run typecheck` in api/ or app/,
 * `npm run openapi:generate` in api/.
 *
 * Shared runs: callers waiting for the same command (same folder, same arguments) share one run. The command reads the
 * files as they are when it starts, so a run that started after you joined the queue already covers your changes: you
 * get its output and exit code instead of running it again. A run that started before you joined is not used; you wait
 * for the next one. Results are kept in the system temp folder (never in the repo).
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCK = join(ROOT, '.typecheck.lock');
const OWNER = join(LOCK, 'owner.json');

const sep = process.argv.indexOf('--');
const label = process.argv[2] && process.argv[2] !== '--' ? process.argv[2] : 'heavy';
const cmd = sep > 0 ? process.argv.slice(sep + 1) : [];
if (!cmd.length) {
    console.error('usage: node scripts/heavy-lock.mjs <label> -- <command> [args...]');
    process.exit(2);
}

/** Same command in the same folder of this checkout: those runs are interchangeable. */
const KEY = createHash('sha1').update(JSON.stringify([ROOT, process.cwd(), cmd])).digest('hex').slice(0, 16);
const RESULTS = join(tmpdir(), 'heavy-lock-results');
const RESULT = join(RESULTS, `${KEY}.json`);
/** Output kept for sharing; a longer one is cut at the end (the summary lines of tsc come last). */
const MAX_OUTPUT = 4 * 1024 * 1024;

const joined = Date.now();

const alive = (pid) => {
    try {
        process.kill(pid, 0);
        return true;
    } catch (e) {
        return e.code === 'EPERM';
    }
};

/** Owner of the current lock, or null when the lock is stale (owner gone, or never written within 2 minutes). */
function liveOwner() {
    try {
        const o = JSON.parse(readFileSync(OWNER, 'utf8'));
        return alive(o.pid) ? o : null;
    } catch {
        try {
            return Date.now() - statSync(LOCK).mtimeMs < 120_000 ? { label: 'unknown', pid: 0, started: null } : null;
        } catch {
            return null;
        }
    }
}

/** The last finished run of this command, if it started after we joined the queue (so it saw our changes). */
function sharedResult() {
    try {
        const r = JSON.parse(readFileSync(RESULT, 'utf8'));
        return r.started_ms >= joined ? r : null;
    } catch {
        return null;
    }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Waits for the lock. Returns null once we hold it, or a shared result to use instead of running. */
async function acquire() {
    let lastNote = 0;
    for (;;) {
        const shared = sharedResult();
        if (shared) return shared;
        try {
            mkdirSync(LOCK);
            writeFileSync(OWNER, JSON.stringify({ pid: process.pid, label, key: KEY, cwd: process.cwd(), started: new Date().toISOString() }));
            return null;
        } catch (e) {
            if (e.code !== 'EEXIST') throw e;
        }
        const owner = liveOwner();
        if (!owner) {
            rmSync(LOCK, { recursive: true, force: true });
            continue;
        }
        const waited = Math.round((Date.now() - joined) / 1000);
        if (waited - lastNote >= 30 || lastNote === 0) {
            const same = owner.key === KEY ? ' (same command: its result is used only if it started after you joined)' : '';
            console.error(`[heavy-lock] waiting for "${owner.label}" (pid ${owner.pid}${owner.started ? `, since ${owner.started}` : ''})${same} — ${waited}s`);
            lastNote = waited || 1;
        }
        await sleep(3000);
    }
}

let released = false;
function release() {
    if (released) return;
    released = true;
    try {
        const o = JSON.parse(readFileSync(OWNER, 'utf8'));
        if (o.pid === process.pid) rmSync(LOCK, { recursive: true, force: true });
    } catch {
        /* already gone */
    }
}

const shared = await acquire();
if (shared) {
    console.error(`[heavy-lock] "${label}": using the run started at ${new Date(shared.started_ms).toISOString()} by pid ${shared.pid}, which began after you joined and so checked your changes.`);
    process.stdout.write(shared.output);
    process.exit(shared.code);
}

const started = Date.now();
const chunks = [];
let size = 0;
const keep = (buf) => {
    chunks.push(buf);
    size += buf.length;
    while (size > MAX_OUTPUT && chunks.length > 1) size -= chunks.shift().length;
};

/** Saves the result for callers of the same command that joined before this run started. Written before the lock is freed. */
function saveResult(code) {
    try {
        mkdirSync(RESULTS, { recursive: true });
        const tmp = `${RESULT}.${process.pid}.tmp`;
        writeFileSync(tmp, JSON.stringify({ started_ms: started, finished_ms: Date.now(), pid: process.pid, label, code, output: Buffer.concat(chunks).toString('utf8') }));
        renameSync(tmp, RESULT);
    } catch {
        /* sharing is best effort: waiters then run the command themselves */
    }
}

// Windows needs a shell to find `tsc` / `npx` (.cmd shims); then the arguments must be quoted into one command line.
const quote = (a) => (/^[\w./:=@+,-]+$/.test(a) ? a : `"${a.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`);
const stdio = ['inherit', 'pipe', 'pipe'];
const child =
    process.platform === 'win32'
        ? spawn(cmd.map(quote).join(' '), { stdio, shell: true })
        : spawn(cmd[0], cmd.slice(1), { stdio });
// Passed through as it comes, and kept for sharing (stdout and stderr in the order they arrive).
child.stdout.on('data', (b) => { process.stdout.write(b); keep(b); });
child.stderr.on('data', (b) => { process.stderr.write(b); keep(b); });
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => {
        child.kill(sig);
        release();
        process.exit(130);
    });
}
process.on('exit', release);
// 'close' (not 'exit'): all output has been read. A run ended by a signal is not shared.
child.on('close', (code, signal) => {
    if (!signal && code !== null) saveResult(code);
    release();
    process.exit(code ?? (signal ? 1 : 0));
});
