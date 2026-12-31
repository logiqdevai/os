import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * The public API reference: the committed OpenAPI document (src/assets/openapi/openapi.json, `npm run openapi:generate`)
 * as a navigation index, one endpoint at a time with its schemas resolved and examples, and Markdown for AI agents
 * (`llms.txt` per page, `llms-full.txt`). The web app renders it at /api-reference.
 *
 * Addresses: /api-reference/<tag-slug>/<endpoint-slug>. A tag "People · Leave" is in the section "People"; its slug is
 * `people-leave`. An endpoint's slug is its handler name in kebab case (`find-one`), prefixed with the controller when
 * two handlers of one tag share it.
 */

type Schema = Record<string, any>;
type Doc = { info: { title: string; version: string; description?: string }; tags?: { name: string; description?: string }[]; 'x-sections'?: Record<string, string>; paths: Record<string, Record<string, any>>; components: { schemas?: Record<string, Schema>; parameters?: Record<string, Schema>; securitySchemes?: Record<string, Schema> } };

export interface ApiReferenceNavOperation { slug: string; method: string; path: string; summary: string; deprecated: boolean }
export interface ApiReferenceNavTag { name: string; slug: string; title: string; description?: string; operations: ApiReferenceNavOperation[] }
export interface ApiReferenceNavSection { title: string; slug: string; description?: string; tags: ApiReferenceNavTag[] }
export interface ApiReferenceNav { title: string; version: string; base_url: string; app_url: string; operation_count: number; sections: ApiReferenceNavSection[] }

export interface ApiReferenceField { name: string; in?: string; required: boolean; description?: string; schema: Schema }
export interface ApiReferenceResponse { status: string; description: string; content_type?: string; schema?: Schema; example?: unknown }
export interface ApiReferenceOperation {
    slug: string; tag: { name: string; slug: string; title: string }; section: { title: string; slug: string };
    method: string; path: string; summary: string; description?: string; deprecated: boolean; operation_id: string;
    auth: { required: boolean; schemes: string[] };
    /** Permission keys the caller needs: `all` of them, `any` one, or `member` (any member of the organization). */
    permissions?: { mode: 'all' | 'any' | 'member'; keys: string[] };
    parameters: { path: ApiReferenceField[]; query: ApiReferenceField[]; header: ApiReferenceField[] };
    request_body?: { required: boolean; content_type: string; schema: Schema; example?: unknown };
    responses: ApiReferenceResponse[];
    base_url: string; url: string; llms_url: string;
    previous?: { slug: string; tag_slug: string; summary: string }; next?: { slug: string; tag_slug: string; summary: string };
}

interface Entry { tag: ApiReferenceNavTag; section: ApiReferenceNavSection; nav: ApiReferenceNavOperation; op: Schema; index: number }

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const MAX_DEPTH = 8;
const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
const slugify = (s: string) => s.normalize('NFKD').replace(/[^\w\s-]/g, ' ').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').toLowerCase();

@Injectable()
export class ApiReferenceService {
    private readonly appUrl: string;
    private readonly apiUrl: string;
    private doc?: Doc;
    private navCache?: ApiReferenceNav;
    private entries = new Map<string, Entry>();
    private ordered: Entry[] = [];
    private fullCache?: string;

    constructor(config: ConfigService) {
        this.appUrl = (config.get<string>('APP_URL') ?? 'http://localhost:5173').replace(/\/+$/, '');
        this.apiUrl = (config.get<string>('API_URL') ?? 'http://localhost:3000').replace(/\/+$/, '');
    }

    /** The OpenAPI document as committed (src/assets in development, dist/src/assets or dist/assets in a build). */
    spec(): Doc {
        if (this.doc) return this.doc;
        const file = [join(__dirname, '..', '..', 'assets', 'openapi', 'openapi.json'), join(__dirname, '..', '..', '..', 'src', 'assets', 'openapi', 'openapi.json'), join(process.cwd(), 'src', 'assets', 'openapi', 'openapi.json')].find((f) => existsSync(f));
        if (!file) throw new NotFoundException({ message: 'The API reference is not available', code: 'api_reference_missing' });
        this.doc = JSON.parse(readFileSync(file, 'utf8')) as Doc;
        return this.doc;
    }

