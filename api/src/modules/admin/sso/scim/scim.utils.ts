/**
 * SCIM 2.0 building blocks (RFC 7643 core schema, RFC 7644 protocol): schema URNs, the error type, the filter subset
 * identity providers use (`attr eq "value"` joined with `and`), PATCH path handling and list responses.
 */

export const SCIM = {
    USER: 'urn:ietf:params:scim:schemas:core:2.0:User',
    GROUP: 'urn:ietf:params:scim:schemas:core:2.0:Group',
    ENTERPRISE_USER: 'urn:ietf:params:scim:schemas:extension:enterprise:2.0:User',
    LIST: 'urn:ietf:params:scim:api:messages:2.0:ListResponse',
    PATCH: 'urn:ietf:params:scim:api:messages:2.0:PatchOp',
    ERROR: 'urn:ietf:params:scim:api:messages:2.0:Error',
    SP_CONFIG: 'urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig',
    RESOURCE_TYPE: 'urn:ietf:params:scim:schemas:core:2.0:ResourceType',
    SCHEMA: 'urn:ietf:params:scim:schemas:core:2.0:Schema',
} as const;

export const SCIM_CONTENT_TYPE = 'application/scim+json; charset=utf-8';
export const SCIM_MAX_RESULTS = 200;

/** RFC 7644 §3.12 error: HTTP status + optional scimType (invalidFilter, uniqueness, mutability, invalidValue, …). */
export class ScimError extends Error {
    constructor(
        readonly status: number,
        readonly detail: string,
        readonly scimType?: 'invalidFilter' | 'tooMany' | 'uniqueness' | 'mutability' | 'invalidSyntax' | 'invalidPath' | 'noTarget' | 'invalidValue' | 'invalidVers' | 'sensitive',
    ) {
        super(detail);
    }
}

export const scimErrorBody = (status: number, detail: string, scimType?: string) => ({ schemas: [SCIM.ERROR], status: String(status), ...(scimType && { scimType }), detail });

export interface FilterClause {
    /** Lower-cased attribute path, e.g. `username`, `externalid`, `emails[type eq "work"].value`, `displayname`. */
    attr: string;
    value: string | boolean | null;
}

/** Index of ` <word> ` outside brackets and quotes (case-insensitive), or -1. */
function topLevelIndex(input: string, word: string) {
    const needle = ` ${word} `;
    let depth = 0;
    let quoted = false;
    for (let i = 0; i < input.length; i++) {
        const c = input[i];
        if (c === '"' && input[i - 1] !== '\\') quoted = !quoted;
        else if (!quoted && c === '[') depth++;
        else if (!quoted && c === ']') depth--;
        else if (!quoted && depth === 0 && input.slice(i, i + needle.length).toLowerCase() === needle) return i;
    }
    return -1;
}

function parseValue(raw: string): string | boolean | null {
    const v = raw.trim();
    if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    if (/^true$/i.test(v)) return true;
    if (/^false$/i.test(v)) return false;
    if (/^null$/i.test(v)) return null;
    throw new ScimError(400, `Filter values must be quoted strings, true, false or null (got ${v.slice(0, 50)})`, 'invalidFilter');
}

/** The filter subset identity providers send: one or more `attr eq value` clauses joined with `and`. */
export function parseFilter(filter: string | undefined): FilterClause[] {
    if (!filter?.trim()) return [];
    if (filter.length > 1000) throw new ScimError(400, 'The filter is too long', 'invalidFilter');
    const clauses: FilterClause[] = [];
    let rest = filter.trim();
    while (rest) {
        const and = topLevelIndex(rest, 'and');
        const part = (and === -1 ? rest : rest.slice(0, and)).trim();
        rest = and === -1 ? '' : rest.slice(and + 5).trim();
        if (topLevelIndex(part, 'or') !== -1) throw new ScimError(400, 'Only "eq" filters joined with "and" are supported', 'invalidFilter');
        const eq = topLevelIndex(part, 'eq');
        if (eq === -1) throw new ScimError(400, 'Only "eq" filters joined with "and" are supported', 'invalidFilter');
        clauses.push({ attr: normalizeAttr(part.slice(0, eq)), value: parseValue(part.slice(eq + 4)) });
    }
    return clauses;
}

