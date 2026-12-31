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
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function acquire() {
    const t0 = Date.now();
    let lastNote = 0;
    for (;;) {
        try {
            mkdirSync(LOCK);
            writeFileSync(OWNER, JSON.stringify({ pid: process.pid, label, cwd: process.cwd(), started: new Date().toISOString() }));
            return;
        } catch (e) {
            if (e.code !== 'EEXIST') throw e;
        }
        const owner = liveOwner();
        if (!owner) {
            rmSync(LOCK, { recursive: true, force: true });
            continue;
        }
        const waited = Math.round((Date.now() - t0) / 1000);
        if (waited - lastNote >= 30 || lastNote === 0) {
            console.error(`[heavy-lock] waiting for "${owner.label}" (pid ${owner.pid}${owner.started ? `, since ${owner.started}` : ''}) — ${waited}s`);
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

await acquire();
// Windows needs a shell to find `tsc` / `npx` (.cmd shims); then the arguments must be quoted into one command line.
const quote = (a) => (/^[\w./:=@+,-]+$/.test(a) ? a : `"${a.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`);
const child =
    process.platform === 'win32'
        ? spawn(cmd.map(quote).join(' '), { stdio: 'inherit', shell: true })
        : spawn(cmd[0], cmd.slice(1), { stdio: 'inherit' });
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => {
        child.kill(sig);
        release();
        process.exit(130);
    });
}
process.on('exit', release);
child.on('exit', (code, signal) => {
    release();
    process.exit(code ?? (signal ? 1 : 0));
});