    nav(): ApiReferenceNav {
        if (this.navCache) return this.navCache;
        const doc = this.spec();
        const sections = new Map<string, ApiReferenceNavSection>();
        const tags = new Map<string, ApiReferenceNavTag>();
        const tagText = new Map((doc.tags ?? []).map((t) => [t.name, t.description]));
        const sectionText = doc['x-sections'] ?? {};
        const pending: { tag: ApiReferenceNavTag; section: ApiReferenceNavSection; op: Schema; method: string; path: string; handler: string; controller: string }[] = [];
        for (const [path, item] of Object.entries(doc.paths)) {
            for (const method of HTTP_METHODS) {
                const op = item[method];
                if (!op) continue;
                const tagName: string = op.tags?.[0] ?? 'Other';
                const [sectionTitle, ...rest] = tagName.split(' · ');
                const sectionSlug = slugify(sectionTitle);
                let section = sections.get(sectionSlug);
                if (!section) sections.set(sectionSlug, (section = { title: sectionTitle, slug: sectionSlug, description: sectionText[sectionTitle], tags: [] }));
                let tag = tags.get(tagName);
                if (!tag) {
                    tag = { name: tagName, slug: slugify(tagName), title: rest.join(' · ') || sectionTitle, description: tagText.get(tagName), operations: [] };
                    tags.set(tagName, tag);
                    section.tags.push(tag);
                }
                const [controller, handler = op.operationId] = String(op.operationId ?? `${method}_${path}`).split('_');
                pending.push({ tag, section, op, method, path, handler, controller: controller.replace(/Controller$/, '') });
            }
        }
        // Slugs: the handler name, unless two handlers of one tag share it.
        const counts = new Map<string, number>();
        for (const p of pending) counts.set(`${p.tag.slug}/${kebab(p.handler)}`, (counts.get(`${p.tag.slug}/${kebab(p.handler)}`) ?? 0) + 1);
        for (const p of pending) {
            const base = kebab(p.handler);
            let slug = counts.get(`${p.tag.slug}/${base}`)! > 1 ? `${kebab(p.controller)}-${base}` : base;
            for (let i = 2; this.entries.has(`${p.tag.slug}/${slug}`); i++) slug = `${base}-${i}`;
            const nav: ApiReferenceNavOperation = { slug, method: p.method.toUpperCase(), path: p.path, summary: p.op.summary ?? `${p.method.toUpperCase()} ${p.path}`, deprecated: !!p.op.deprecated };
            p.tag.operations.push(nav);
            this.entries.set(`${p.tag.slug}/${slug}`, { tag: p.tag, section: p.section, nav, op: p.op, index: 0 });
        }
        const sorted = [...sections.values()].sort((a, b) => a.title.localeCompare(b.title));
        for (const s of sorted) s.tags.sort((a, b) => a.title.localeCompare(b.title));
        this.ordered = sorted.flatMap((s) => s.tags.flatMap((t) => t.operations.map((o) => this.entries.get(`${t.slug}/${o.slug}`)!)));
        this.ordered.forEach((e, i) => (e.index = i));
        this.navCache = { title: doc.info.title, version: doc.info.version, base_url: this.apiUrl, app_url: this.appUrl, operation_count: this.ordered.length, sections: sorted };
        return this.navCache;
    }