/** `urn:…:User:userName` → `username`; spaces and case removed so paths compare simply. */
export function normalizeAttr(path: string) {
    let p = path.trim();
    for (const urn of [SCIM.USER, SCIM.GROUP]) if (p.toLowerCase().startsWith(`${urn.toLowerCase()}:`)) p = p.slice(urn.length + 1);
    return p.replace(/\s+/g, ' ').toLowerCase();
}

/** `startIndex` (1-based) and `count` from the query (RFC 7644 §3.4.2.4). */
export function pageOf(query: Record<string, unknown>) {
    const start = Math.max(1, Number.parseInt(String(query.startIndex ?? '1'), 10) || 1);
    const rawCount = query.count === undefined ? 100 : Number.parseInt(String(query.count), 10);
    const count = Math.min(SCIM_MAX_RESULTS, Math.max(0, Number.isFinite(rawCount) ? rawCount : 100));
    return { skip: start - 1, take: count, startIndex: start };
}

export const listResponse = (resources: unknown[], total: number, startIndex: number) => ({
    schemas: [SCIM.LIST],
    totalResults: total,
    startIndex,
    itemsPerPage: resources.length,
    Resources: resources,
});

/** `excludedAttributes=members` (Okta / Entra ID read groups without their members). */
export const excludes = (query: Record<string, unknown>, attr: string) =>
    String(query.excludedAttributes ?? '')
        .split(',')
        .map((a) => normalizeAttr(a))
        .includes(attr);

/** SCIM booleans arrive as JSON booleans or, from some providers, as "True" / "False" strings. */
export function scimBoolean(value: unknown): boolean {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string' && /^(true|false)$/i.test(value.trim())) return value.trim().toLowerCase() === 'true';
    throw new ScimError(400, '"active" must be true or false', 'invalidValue');
}

export const scimString = (value: unknown, max = 500): string | null => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : typeof value === 'number' ? String(value) : null);

export interface PatchOperation {
    op: 'add' | 'replace' | 'remove';
    path: string | null;
    value: unknown;
}

/** Validates a PatchOp body; ops are lower-cased (Entra ID sends "Replace"). */
export function patchOperations(body: Record<string, unknown>): PatchOperation[] {
    const schemas = Array.isArray(body?.schemas) ? body.schemas : [];
    if (!schemas.includes(SCIM.PATCH)) throw new ScimError(400, `A PATCH body needs schemas ["${SCIM.PATCH}"]`, 'invalidSyntax');
    const ops = (body.Operations ?? body.operations) as unknown;
    if (!Array.isArray(ops) || !ops.length) throw new ScimError(400, 'A PATCH body needs at least one operation', 'invalidSyntax');
    if (ops.length > 1000) throw new ScimError(400, 'Too many operations in one PATCH', 'tooMany');
    return ops.map((o: Record<string, unknown>) => {
        const op = String(o?.op ?? '').toLowerCase();
        if (op !== 'add' && op !== 'replace' && op !== 'remove') throw new ScimError(400, `Unknown PATCH op "${String(o?.op).slice(0, 20)}"`, 'invalidSyntax');
        return { op, path: typeof o.path === 'string' && o.path.trim() ? o.path.trim() : null, value: o.value };
    });
}

/** `members[value eq "id"]` → the id (removing one member by filter path). */
export function memberFilterValue(path: string): string | null {
    const m = /^members\s*\[\s*value\s+eq\s+"([^"]+)"\s*\]$/i.exec(path.trim());
    return m ? m[1] : null;
}

/** `[{ value: id }, …]` (or one object) → member ids. */
export function memberIds(value: unknown): string[] {
    const list = Array.isArray(value) ? value : value == null ? [] : [value];
    return list.map((m) => (typeof m === 'string' ? m : scimString((m as Record<string, unknown>)?.value, 100))).filter((v): v is string => !!v);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isScimId = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);
