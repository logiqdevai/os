import { AsyncLocalStorage } from 'async_hooks';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { checkOutboundUrl } from '@/shared/utils/safe-url/safe-url';
import { ConditionGroup, ConditionNode, ConditionPredicate } from './rule-definition.types';

// -------------------------------------------------------------------------------------------------
// Loop protection: actions run inside this async context, so events they publish (EventsService emits the
// bus event in the same async chain) can be linked back to the run that caused them (20 §6).
// -------------------------------------------------------------------------------------------------
export interface AutomationRunContext {
    run_id: string;
    rule_id: string;
    trigger_depth: number;
}
export const automationRunStorage = new AsyncLocalStorage<AutomationRunContext>();

// -------------------------------------------------------------------------------------------------
// Paths and templates
// -------------------------------------------------------------------------------------------------
export function getPath(source: unknown, path: string): unknown {
    if (!path) return undefined;
    let cur: unknown = source;
    for (const part of path.split('.')) {
        if (cur === null || cur === undefined) return undefined;
        if (Array.isArray(cur) && /^\d+$/.test(part)) cur = cur[Number(part)];
        else if (typeof cur === 'object') cur = (cur as Record<string, unknown>)[part];
        else return undefined;
    }
    return cur;
}

/** `{{ path | filter | filter:arg }}` — the path may be `now`; filters transform the value (see TEMPLATE_FILTERS). */
const EXPR = String.raw`\{\{\s*([\w.]+)((?:\s*\|\s*\w+(?::(?:"[^"]*"|'[^']*'|[^|}]*))?)*)\s*\}\}`;
const WHOLE = new RegExp(`^${EXPR}$`);
const ANY = new RegExp(EXPR, 'g');

const toNum = (v: unknown) => (typeof v === 'number' ? v : Number(String(v ?? '').trim()));
const toDate = (v: unknown) => (v instanceof Date ? v : new Date(String(v ?? '')));
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const unquote = (a: string) => a.trim().replace(/^["'](.*)["']$/, '$1');

/**
 * 20 §4 — template filters of the Set / Transform block and every input. Unknown filters leave the value unchanged.
 * Examples: `{{event.payload.name | upper}}`, `{{steps.list.output.data | pluck:id | join:", "}}`, `{{now | add_days:3 | date}}`.
 */
export const TEMPLATE_FILTERS: Record<string, { help: string; fn: (v: unknown, arg?: string) => unknown }> = {
    upper: { help: 'UPPER CASE', fn: (v) => String(v ?? '').toUpperCase() },
    lower: { help: 'lower case', fn: (v) => String(v ?? '').toLowerCase() },
    trim: { help: 'remove surrounding spaces', fn: (v) => String(v ?? '').trim() },
    default: { help: 'value when empty, e.g. default:"n/a"', fn: (v, a) => (v === undefined || v === null || v === '' ? unquote(a ?? '') : v) },
    json: { help: 'JSON text', fn: (v) => JSON.stringify(v ?? null) },
    number: { help: 'convert to a number', fn: (v) => toNum(v) },
    round: { help: 'round, e.g. round:2', fn: (v, a) => { const d = Number(a ?? 0) || 0; return Math.round(toNum(v) * 10 ** d) / 10 ** d; } },
    add: { help: 'add a number, e.g. add:10', fn: (v, a) => toNum(v) + toNum(a) },
    multiply: { help: 'multiply, e.g. multiply:1.24', fn: (v, a) => toNum(v) * toNum(a) },
    length: { help: 'number of items or characters', fn: (v) => (Array.isArray(v) ? v.length : typeof v === 'string' ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0) },
    first: { help: 'first item', fn: (v) => list(v)[0] },
    last: { help: 'last item', fn: (v) => { const l = list(v); return l[l.length - 1]; } },
    pluck: { help: 'field of every item, e.g. pluck:id', fn: (v, a) => list(v).map((x) => getPath(x, unquote(a ?? ''))) },
    join: { help: 'join items, e.g. join:", "', fn: (v, a) => list(v).map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x ?? ''))).join(a === undefined ? ', ' : unquote(a)) },
    sum: { help: 'sum of numbers', fn: (v) => list(v).reduce<number>((s, x) => s + (toNum(x) || 0), 0) },
    split: { help: 'split text, e.g. split:","', fn: (v, a) => String(v ?? '').split(a === undefined ? ',' : unquote(a)).map((x) => x.trim()).filter(Boolean) },
    slice: { help: 'first N items or characters, e.g. slice:5', fn: (v, a) => (Array.isArray(v) ? v.slice(0, Number(a) || 0) : String(v ?? '').slice(0, Number(a) || 0)) },
    date: { help: 'YYYY-MM-DD', fn: (v) => { const d = toDate(v); return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10); } },
    datetime: { help: 'ISO date and time', fn: (v) => { const d = toDate(v); return Number.isNaN(d.getTime()) ? '' : d.toISOString(); } },
    add_days: { help: 'shift a date, e.g. add_days:-3', fn: (v, a) => { const d = toDate(v); return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() + toNum(a) * 86_400_000).toISOString(); } },
    add_hours: { help: 'shift a date, e.g. add_hours:2', fn: (v, a) => { const d = toDate(v); return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() + toNum(a) * 3_600_000).toISOString(); } },
    days_until: { help: 'whole days from now until the date', fn: (v) => { const d = toDate(v); return Number.isNaN(d.getTime()) ? null : Math.ceil((d.getTime() - Date.now()) / 86_400_000); } },
    replace: { help: 'replace text, e.g. replace:"a"="b"', fn: (v, a) => { const [from, to] = (a ?? '').split('=').map(unquote); return from ? String(v ?? '').split(from).join(to ?? '') : v; } },
    truncate: { help: 'shorten text, e.g. truncate:100', fn: (v, a) => { const s = String(v ?? ''); const n = Number(a) || 100; return s.length > n ? `${s.slice(0, n)}…` : s; } },
};