    operation(tagSlug: string, slug: string): ApiReferenceOperation {
        this.nav();
        const entry = this.entries.get(`${tagSlug}/${slug}`);
        if (!entry) throw new NotFoundException({ message: 'Endpoint not found', code: 'api_reference_endpoint_not_found' });
        const { op, tag, section, nav } = entry;
        const params = (op.parameters ?? []).map((p: Schema) => this.deref(p, 0, new Set()));
        const field = (p: Schema): ApiReferenceField => ({ name: p.name, in: p.in, required: !!p.required, description: p.description, schema: this.resolve(p.schema ?? {}) });
        const body = op.requestBody && this.deref(op.requestBody, 0, new Set());
        const bodyType = body?.content ? Object.keys(body.content)[0] : undefined;
        const bodySchema = bodyType ? this.resolve(body.content[bodyType].schema ?? {}) : undefined;
        const prev = this.ordered[entry.index - 1];
        const next = this.ordered[entry.index + 1];
        return {
            slug, tag: { name: tag.name, slug: tag.slug, title: tag.title }, section: { title: section.title, slug: section.slug },
            method: nav.method, path: nav.path, summary: nav.summary, description: op.description || undefined, deprecated: nav.deprecated, operation_id: op.operationId,
            auth: { required: !!op.security?.length, schemes: (op.security ?? []).flatMap((s: Schema) => Object.keys(s)) },
            permissions: op['x-permissions'],
            parameters: {
                path: params.filter((p: Schema) => p.in === 'path').map(field),
                query: params.filter((p: Schema) => p.in === 'query').map(field),
                header: params.filter((p: Schema) => p.in === 'header').map(field),
            },
            request_body: bodyType && bodySchema ? { required: !!body.required, content_type: bodyType, schema: bodySchema, example: this.example(bodySchema, 0) } : undefined,
            responses: Object.entries<Schema>(op.responses ?? {}).map(([status, r]) => {
                const res = this.deref(r, 0, new Set());
                const type = res.content ? Object.keys(res.content)[0] : undefined;
                const schema = type ? this.resolve(res.content[type].schema ?? {}) : undefined;
                return { status, description: res.description ?? '', content_type: type, schema, example: schema && type === 'application/json' ? this.example(schema, 0) : undefined };
            }),
            base_url: this.apiUrl, url: this.pageUrl(tag.slug, slug), llms_url: this.llmsUrl(tag.slug, slug),
            previous: prev && { slug: prev.nav.slug, tag_slug: prev.tag.slug, summary: prev.nav.summary },
            next: next && { slug: next.nav.slug, tag_slug: next.tag.slug, summary: next.nav.summary },
        };
    }

    // ------------------------------------------------------------------------------------------- schema helpers

    /** Follow a `$ref` (parameters, responses, schemas) to its target. */
    private deref(node: Schema, depth: number, seen: Set<string>): Schema {
        if (!node?.$ref) return node;
        const [, , kind, name] = String(node.$ref).split('/');
        const target = (this.spec().components as Record<string, Record<string, Schema>>)[kind]?.[name];
        if (!target || seen.has(node.$ref) || depth > MAX_DEPTH) return { type: 'object', 'x-ref': name };
        return { ...this.deref(target, depth + 1, new Set([...seen, node.$ref])), 'x-ref': name };
    }

    /** A schema with its refs inlined (named ones keep their name in `x-ref`), cut off at recursion or depth. */
    private resolve(schema: Schema, depth = 0, seen = new Set<string>()): Schema {
        if (!schema || typeof schema !== 'object') return schema;
        if (schema.$ref) {
            if (seen.has(schema.$ref) || depth > MAX_DEPTH) return { type: 'object', 'x-ref': String(schema.$ref).split('/').pop(), 'x-circular': true };
            const target = this.deref(schema, depth, seen);
            return this.resolve(target, depth + 1, new Set([...seen, schema.$ref]));
        }
        // { allOf: [X], nullable } is how a nullable reference is written: merge it.
        if (schema.allOf?.length === 1) {
            const { allOf, ...rest } = schema;
            return { ...this.resolve(allOf[0], depth, seen), ...rest };
        }
        const out: Schema = {};
        for (const [k, v] of Object.entries(schema)) {
            if (k === 'properties') out.properties = Object.fromEntries(Object.entries<Schema>(v).map(([p, s]) => [p, this.resolve(s, depth + 1, seen)]));
            else if (k === 'items' || k === 'additionalProperties' || k === 'not') out[k] = typeof v === 'object' ? this.resolve(v, depth + 1, seen) : v;
            else if (k === 'oneOf' || k === 'anyOf' || k === 'allOf') out[k] = (v as Schema[]).map((s) => this.resolve(s, depth + 1, seen));
            else out[k] = v;
        }
        return out;
    }

