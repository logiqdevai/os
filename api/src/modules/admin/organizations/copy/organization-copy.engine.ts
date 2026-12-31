import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { existsSync } from 'fs';
import { dirname, join } from 'path';
import { Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { readSchema, SchemaField, SchemaModel } from '@/shared/prisma-schema/schema-model';

type Row = Record<string, unknown>;

/** The slice of a Prisma model delegate the engine uses (models are chosen at runtime by name). */
interface Delegate {
    findMany(args: object): Promise<Row[]>;
    findFirst(args: object): Promise<Row | null>;
    findUnique(args: object): Promise<Row | null>;
    createMany(args: object): Promise<{ count: number }>;
    create(args: object): Promise<Row>;
    update(args: object): Promise<Row>;
    upsert(args: object): Promise<Row>;
}

interface ForeignKey {
    target: string;
    required: boolean;
}

interface ModelInfo {
    name: string;
    delegate: Delegate;
    /** Scalar and enum columns (Unsupported columns such as search vectors are left to the database). */
    columns: SchemaField[];
    /** Primary key columns; `['id']` for the usual uuid key. */
    idFields: string[];
    hasUuidId: boolean;
    orgField: SchemaField | undefined;
    fks: Map<string, ForeignKey>;
    uniques: string[][];
    hasDeletedAt: boolean;
}

export interface CopyEngineInput {
    source_organization_id: string;
    target_organization_id: string;
    /** Models to copy (any order; the engine sorts them by their required links). */
    models: string[];
    creator_user_id: string;
    source_creator_membership_id: string;
    target_creator_membership_id: string;
    /** Source row id → existing target row id that receives the source values instead of a new row (the headquarters). */
    premap?: Map<string, string>;
    /** Per model: change a copied row before it is written. */
    transform?: Record<string, (row: Row) => Row>;
    /**
     * Lists of defaults the new organization got from its starter data (task statuses, pipelines, …): when the source
     * has its own, the defaults are removed first so the copy replaces them instead of sitting next to them.
     */
    replace_defaults?: string[];
}

export interface CopyModelResult {
    created: number;
    updated: number;
    skipped: number;
}

export interface CopyEngineResult {
    models: Record<string, CopyModelResult>;
    /** Source id → target id of every copied row (used to map roles for invitations, spaces for access). */
    ids: Map<string, string>;
}

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const BATCH = 200;
const IN_CHUNK = 1000;
/** Platform catalogs without an organization column whose ids are the same in every organization. */
const GLOBAL_MODELS = new Set(['Permission', 'AutomationTriggerDefinition', 'AutomationActionDefinition']);
const FULL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const chunk = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

/** prisma/schema.prisma of the API (next to `src/` in development, next to `dist/` in a build). */
function schemaPath(): string {
    const candidates = [join(process.cwd(), 'prisma', 'schema.prisma')];
    for (let dir = __dirname, i = 0; i < 8; i++, dir = dirname(dir)) candidates.push(join(dir, 'prisma', 'schema.prisma'));
    const found = candidates.find((p) => existsSync(p));
    if (!found) throw new Error('prisma/schema.prisma not found: the organization copy needs it to follow links between records');
    return found;
}

/**
 * Copies rows of a set of models from one organization into another (01 §149), keeping the links between them.
 *
 * - Every copied row gets a new id. Foreign keys to copied rows are rewritten; so are ids inside text and JSON columns
 *   (materialized paths, rule graphs, translation groups).
 * - A link to something that was not copied is cleared when optional; a required one skips the row. Links to the
 *   organization, the creator's membership and the platform catalogs (system roles, permissions) are kept or rewritten.
 *   Other people are not carried over: their memberships are cleared (or become the creator when required).
 * - A row that collides with a default the new organization already has (same unique key: a slug, a module, the
 *   settings row) updates that default instead, so the copied categories replace the matching defaults.
 * - Optional links that point forward (to a model copied later, or a parent row of the same model) are set afterwards.
 *
 * Trashed rows are not copied. Nothing is deleted. The caller runs it once per new organization.
 */
@Injectable()
export class OrganizationCopyEngine {
    private readonly logger = new Logger(OrganizationCopyEngine.name);
    private schema: Map<string, SchemaModel> | null = null;
    private infos = new Map<string, ModelInfo>();

    constructor(private readonly prisma: PrismaService) { }

    async copy(input: CopyEngineInput): Promise<CopyEngineResult> {
        const selected = [...new Set(input.models)].filter((m) => this.info(m));
        const order = this.order(selected);
        const inSet = new Set(order);
        const ids = new Map<string, string>([
            [input.source_organization_id, input.target_organization_id],
            [input.source_creator_membership_id, input.target_creator_membership_id],
        ]);
        /** Values known to belong to the target organization (new ids, the organization, the creator). */
        const targetIds = new Set<string>([input.target_organization_id, input.target_creator_membership_id]);
        const copiedSource = new Map<string, string[]>();
        const done = new Set<string>();
        const deferred: { model: string; sourceId: string; field: string; value: string }[] = [];
        const globalIds = new Map<string, Set<string>>();
        const results: Record<string, CopyModelResult> = {};
        const premap = input.premap ?? new Map<string, string>();

        const isGlobal = async (model: string, id: string): Promise<boolean> => {
            if (GLOBAL_MODELS.has(model)) return true;
            const info = this.info(model);
            if (!info?.orgField || info.orgField.isRequired) return false;
            let set = globalIds.get(model);
            if (!set) {
                const rows = await info.delegate.findMany({ where: { organization_id: null }, select: { id: true } });
                set = new Set(rows.map((r) => r.id as string));
                globalIds.set(model, set);
            }
            return set.has(id);
        };
        const replaceIds = (s: string) => s.replace(UUID_RE, (u) => ids.get(u.toLowerCase()) ?? u);

        await this.clearDefaults(order.filter((m) => input.replace_defaults?.includes(m)), input.source_organization_id, input.target_organization_id);

        for (const model of order) {
            const info = this.info(model)!;
            const result: CopyModelResult = { created: 0, updated: 0, skipped: 0 };
            results[model] = result;

            const rows = await this.sourceRows(info, input.source_organization_id, inSet, done, copiedSource);
            if (!rows) continue;
            if (info.hasUuidId) for (const row of rows) ids.set(row.id as string, premap.get(row.id as string) ?? randomUUID());
            if (info.hasUuidId) for (const row of rows) targetIds.add(ids.get(row.id as string)!);

            const prepared: { sourceId: string | null; data: Row; defer: Record<string, string> }[] = [];
            for (const row of rows) {
                const built = await this.build(info, row, input, { ids, inSet, done, isGlobal, replaceIds });
                if (!built) {
                    result.skipped++;
                    if (info.hasUuidId) ids.delete(row.id as string);
                    continue;
                }
                const transformed = input.transform?.[model] ? input.transform[model](built.data) : built.data;
                prepared.push({ sourceId: info.hasUuidId ? (row.id as string) : null, data: transformed, defer: built.defer });
            }

            if (info.hasUuidId) {
                const existing = prepared.filter((p) => premap.has(p.sourceId!));
                const fresh = prepared.filter((p) => !premap.has(p.sourceId!));
                for (const p of existing) {
                    const { id, ...rest } = p.data;
                    await info.delegate.update({ where: { id }, data: rest });
                    result.updated++;
                }
                await this.insert(info, fresh, result, ids, targetIds);
                const copied = prepared.filter((p) => ids.has(p.sourceId!));
                copiedSource.set(model, copied.map((p) => p.sourceId!));
                for (const p of copied) for (const [field, value] of Object.entries(p.defer)) deferred.push({ model, sourceId: p.sourceId!, field, value });
            } else {
                // Keyed by the organization (settings rows): upsert into the new organization's row.
                for (const p of prepared) {
                    const where = info.idFields.length === 1 ? { [info.idFields[0]]: p.data[info.idFields[0]] } : { [info.idFields.join('_')]: Object.fromEntries(info.idFields.map((f) => [f, p.data[f]])) };
                    const before = await info.delegate.findUnique({ where });
                    const update = Object.fromEntries(Object.entries(p.data).filter(([k]) => !info.idFields.includes(k)));
                    try {
                        await info.delegate.upsert({ where, create: p.data, update });
                        if (before) result.updated++;
                        else result.created++;
                    } catch (error) {
                        result.skipped++;
                        this.logger.warn(`copy ${model}: ${(error as Error).message.split('\n').pop()}`);
                    }
                }
            }
            done.add(model);
        }

        // Forward and same-model links, now that every row exists.
        const bySource = new Map<string, { model: string; data: Row }>();
        for (const d of deferred) {
            const target = ids.get(d.value);
            if (!target) continue;
            const key = `${d.model}:${d.sourceId}`;
            const entry = bySource.get(key) ?? { model: d.model, data: {} };
            entry.data[d.field] = target;
            bySource.set(key, entry);
        }
        for (const [key, { model, data }] of bySource) {
            const id = ids.get(key.slice(model.length + 1));
            if (!id) continue;
            await this.info(model)!.delegate.update({ where: { id }, data }).catch((error: Error) => this.logger.warn(`copy ${model} links: ${error.message.split('\n').pop()}`));
        }

        return { models: results, ids };
    }

    // ---------------------------------------------------------------------------------------------

    /** Removes the target's default rows of each model the source has rows of (children first). A default still in use stays. */
    private async clearDefaults(models: string[], sourceOrg: string, targetOrg: string) {
        for (const model of [...models].reverse()) {
            const info = this.info(model);
            if (!info?.orgField) continue;
            const live = info.hasDeletedAt ? { deleted_at: null } : {};
            if (!(await info.delegate.findFirst({ where: { organization_id: sourceOrg, ...live }, select: Object.fromEntries(info.idFields.map((f) => [f, true])) }))) continue;
            await (info.delegate as unknown as { deleteMany(args: object): Promise<unknown> })
                .deleteMany({ where: { organization_id: targetOrg } })
                .catch((error: Error) => this.logger.warn(`copy ${model}: defaults kept: ${error.message.split('\n').pop()}`));
        }
    }

    /** Live rows of the source: by organization, or (child tables) by the copied parent rows. Null when it cannot be scoped. */
    private async sourceRows(info: ModelInfo, sourceOrg: string, inSet: Set<string>, done: Set<string>, copied: Map<string, string[]>): Promise<Row[] | null> {
        const select = Object.fromEntries(info.columns.map((c) => [c.name, true]));
        const live = info.hasDeletedAt ? { deleted_at: null } : {};
        if (info.orgField) return info.delegate.findMany({ where: { organization_id: sourceOrg, ...live }, select });
        const parent = [...info.fks.entries()].find(([, fk]) => fk.required && inSet.has(fk.target) && done.has(fk.target));
        if (!parent) return null;
        const [field, fk] = parent;
        const parentIds = copied.get(fk.target) ?? [];
        const rows: Row[] = [];
        for (const part of chunk(parentIds, IN_CHUNK)) rows.push(...(await info.delegate.findMany({ where: { [field]: { in: part }, ...live }, select })));
        return rows;
    }

    /** The row as it is written in the new organization, the links set afterwards, or null to skip it. */
    private async build(
        info: ModelInfo,
        row: Row,
        input: CopyEngineInput,
        h: { ids: Map<string, string>; inSet: Set<string>; done: Set<string>; isGlobal: (model: string, id: string) => Promise<boolean>; replaceIds: (s: string) => string },
    ): Promise<{ data: Row; defer: Record<string, string> } | null> {
        const data: Row = {};
        const defer: Record<string, string> = {};
        for (const col of info.columns) {
            const value = row[col.name];
            const fk = info.fks.get(col.name);
            if (col.name === 'id' && info.hasUuidId) {
                data.id = h.ids.get(value as string);
                continue;
            }
            if (fk) {
                if (value === null || value === undefined) {
                    data[col.name] = null;
                    continue;
                }
                const v = value as string;
                const resolved = await this.link(fk, v, input, h);
                if (resolved === 'defer') {
                    if (fk.required) return null;
                    data[col.name] = null;
                    defer[col.name] = v;
                } else if (resolved === null) {
                    if (fk.required) return null;
                    data[col.name] = null;
                } else data[col.name] = resolved;
                continue;
            }
            data[col.name] = this.plain(col, value, input, h);
        }
        return { data, defer };
    }

    /** Where a foreign key points in the new organization: an id, 'defer' (set after the target is copied), or null. */
    private async link(
        fk: ForeignKey,
        v: string,
        input: CopyEngineInput,
        h: { ids: Map<string, string>; inSet: Set<string>; done: Set<string>; isGlobal: (model: string, id: string) => Promise<boolean> },
    ): Promise<string | 'defer' | null> {
        if (fk.target === 'Organization') return input.target_organization_id;
        if (fk.target === 'Membership') return h.ids.get(v) ?? (fk.required ? input.target_creator_membership_id : null);
        if (fk.target === 'User') return v === input.creator_user_id ? v : fk.required ? input.creator_user_id : null;
        if (h.inSet.has(fk.target)) {
            if (!h.done.has(fk.target)) return h.ids.has(v) || !(await h.isGlobal(fk.target, v)) ? 'defer' : v;
            if (h.ids.has(v)) return h.ids.get(v)!;
        }
        if (await h.isGlobal(fk.target, v)) return v;
        return null;
    }

    /** A non-key column: ids of copied rows inside text and JSON are rewritten; other people's memberships are cleared. */
    private plain(col: SchemaField, value: unknown, input: CopyEngineInput, h: { ids: Map<string, string>; replaceIds: (s: string) => string }): unknown {
        if (col.isUnique && !col.isRequired && col.type === 'String') return null; // globally unique (custom domain, token)
        if (col.type === 'Json') {
            if (value === null || value === undefined) return col.isRequired ? value : Prisma.DbNull;
            return JSON.parse(h.replaceIds(JSON.stringify(value)));
        }
        if (col.type !== 'String' || value === null || value === undefined) return value;
        if (col.isList) {
            const list = value as string[];
            if (col.name.endsWith('membership_ids')) return list.map((x) => h.ids.get(x)).filter((x): x is string => !!x);
            return list.map((x) => h.replaceIds(x));
        }
        const s = value as string;
        if (col.name.endsWith('user_id')) return s === input.creator_user_id ? s : col.isRequired ? input.creator_user_id : null;
        // A plain reference (`cover_document_id`, `deleted_by_membership_id`): kept only when what it names was copied.
        if (col.name.endsWith('_id') && FULL_UUID.test(s)) {
            const mapped = h.ids.get(s.toLowerCase());
            if (mapped) return mapped;
            if (!col.isRequired) return null;
            return col.name.endsWith('membership_id') ? input.target_creator_membership_id : s;
        }
        return h.replaceIds(s);
    }

    /** createMany, then match rows that collided with an existing default by a unique key and update those instead. */
    private async insert(info: ModelInfo, rows: { sourceId: string | null; data: Row }[], result: CopyModelResult, ids: Map<string, string>, targetIds: Set<string>) {
        for (const batch of chunk(rows, BATCH)) {
            try {
                await info.delegate.createMany({ data: batch.map((r) => r.data), skipDuplicates: true });
            } catch {
                // One bad row fails the batch: write them one by one so only that row is skipped.
                for (const r of batch) {
                    try {
                        await info.delegate.create({ data: r.data });
                    } catch (error) {
                        if (!this.isUniqueViolation(error)) this.logger.warn(`copy ${info.name}: ${(error as Error).message.split('\n').pop()}`);
                    }
                }
            }
            const written = new Set((await info.delegate.findMany({ where: { id: { in: batch.map((r) => r.data.id) } }, select: { id: true } })).map((r) => r.id as string));
            for (const r of batch) {
                if (written.has(r.data.id as string)) {
                    result.created++;
                    continue;
                }
                const existingId = await this.matchExisting(info, r.data, targetIds);
                if (existingId) {
                    const { id: _id, ...rest } = r.data;
                    await info.delegate.update({ where: { id: existingId }, data: rest }).catch(() => undefined);
                    ids.set(r.sourceId!, existingId);
                    targetIds.add(existingId);
                    result.updated++;
                } else {
                    ids.delete(r.sourceId!);
                    result.skipped++;
                }
            }
        }
    }

    /** The target row with the same unique key, when the key is scoped to the new organization. */
    private async matchExisting(info: ModelInfo, data: Row, targetIds: Set<string>): Promise<string | null> {
        for (const fields of info.uniques) {
            if (!fields.every((f) => data[f] !== null && data[f] !== undefined)) continue;
            if (!fields.some((f) => (f === 'organization_id' || info.fks.has(f)) && targetIds.has(data[f] as string))) continue;
            const found = await info.delegate.findFirst({ where: Object.fromEntries(fields.map((f) => [f, data[f]])), select: { id: true } });
            if (found) return found.id as string;
        }
        return null;
    }

    private isUniqueViolation(error: unknown) {
        return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
    }

    /** Models sorted so every required link points at a model copied before it. */
    private order(models: string[]): string[] {
        const set = new Set(models);
        const deps = new Map(models.map((m) => [m, [...this.info(m)!.fks.values()].filter((fk) => fk.required && set.has(fk.target) && fk.target !== m).map((fk) => fk.target)]));
        const out: string[] = [];
        const placed = new Set<string>();
        while (out.length < models.length) {
            const next = models.find((m) => !placed.has(m) && deps.get(m)!.every((d) => placed.has(d)));
            const pick = next ?? models.find((m) => !placed.has(m))!; // a cycle of required links: keep the given order
            out.push(pick);
            placed.add(pick);
        }
        return out;
    }

    private info(model: string): ModelInfo | null {
        const cached = this.infos.get(model);
        if (cached) return cached;
        if (!this.schema) this.schema = new Map(readSchema(schemaPath()).models.map((m) => [m.name, m]));
        const m = this.schema.get(model);
        const delegate = (this.prisma as unknown as Record<string, Delegate>)[lowerFirst(model)];
        if (!m || !delegate) {
            this.logger.warn(`copy: unknown model ${model}`);
            return null;
        }
        const columns = m.fields.filter((f) => f.kind === 'scalar' || f.kind === 'enum');
        const fks = new Map<string, ForeignKey>();
        for (const rel of m.fields.filter((f) => f.kind === 'object' && f.relationFromFields.length)) {
            for (const from of rel.relationFromFields) {
                const col = columns.find((c) => c.name === from);
                if (col) fks.set(from, { target: rel.type, required: col.isRequired });
            }
        }
        const idFields = m.fields.filter((f) => f.isId).map((f) => f.name);
        const info: ModelInfo = {
            name: model,
            delegate,
            columns,
            idFields,
            hasUuidId: idFields.length === 1 && idFields[0] === 'id' && columns.find((c) => c.name === 'id')?.type === 'String',
            orgField: columns.find((c) => c.name === 'organization_id'),
            fks,
            uniques: [...m.uniqueFields, ...columns.filter((c) => c.isUnique).map((c) => [c.name])],
            hasDeletedAt: columns.some((c) => c.name === 'deleted_at'),
        };
        this.infos.set(model, info);
        return info;
    }
}