function applyFilters(value: unknown, filters: string) {
    if (!filters.trim()) return value;
    let v = value;
    for (const raw of filters.split(/\|(?=(?:[^"']|"[^"]*"|'[^']*')*$)/).map((f) => f.trim()).filter(Boolean)) {
        const idx = raw.indexOf(':');
        const name = idx === -1 ? raw : raw.slice(0, idx);
        const arg = idx === -1 ? undefined : raw.slice(idx + 1);
        const f = TEMPLATE_FILTERS[name.trim()];
        if (f) v = f.fn(v, arg);
    }
    return v;
}

const lookup = (scope: unknown, path: string) => (path === 'now' ? new Date().toISOString() : getPath(scope, path));

/**
 * Resolve `{{event.payload.name}}` style templates (with `| filters`) in strings, arrays and objects. A string that is
 * exactly one placeholder keeps the value's type (number, object, array); embedded placeholders are stringified.
 */
export function resolveTemplates<T>(value: T, scope: unknown): T {
    if (typeof value === 'string') {
        const whole = value.match(WHOLE);
        if (whole) return applyFilters(lookup(scope, whole[1]), whole[2] ?? '') as T;
        return value.replace(ANY, (_, p: string, filters: string) => {
            const v = applyFilters(lookup(scope, p), filters ?? '');
            if (v === undefined || v === null) return '';
            return typeof v === 'object' ? JSON.stringify(v) : String(v);
        }) as T;
    }
    if (Array.isArray(value)) return value.map((v) => resolveTemplates(v, scope)) as T;
    if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = resolveTemplates(v, scope);
        return out as T;
    }
    return value;
}

// -------------------------------------------------------------------------------------------------
// Conditions (20 §2)
// -------------------------------------------------------------------------------------------------
export interface ConditionResult {
    path: string;
    operator: string;
    expected: unknown;
    actual: unknown;
    passed: boolean;
}

const isGroup = (n: ConditionNode): n is ConditionGroup => !!n && typeof n === 'object' && ('all' in n || 'any' in n || 'not' in n) && !('operator' in n);

const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : NaN);
const cmp = (a: unknown, b: unknown) => {
    const na = num(a);
    const nb = num(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
    const da = Date.parse(String(a));
    const db = Date.parse(String(b));
    if (!Number.isNaN(da) && !Number.isNaN(db)) return da - db;
    return String(a ?? '').localeCompare(String(b ?? ''));
};
const looseEq = (a: unknown, b: unknown) => {
    if (a === b) return true;
    if (a === null || a === undefined || b === null || b === undefined) return false;
    if (typeof a === 'object' || typeof b === 'object') return JSON.stringify(a) === JSON.stringify(b);
    return String(a).toLowerCase() === String(b).toLowerCase();
};
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : v === undefined || v === null ? [] : [v]);

function evalPredicate(p: ConditionPredicate, scope: Record<string, unknown>): ConditionResult {
    const actual = getPath(scope, p.path);
    const expected = p.value;
    let passed = false;
    switch (p.operator) {
        case 'eq': passed = looseEq(actual, expected); break;
        case 'neq': passed = !looseEq(actual, expected); break;
        case 'gt': passed = actual !== undefined && actual !== null && cmp(actual, expected) > 0; break;
        case 'gte': passed = actual !== undefined && actual !== null && cmp(actual, expected) >= 0; break;
        case 'lt': passed = actual !== undefined && actual !== null && cmp(actual, expected) < 0; break;
        case 'lte': passed = actual !== undefined && actual !== null && cmp(actual, expected) <= 0; break;
        case 'contains':
            passed = Array.isArray(actual) ? actual.some((a) => looseEq(a, expected)) : String(actual ?? '').toLowerCase().includes(String(expected ?? '').toLowerCase());
            break;
        case 'not_contains':
            passed = Array.isArray(actual) ? !actual.some((a) => looseEq(a, expected)) : !String(actual ?? '').toLowerCase().includes(String(expected ?? '').toLowerCase());
            break;
        case 'starts_with': passed = String(actual ?? '').toLowerCase().startsWith(String(expected ?? '').toLowerCase()); break;
        case 'ends_with': passed = String(actual ?? '').toLowerCase().endsWith(String(expected ?? '').toLowerCase()); break;
        case 'in': passed = asList(expected).some((e) => looseEq(actual, e)); break;
        case 'not_in': passed = !asList(expected).some((e) => looseEq(actual, e)); break;
        case 'exists': passed = actual !== undefined && actual !== null && actual !== ''; break;
        case 'not_exists': passed = actual === undefined || actual === null || actual === ''; break;
        case 'changed': {
            // `path` names a field; true when the event's changes include it.
            const field = p.path.split('.').pop() as string;
            const changes = getPath(scope, 'event.changes') as Record<string, unknown> | null;
            passed = !!changes && Object.prototype.hasOwnProperty.call(changes, field);
            break;
        }
        default: passed = false;
    }
    return { path: p.path, operator: p.operator, expected, actual: truncate(actual), passed };
}

function truncate(v: unknown) {
    if (typeof v === 'string' && v.length > 300) return `${v.slice(0, 300)}…`;
    return v;
}

/** Evaluate a condition tree; an empty or missing tree passes. Returns the flat list of predicate results. */
export function evaluateConditions(group: ConditionGroup | null | undefined, scope: Record<string, unknown>): { passed: boolean; results: ConditionResult[] } {
    const results: ConditionResult[] = [];
    const walk = (node: ConditionNode): boolean => {
        if (isGroup(node)) {
            const all = node.all ?? [];
            const any = node.any ?? [];
            const not = node.not ?? [];
            const allOk = all.map(walk).every(Boolean);
            const anyOk = any.length ? any.map(walk).some(Boolean) : true;
            const notOk = not.map(walk).every((r) => !r);
            return allOk && anyOk && notOk;
        }
        const r = evalPredicate(node as ConditionPredicate, scope);
        results.push(r);
        return r.passed;
    };
    if (!group) return { passed: true, results };
    return { passed: walk(group), results };
}

// -------------------------------------------------------------------------------------------------
// Webhook helpers
// -------------------------------------------------------------------------------------------------
export const newSecret = (prefix: string) => `${prefix}_${randomBytes(24).toString('base64url')}`;

/** `t=<unix>,v1=<hex hmac-sha256 of "<t>.<body>">` (Stripe-style, replay-resistant). */
/**
 * Outbound signature header `t=<ts>,v1=<hex>`. With several secrets (the current one first, then the previous one
 * during its rotation grace period) every secret adds its own `v1=`, so a receiver that still verifies with the old
 * secret keeps accepting deliveries until it is updated.
 */
export function signPayload(secret: string | string[], body: string, timestamp = Math.floor(Date.now() / 1000)) {
    const sigs = (Array.isArray(secret) ? secret : [secret]).map((s) => `v1=${createHmac('sha256', s).update(`${timestamp}.${body}`).digest('hex')}`);
    return `t=${timestamp},${sigs.join(',')}`;
}

export function safeEqual(a: string, b: string) {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Verify an inbound HMAC: accepts a bare hex digest, `sha256=<hex>` or `t=…,v1=…`. */
export function verifyHmac(secret: string, rawBody: string, header: string | undefined, toleranceSeconds = 600): boolean {
    if (!header) return false;
    const value = header.trim();
    if (value.includes('v1=')) {
        const parts = Object.fromEntries(value.split(',').map((p) => p.split('=') as [string, string]));
        const t = Number(parts.t);
        if (!t || Math.abs(Date.now() / 1000 - t) > toleranceSeconds) return false;
        const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
        return safeEqual(expected, parts.v1 ?? '');
    }
    const digest = value.startsWith('sha256=') ? value.slice(7) : value;
    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    return safeEqual(expected, digest);
}

/** SSRF guard for outbound webhook URLs, checked when a URL is saved. Delivery itself goes through safeFetch. */
export function assertSafeUrl(raw: string): string | null {
    return checkOutboundUrl(raw);
}

/** Exponential backoff with a cap (seconds). */
export const backoffSeconds = (base: number, attempt: number) => Math.min(base * 2 ** Math.max(0, attempt - 1), 6 * 3600);

/** Event key subscription match: exact, `*`, or prefix wildcard `crm.*`. */
export function matchesEventKey(patterns: string[], key: string) {
    return patterns.some((p) => p === '*' || p === key || (p.endsWith('.*') && key.startsWith(p.slice(0, -1))));
}

/** Resolve `{{…}}` templates in the values of a condition tree (paths stay paths). */
export function resolveConditionValues(group: ConditionGroup | null | undefined, scope: unknown): ConditionGroup | null {
    if (!group) return null;
    const walk = (node: ConditionNode): ConditionNode => {
        if (node && typeof node === 'object' && ('all' in node || 'any' in node || 'not' in node) && !('operator' in node)) {
            const g = node as ConditionGroup;
            return { ...(g.all ? { all: g.all.map(walk) } : {}), ...(g.any ? { any: g.any.map(walk) } : {}), ...(g.not ? { not: g.not.map(walk) } : {}) };
        }
        const p = node as ConditionPredicate;
        return { ...p, path: resolveTemplates(p.path, scope) as string, value: resolveTemplates(p.value, scope) };
    };
    return walk(group) as ConditionGroup;
}