    /** A plausible example value for a schema (shown next to code samples and in the Markdown); `name` is the field name. */
    example(schema: Schema, depth: number, name = ''): unknown {
        if (!schema || depth > 6) return undefined;
        if (schema.example !== undefined) return schema.example;
        if (schema.default !== undefined) return schema.default;
        if (schema.enum?.length) return schema.enum[0];
        if (schema.oneOf?.length || schema.anyOf?.length) {
            const options: Schema[] = schema.oneOf ?? schema.anyOf;
            return this.example(options.find((o) => o.type !== 'null') ?? options[0], depth + 1, name);
        }
        if (schema.allOf?.length) return Object.assign({}, ...schema.allOf.map((s: Schema) => this.example(s, depth + 1, name)));
        switch (schema.type) {
            case 'string':
                return exampleString(schema, name);
            case 'integer':
            case 'number':
                return exampleNumber(schema, name);
            case 'boolean':
                return !/^(is_)?(deleted|archived|disabled|blocked|locked|revoked)/.test(name);
            case 'array': {
                const item = this.example(schema.items ?? {}, depth + 1, singular(name));
                return item === undefined ? [] : [item];
            }
            default: {
                if (schema['x-circular']) return {};
                const props = Object.entries<Schema>(schema.properties ?? {});
                if (!props.length) {
                    const extra = schema.additionalProperties;
                    // A free-form object ({} or untyped values) gets no invented keys; a typed map shows one entry.
                    return extra && typeof extra === 'object' && Object.keys(extra).length ? { [name ? `${singular(name)}_key` : 'key']: this.example(extra, depth + 1) } : {};
                }
                return Object.fromEntries(props.map(([k, s]) => [k, this.example(s, depth + 1, k)]));
            }
        }
    }

    // ------------------------------------------------------------------------------------------- agent formats

    pageUrl(tag?: string, slug?: string) {
        return `${this.appUrl}/api-reference${tag ? `/${tag}` : ''}${slug ? `/${slug}` : ''}`;
    }

    llmsUrl(tag?: string, slug?: string) {
        return `${this.pageUrl(tag, slug)}/llms.txt`;
    }

    private intro(): string {
        return [
            `Base URL: ${this.apiUrl}`,
            '',
            '## Authentication',
            'Send an API key (`lqk_…`, created under Admin → API keys) or a user access token as `Authorization: Bearer <token>`. An API key can also go in the `X-Api-Key` header. A key acts with its owner\'s permissions, narrowed by its scopes.',
            '',
            '## Organization',
            'The organization comes from the credential. A user who belongs to several organizations picks one with the `X-Organization-Id` header (ignored for API keys).',
            '',
            '## Requests and responses',
            'Bodies are JSON (`Content-Type: application/json`) unless an endpoint says otherwise (file uploads use `multipart/form-data`). Lists are paginated with `page` (from 1) and `limit` and answer `{ data, pagination: { total, page, limit, total_pages, has_next, has_prev } }`. Dates are ISO 8601 strings; money amounts are decimal strings.',
            '',
            '## Errors',
            'Every error has one shape: `{ statusCode, code, message }`, with a stable machine-readable `code`. 400 = invalid input (with `errors` per field), 401 = missing or invalid credential, 403 = no permission (with the `permissions` needed), 404 = not found or not visible to you, 409 = conflict with the current state, 429 = rate limited.',
            '',
            `OpenAPI document: ${this.apiUrl}/api-reference/openapi.json`,
        ].join('\n');
    }

