import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BoardPlugin, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { BOARD_PERMS, BoardsAccessService } from './boards-access.service';
import { BoardScriptsService } from './board-scripts.service';
import { codeHash } from '../engine/script-runner';
import { PLUGIN_STARTERS, starterByKey } from '../engine/plugin-starters';
import {
    CreatePluginDto, CreatePluginSchema, InstallStarterDto, PluginInputSpec, PluginInputSpecSchema, PluginListQuery, PluginRunDto, PluginUpsertDto, UpdatePluginDto,
} from '../dto/board-extensions.dto';
import { ScriptRunResponse } from '../interfaces/board-scripts.interface';

/** Managing plugins: publish libraries / tools for the organization (21 §18). */
export const PLUGINS_MANAGE_PERM = 'boards.libraries.manage';

/**
 * 21 §28 — organization plugins: Figma Plugin API scripts with typed inputs that members run from the editor's Plugins
 * menu or as a canvas tool (TOOLBAR). Plugins are organization-authored code, so running one needs only the Editor
 * role + `boards.boards.update`; creating or changing one needs `boards.libraries.manage` AND `boards.scripts.run`
 * (whoever writes plugin code could run any script). Runs use the same isolated worker as scripts.
 */
@Injectable()
export class BoardPluginsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly access: BoardsAccessService,
        private readonly scripts: BoardScriptsService,
        private readonly audit: AuditService,
    ) { }

    private canManage(ctx: OrgContext) {
        return ctx.can(PLUGINS_MANAGE_PERM) && ctx.can(BOARD_PERMS.scripts);
    }

    private assertManage(ctx: OrgContext) {
        if (!this.canManage(ctx)) {
            throw new ForbiddenException({ message: 'Managing plugins needs boards.libraries.manage and boards.scripts.run', code: 'permission_denied', permissions: [PLUGINS_MANAGE_PERM, BOARD_PERMS.scripts] });
        }
    }

    /** Members see enabled plugins without code; managers see everything (code included, to edit it). */
    private view(p: BoardPlugin, manager: boolean) {
        const base = {
            id: p.id, name: p.name, description: p.description, icon: p.icon, placement: p.placement, inputs: p.inputs as unknown as PluginInputSpec[],
            enabled: p.enabled, version: p.version, created_at: p.created_at, updated_at: p.updated_at,
        };
        return manager ? { ...base, code: p.code, created_by_membership_id: p.created_by_membership_id, updated_by_membership_id: p.updated_by_membership_id } : base;
    }

    private async find(ctx: OrgContext, id: string) {
        const plugin = await this.prisma.boardPlugin.findFirst({ where: { id, organization_id: ctx.organization_id } });
        if (!plugin) throw new NotFoundException({ message: 'Plugin not found', code: 'board_plugin_not_found' });
        return plugin;
    }

    private async assertNameFree(ctx: OrgContext, name: string, exceptId?: string) {
        const taken = await this.prisma.boardPlugin.findFirst({ where: { organization_id: ctx.organization_id, name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } });
        if (taken) throw new ConflictException({ message: `A plugin named "${name}" already exists`, code: 'board_plugin_name_taken' });
    }

    async list(ctx: OrgContext, q: PluginListQuery = {}) {
        const manager = this.canManage(ctx);
        const enabled = manager ? q.enabled : true;
        const rows = await this.prisma.boardPlugin.findMany({
            where: { organization_id: ctx.organization_id, ...(enabled !== undefined ? { enabled } : {}), ...(q.placement ? { placement: q.placement } : {}) },
            orderBy: [{ placement: 'asc' }, { name: 'asc' }],
        });
        return { items: rows.map((p) => this.view(p, manager)), can_manage: manager };
    }

    async get(ctx: OrgContext, id: string) {
        const plugin = await this.find(ctx, id);
        const manager = this.canManage(ctx);
        if (!plugin.enabled && !manager) throw new NotFoundException({ message: 'Plugin not found', code: 'board_plugin_not_found' });
        return this.view(plugin, manager);
    }

    starters() {
        return PLUGIN_STARTERS.map((s) => ({ ...s }));
    }

    async create(ctx: OrgContext, dto: CreatePluginDto) {
        this.assertManage(ctx);
        await this.assertNameFree(ctx, dto.name);
        const plugin = await this.prisma.boardPlugin.create({
            data: {
                organization_id: ctx.organization_id, name: dto.name, description: dto.description ?? null, icon: dto.icon ?? null, placement: dto.placement,
                code: dto.code, inputs: dto.inputs as unknown as Prisma.InputJsonValue, enabled: dto.enabled,
                created_by_membership_id: ctx.membership_id, updated_by_membership_id: ctx.membership_id,
            },
        });
        await this.audit.record(ctx, 'board_plugin.created', { resource_type: 'board_plugin', resource_id: plugin.id, metadata: { name: plugin.name, placement: plugin.placement, code_hash: codeHash(plugin.code), inputs: (dto.inputs ?? []).length } });
        return this.view(plugin, true);
    }

    async installStarter(ctx: OrgContext, dto: InstallStarterDto) {
        const starter = starterByKey(dto.key);
        if (!starter) throw new NotFoundException({ message: `Unknown starter ${dto.key}`, code: 'board_plugin_starter_not_found' });
        return this.create(ctx, CreatePluginSchema.parse({ name: dto.name ?? starter.name, description: starter.description, icon: starter.icon, placement: starter.placement, code: starter.code, inputs: starter.inputs }));
    }

    async update(ctx: OrgContext, id: string, dto: UpdatePluginDto) {
        this.assertManage(ctx);
        const current = await this.find(ctx, id);
        if (dto.name && dto.name.toLowerCase() !== current.name.toLowerCase()) await this.assertNameFree(ctx, dto.name, id);
        const codeChanged = dto.code !== undefined && dto.code !== current.code;
        const inputsChanged = dto.inputs !== undefined && JSON.stringify(dto.inputs) !== JSON.stringify(current.inputs);
        const plugin = await this.prisma.boardPlugin.update({
            where: { id },
            data: {
                ...(dto.name !== undefined && { name: dto.name }),
                ...(dto.description !== undefined && { description: dto.description }),
                ...(dto.icon !== undefined && { icon: dto.icon }),
                ...(dto.placement !== undefined && { placement: dto.placement }),
                ...(dto.code !== undefined && { code: dto.code }),
                ...(dto.inputs !== undefined && { inputs: dto.inputs as unknown as Prisma.InputJsonValue }),
                ...(dto.enabled !== undefined && { enabled: dto.enabled }),
                ...((codeChanged || inputsChanged) && { version: { increment: 1 } }),
                updated_by_membership_id: ctx.membership_id,
            },
        });
        const changes = Object.keys(dto).filter((k) => k !== 'code');
        await this.audit.record(ctx, 'board_plugin.updated', {
            resource_type: 'board_plugin', resource_id: id,
            metadata: { name: plugin.name, changes: codeChanged ? [...changes, 'code'] : changes, version: plugin.version, ...(codeChanged ? { code_hash_before: codeHash(current.code), code_hash: codeHash(plugin.code) } : {}) },
        });
        return this.view(plugin, true);
    }

    async remove(ctx: OrgContext, id: string) {
        this.assertManage(ctx);
        const plugin = await this.find(ctx, id);
        await this.prisma.boardPlugin.delete({ where: { id } });
        await this.audit.record(ctx, 'board_plugin.deleted', { resource_type: 'board_plugin', resource_id: id, metadata: { name: plugin.name, code_hash: codeHash(plugin.code) } });
        return { id };
    }

    /** MCP: create (no plugin_id, or from a starter) or update (plugin_id). */
    async upsert(ctx: OrgContext, dto: PluginUpsertDto) {
        const { plugin_id, starter, ...fields } = dto;
        if (plugin_id) {
            if (starter) throw new BadRequestException({ message: 'A starter installs a new plugin; leave plugin_id out', code: 'validation_error' });
            const changes = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) as UpdatePluginDto;
            if (!Object.keys(changes).length) throw new BadRequestException({ message: 'Nothing to change', code: 'validation_error' });
            return this.update(ctx, plugin_id, changes);
        }
        if (starter) return this.installStarter(ctx, { key: starter, name: fields.name });
        const parsed = CreatePluginSchema.safeParse(fields);
        if (!parsed.success) throw new BadRequestException({ message: parsed.error.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; '), code: 'validation_error' });
        return this.create(ctx, parsed.data);
    }

    /** Values for one run: declared inputs only, typed, defaults filled in (21 §28). */
    validateInputs(specs: PluginInputSpec[], values: Record<string, unknown>): Record<string, unknown> {
        const out: Record<string, unknown> = {};
        const errors: string[] = [];
        const known = new Set(specs.map((s) => s.key));
        for (const key of Object.keys(values)) if (!known.has(key)) errors.push(`${key}: not an input of this plugin`);
        for (const spec of specs) {
            const raw = values[spec.key] === undefined || values[spec.key] === null ? spec.default : values[spec.key];
            if (raw === undefined) {
                out[spec.key] = spec.type === 'boolean' ? false : spec.type === 'number' ? null : '';
                continue;
            }
            switch (spec.type) {
                case 'text':
                    if (typeof raw !== 'string' || raw.length > 20_000) errors.push(`${spec.label}: text up to 20000 characters`);
                    else out[spec.key] = raw;
                    break;
                case 'number': {
                    const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
                    if (typeof n !== 'number' || !Number.isFinite(n)) errors.push(`${spec.label}: a number`);
                    else out[spec.key] = n;
                    break;
                }
                case 'boolean':
                    if (typeof raw === 'boolean') out[spec.key] = raw;
                    else if (raw === 'true' || raw === 'false') out[spec.key] = raw === 'true';
                    else errors.push(`${spec.label}: true or false`);
                    break;
                case 'color':
                    if (typeof raw !== 'string' || !/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(raw)) errors.push(`${spec.label}: a hex color such as #3B82F6`);
                    else out[spec.key] = raw.toUpperCase();
                    break;
                case 'select':
                    if (typeof raw !== 'string' || !(spec.options ?? []).includes(raw)) errors.push(`${spec.label}: one of ${(spec.options ?? []).join(', ')}`);
                    else out[spec.key] = raw;
                    break;
            }
        }
        if (errors.length) throw new BadRequestException({ message: `Check the plugin inputs — ${errors.join('; ')}`, code: 'board_plugin_inputs_invalid', errors });
        return out;
    }

    /** POST /boards/:id/plugins/:pluginId/run — the Editor role + boards.boards.update (no boards.scripts.run). */
    async run(ctx: OrgContext, boardId: string, pluginId: string, dto: PluginRunDto): Promise<ScriptRunResponse & { plugin: { id: string; name: string; version: number } }> {
        const plugin = await this.find(ctx, pluginId);
        if (!plugin.enabled) throw new BadRequestException({ message: 'This plugin is turned off', code: 'board_plugin_disabled' });
        const { board, caps } = await this.access.get(ctx, boardId);
        this.access.assert(caps, 'can_edit', 'Running a plugin needs the Editor role on this board', 'board_read_only');
        const specs = ((plugin.inputs as unknown as unknown[]) ?? []).map((s) => PluginInputSpecSchema.safeParse(s)).filter((r) => r.success).map((r) => r.data as PluginInputSpec);
        const inputs = this.validateInputs(specs, dto.inputs ?? {});
        const res = await this.scripts.execute(ctx, board, caps, { code: plugin.code, page: dto.page, inputs, selection: dto.selection });
        await this.audit.record(ctx, 'board.plugin_run', {
            resource_type: 'board', resource_id: board.id,
            metadata: { plugin_id: plugin.id, plugin_name: plugin.name, plugin_version: plugin.version, ok: res.ok, duration_ms: res.duration_ms, changed_nodes: res.changed_nodes, code_hash: codeHash(plugin.code), ...(res.error ? { error: `${res.error.name}: ${res.error.message}`.slice(0, 300) } : {}) },
        });
        return { ...res, plugin: { id: plugin.id, name: plugin.name, version: plugin.version } };
    }
}