    /** /api-reference/llms.txt — every endpoint, by section and tag, with links to their Markdown. */
    llmsIndex(): string {
        const nav = this.nav();
        const parts = [`# ${nav.title} — API reference`, '', `> REST API of Logiqdev OS: ${nav.operation_count} endpoints. Each endpoint has a Markdown page (the links below); ${this.appUrl}/api-reference/llms-full.txt has all of them in one file.`, '', this.intro(), ''];
        for (const s of nav.sections) {
            parts.push(`## ${s.title}`, '', ...(s.description ? [s.description, ''] : []));
            for (const t of s.tags) {
                parts.push(`### ${t.title} ([all ${t.title} endpoints](${this.llmsUrl(t.slug)}))`);
                if (t.description) parts.push('', firstSentence(t.description), '');
                for (const o of t.operations) parts.push(`- [${o.summary}](${this.llmsUrl(t.slug, o.slug)}): \`${o.method} ${o.path}\``);
                parts.push('');
            }
        }
        return parts.join('\n');
    }

    /** /api-reference/llms-full.txt — every endpoint's Markdown in one file. */
    llmsFull(): string {
        if (this.fullCache) return this.fullCache;
        const nav = this.nav();
        const parts = [`# ${nav.title} — API reference (full)`, '', this.intro(), ''];
        for (const e of this.ordered) parts.push(this.operationMarkdown(this.operation(e.tag.slug, e.nav.slug), 2), '');
        this.fullCache = parts.join('\n');
        return this.fullCache;
    }

    /** /api-reference/:tag/llms.txt — one tag's endpoints in full. */
    tagMarkdown(tagSlug: string): string {
        const tag = this.nav().sections.flatMap((s) => s.tags).find((t) => t.slug === tagSlug);
        if (!tag) throw new NotFoundException({ message: 'API reference section not found', code: 'api_reference_tag_not_found' });
        const parts = [`# ${tag.name} — API reference`, '', ...(tag.description ? [tag.description, ''] : []), `Page: ${this.pageUrl(tag.slug)} · Whole API: ${this.llmsUrl()}`, `Base URL: ${this.apiUrl}`, ''];
        for (const o of tag.operations) parts.push(this.operationMarkdown(this.operation(tag.slug, o.slug), 2), '');
        return parts.join('\n');
    }

    /** /api-reference/:tag/:endpoint/llms.txt — one endpoint. */
    endpointMarkdown(tagSlug: string, slug: string): string {
        const op = this.operation(tagSlug, slug);
        return [this.operationMarkdown(op, 1), '', `Page: ${op.url} · ${op.tag.name}: ${this.llmsUrl(op.tag.slug)} · Whole API: ${this.llmsUrl()}`, ''].join('\n');
    }

    private operationMarkdown(op: ApiReferenceOperation, level: number): string {
        const h = (n: number) => '#'.repeat(Math.min(level + n, 6));
        const out = [`${h(0)} ${op.summary}`, '', `\`${op.method} ${op.path}\`${op.deprecated ? ' (deprecated)' : ''} · ${op.tag.name}`, ''];
        if (op.description) out.push(op.description, '');
        out.push(op.auth.required ? 'Authentication: `Authorization: Bearer <API key or access token>` (or `X-Api-Key`).' : 'Authentication: none (public).', '');
        const perms = permissionText(op.permissions);
        if (perms) out.push(`Permissions: ${perms}`, '');
        const table = (title: string, fields: ApiReferenceField[]) => {
            if (!fields.length) return;
            out.push(`${h(1)} ${title}`, '', '| Name | Type | Required | Description |', '| -- | -- | -- | -- |');
            for (const f of fields) out.push(`| \`${f.name}\` | ${typeLabel(f.schema)} | ${f.required ? 'yes' : 'no'} | ${cell([f.description ?? f.schema.description, constraints(f.schema)].filter(Boolean).join(' '))} |`);
            out.push('');
        };
        table('Path parameters', op.parameters.path);
        table('Query parameters', op.parameters.query);
        table('Headers', op.parameters.header);
        if (op.request_body) {
            out.push(`${h(1)} Request body`, '', `\`${op.request_body.content_type}\`${op.request_body.required ? ' (required)' : ''}`, '');
            out.push(...fieldLines(op.request_body.schema, 0), '');
            if (op.request_body.example !== undefined && op.request_body.content_type === 'application/json') out.push('Example:', '', '```json', JSON.stringify(op.request_body.example, null, 2), '```', '');
        }
        for (const r of op.responses) {
            out.push(`${h(1)} Response ${r.status}${r.description ? ` — ${r.description}` : ''}`, '');
            if (r.schema) {
                if (r.content_type && r.content_type !== 'application/json') out.push(`\`${r.content_type}\``, '');
                out.push(...fieldLines(r.schema, 0), '');
            }
        }
        out.push(`${h(1)} Example request`, '', '```bash', curl(op), '```');
        return out.join('\n');
    }
}

// ---------------------------------------------------------------------------------------------- Markdown helpers

function typeLabel(s: Schema): string {
    if (!s) return 'any';
    const nullable = s.nullable ? ' | null' : '';
    if (s.enum?.length) return `enum (${s.enum.map((v: unknown) => `\`${v}\``).join(', ')})${nullable}`;
    if (s.oneOf || s.anyOf) return (s.oneOf ?? s.anyOf).map(typeLabel).join(' | ') + nullable;
    if (s.type === 'array') return `array of ${typeLabel(s.items ?? {})}${nullable}`;
    if (s.type === 'object' || s.properties) return `${s['x-ref'] ?? 'object'}${nullable}`;
    return `${s.type ?? 'any'}${s.format ? ` (${s.format})` : ''}${nullable}`;
}

function constraints(s: Schema): string {
    const c: string[] = [];
    if (s.default !== undefined) c.push(`Default \`${JSON.stringify(s.default)}\`.`);
    if (s.minimum !== undefined && s.minimum > -9007199254740991) c.push(`Min ${s.minimum}.`);
    if (s.maximum !== undefined && s.maximum < 9007199254740991) c.push(`Max ${s.maximum}.`);
    if (s.minLength !== undefined) c.push(`Min length ${s.minLength}.`);
    if (s.maxLength !== undefined) c.push(`Max length ${s.maxLength}.`);
    return c.join(' ');
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n+/g, ' ');

/** A schema as a nested bullet list: `name` (type, required) — description. */
function fieldLines(s: Schema, depth: number): string[] {
    const pad = '  '.repeat(depth);
    if (depth > 5) return [];
    if (s.type === 'array' && s.items) {
        const inner = s.items.properties ? fieldLines(s.items, depth) : [];
        return depth === 0 ? [`${pad}Array of ${typeLabel(s.items)}.`, ...inner] : inner;
    }
    if (!s.properties) return depth === 0 ? [`${pad}${typeLabel(s)}${s.description ? ` — ${s.description}` : ''}`] : [];
    const required = new Set<string>(s.required ?? []);
    const lines: string[] = [];
    for (const [name, p] of Object.entries<Schema>(s.properties)) {
        const extra = [p.description, constraints(p)].filter(Boolean).join(' ');
        lines.push(`${pad}- \`${name}\` (${typeLabel(p)}${required.has(name) ? ', required' : ''})${extra ? ` — ${extra}` : ''}`);
        const child = p.type === 'array' ? p.items : p;
        if (child?.properties) lines.push(...fieldLines(child, depth + 1));
    }
    return lines;
}

function curl(op: ApiReferenceOperation): string {
    const path = op.path.replace(/\{(\w+)\}/g, (_, n) => `:${n}`);
    const required = op.parameters.query.filter((q) => q.required);
    const qs = required.length ? `?${required.map((q) => `${q.name}=…`).join('&')}` : '';
    const lines = [`curl -X ${op.method} "${op.base_url}${path}${qs}"`];
    if (op.auth.required) lines.push('  -H "Authorization: Bearer $LOGIQDEV_API_KEY"');
    if (op.request_body?.content_type === 'application/json') {
        lines.push('  -H "Content-Type: application/json"');
        if (op.request_body.example !== undefined) lines.push(`  -d '${JSON.stringify(op.request_body.example)}'`);
    } else if (op.request_body?.content_type === 'multipart/form-data') lines.push('  -F "file=@./file.pdf"');
    return lines.join(' \\\n');
}

// ------------------------------------------------------------------------------------------- example values

/** A stable, different-looking UUID per field name (so examples do not repeat one id everywhere). */
function exampleUuid(name: string): string {
    let h = 2166136261;
    for (const c of name || 'id') h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
    const a = hex(h), b = hex(Math.imul(h, 2654435761)), c = hex(Math.imul(h ^ 0x5bd1e995, 40503));
    return `${a}-${b.slice(0, 4)}-4${b.slice(5, 8)}-a${c.slice(1, 4)}-${(c + b).slice(0, 12)}`;
}

const singular = (name: string) => name.replace(/ies$/, 'y').replace(/s$/, '');

/** Realistic string examples by format, then by field name. */
function exampleString(schema: Schema, name: string): string {
    const n = name.toLowerCase();
    switch (schema.format) {
        case 'uuid': return exampleUuid(n);
        case 'date-time': return '2026-03-12T09:30:00.000Z';
        case 'date': return n.includes('end') || n.includes('due') ? '2026-03-31' : '2026-03-01';
        case 'time': return '09:30';
        case 'email': return 'maria.lopez@example.com';
        case 'uri':
        case 'url': return n.includes('image') || n.includes('photo') || n.includes('logo') || n.includes('avatar') ? 'https://cdn.example.com/files/logo.png' : 'https://acme.example.com';
        case 'binary': return '<binary>';
        case 'ipv4': return '203.0.113.10';
        case 'decimal': return '1250.00';
    }
    if (n === 'id' || n.endsWith('_id') || n.endsWith('_uuid')) return exampleUuid(n);
    if (n.endsWith('_at') || n === 'timestamp') return '2026-03-12T09:30:00.000Z';
    if (n.endsWith('_date') || n === 'date' || n.endsWith('_on')) return n.includes('end') || n.includes('due') ? '2026-03-31' : '2026-03-01';
    if (n.endsWith('_time')) return '09:30';
    const byName: [RegExp, string][] = [
        [/^job_?title$|^position$/, 'Account Manager'], [/^department$/, 'Marketing'], [/^industry$/, 'Software'], [/linkedin/, 'https://www.linkedin.com/in/maria-lopez'],
        [/^first_?name$/, 'Maria'], [/^last_?name$/, 'Lopez'], [/(full|display|contact|person|user|member|employee|owner)_?name$/, 'Maria Lopez'],
        [/(company|organization|organisation|customer|client|account|legal|vendor|supplier)_?name$/, 'Acme Ltd'],
        [/email/, 'maria.lopez@example.com'], [/(phone|mobile|fax)/, '+44 20 7946 0123'],
        [/(website|homepage|domain_url)/, 'https://acme.example.com'], [/url$/, 'https://acme.example.com/resource'], [/^domain$/, 'acme.example.com'],
        [/currency/, 'EUR'], [/^(country|country_code)$/, 'GB'], [/(timezone|time_zone|tz)$/, 'Europe/London'], [/^(language|locale|lang)$/, 'en'],
        [/colou?r$/, '#4f46e5'], [/(^|_)(amount|total|subtotal|price|cost|balance|tax|discount|rate|fee|budget|value|paid|due)(_|$)/, '1250.00'],
        [/(^|_)(percent|percentage)$/, '20.00'], [/(^|_)ip(_address)?$/, '203.0.113.10'], [/user_?agent/, 'Mozilla/5.0'],
        [/^(number|.*_number|reference|ref)$/, 'DOC-0042'], [/^(code|.*_code)$/, 'ABC-001'], [/slug$/, 'website-redesign'], [/^key$|_key$/, 'customer_tier'],
        [/(token|secret)/, 'tok_9f8e7d6c5b4a'], [/(password)/, 'correct-horse-battery-staple'], [/(mime|content_type)/, 'application/pdf'],
        [/(file_?name|filename)/, 'proposal.pdf'], [/(^|_)(title|subject|headline)$/, 'Website redesign'], [/(^|_)name$/, 'Website redesign'],
        [/(description|summary|notes?|body|content|message|comment|text|reason|instructions)$/, 'Kick-off call agreed the scope and the first milestone.'],
        [/(street|address_line|line1)/, '221B Baker Street'], [/city$/, 'London'], [/(postal|post|zip)_?code$/, 'NW1 6XE'], [/(^|_)(state|region|county)$/, 'Greater London'],
        [/search|query|^q$/, 'acme'], [/(order_by|sort)/, 'created_at'], [/^(vat|tax)_?(id|number)$/, 'GB123456789'], [/iban/, 'GB33BUKB20201555555555'],
        [/(cron|schedule)$/, '0 9 * * 1'], [/(icon|emoji)$/, 'briefcase'], [/(role|type|kind|category|source|channel|status|stage|priority)$/, 'default'],
    ];
    for (const [re, value] of byName) if (re.test(n)) return value;
    if (schema.minLength && schema.minLength > 8) return 'x'.repeat(schema.minLength);
    return 'string';
}

function exampleNumber(schema: Schema, name: string): number {
    const n = name.toLowerCase();
    const min = typeof schema.minimum === 'number' ? schema.minimum : undefined;
    const max = typeof schema.maximum === 'number' ? schema.maximum : undefined;
    const pick = (v: number) => Math.min(max ?? v, Math.max(min ?? v, v));
    if (n === 'page') return 1;
    if (n === 'limit' || n === 'per_page' || n === 'page_size') return pick(25);
    if (/(total_pages)/.test(n)) return 4;
    if (/(total|count)$/.test(n)) return pick(87);
    if (/(minutes)$/.test(n)) return pick(90);
    if (/(hours)$/.test(n)) return pick(7.5);
    if (/(seconds)$/.test(n)) return pick(3600);
    if (/(days)$/.test(n)) return pick(14);
    if (/(percent|percentage|progress)$/.test(n)) return pick(40);
    if (/(amount|total|price|cost|balance|rate|budget|value)$/.test(n)) return pick(1250);
    if (/(position|order|sort_order|index|rank)$/.test(n)) return pick(0);
    if (/(year)$/.test(n)) return 2026;
    if (/(quantity|qty)$/.test(n)) return pick(2);
    if (/(size|bytes)$/.test(n)) return 248320;
    if (/(version)$/.test(n)) return pick(3);
    return pick(schema.type === 'integer' ? 3 : 1.5);
}

/** "`crm.contacts.read`", "one of `a`, `b`", "any member of the organization". */
function permissionText(p: ApiReferenceOperation['permissions']): string {
    if (!p) return '';
    if (p.mode === 'member') return 'any member of the organization';
    const keys = p.keys.map((k) => `\`${k}\``);
    return p.mode === 'any' && keys.length > 1 ? `one of ${keys.join(', ')}` : keys.join(' and ');
}

/** The first sentence of a Markdown paragraph (for one-line summaries in llms.txt). */
function firstSentence(text: string): string {
    const para = text.split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim();
    const m = para.match(/^.+?[.!?](?=\s|$)/);
    return m ? m[0] : para;
}

