import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ModuleKey, PermissionEffect, Prisma, RoleStatus, RoleType, ScopeType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { orderBy, paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { slugify } from '@/modules/auth/services/organization-setup.service';
import { AdminAccessService, OWNER_PERMISSION, USER_SELECT } from '../shared/admin-access.service';
import { CreateRoleDto, DeleteRoleInput, RolePermissionInput, RoleQuery, UpdateRoleDto } from './dto/role.dto';
import { isUniqueViolation } from '@/core/databases/prisma/prisma-errors.utils';

const MODULE = ModuleKey.ADMINISTRATION;
const CUSTOM_TYPES: RoleType[] = [RoleType.ORGANIZATION, RoleType.BRANCH, RoleType.TEAM, RoleType.PROJECT];
const PERMISSION_SELECT = { key: true, module: true, resource: true, action: true, is_sensitive: true, description: true } as const;

/**
 * Roles (01 §44–45, §109–112). System templates (organization_id null) are platform-wide and assigned directly; an
 * organization can change a template's permissions for itself (RoleTemplateOverride, applied immediately, resettable)
 * or clone it into a custom role. A custom role starts as DRAFT (grants nothing), publishing snapshots a RoleVersion.
 * Editors can only ALLOW permissions they hold themselves (privilege escalation rule).
 */
@Injectable()
export class RolesService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly authorization: AuthorizationService,
        private readonly access: AdminAccessService,
    ) { }

    /** Active assignments of a role inside this organization (templates are shared across organizations). */
    private assignmentCountWhere(ctx: OrgContext): Prisma.RoleAssignmentWhereInput {
        return {
            revoked_at: null,
            OR: [{ membership: { organization_id: ctx.organization_id } }, { service_account: { organization_id: ctx.organization_id } }],
        };
    }

    async findAll(ctx: OrgContext, query: RoleQuery) {
        const ownership: Prisma.RoleWhereInput =
            query.source === 'templates' ? { organization_id: null } : query.source === 'custom' ? { organization_id: ctx.organization_id } : { OR: [{ organization_id: null }, { organization_id: ctx.organization_id }] };
        const where: Prisma.RoleWhereInput = {
            AND: [ownership, query.search ? { OR: [{ name: { contains: query.search, mode: 'insensitive' } }, { description: { contains: query.search, mode: 'insensitive' } }] } : {}],
            ...(query.type && { type: query.type }),
            ...(query.status && { status: query.status }),
        };
        const [items, total] = await Promise.all([
            this.prisma.role.findMany({
                where,
                ...skipTake(query),
                orderBy: [{ organization_id: { sort: 'asc', nulls: 'first' } }, orderBy(query, ['name', 'created_at', 'updated_at'], 'name')],
                include: { _count: { select: { permissions: true, assignments: { where: this.assignmentCountWhere(ctx) } } } },
            }),
            this.prisma.role.count({ where }),
        ]);
        const overrides = await this.authorization.templateOverrides(ctx.organization_id, items.filter((r) => r.organization_id === null).map((r) => r.id));
        return paginate(
            items.map((r) => {
                const override = overrides.get(r.id);
                return { ...r, is_template: r.organization_id === null, is_customized: !!override, ...(override && { _count: { ...r._count, permissions: override.length } }) };
            }),
            total,
            query,
        );
    }

    async findOne(ctx: OrgContext, id: string) {
        const role = await this.prisma.role.findFirst({
            where: { id, OR: [{ organization_id: null }, { organization_id: ctx.organization_id }] },
            include: {
                permissions: { include: { permission: { select: PERMISSION_SELECT } } },
                versions: { orderBy: { version: 'desc' }, take: 20, select: { id: true, version: true, note: true, published_at: true, published_by: { select: { id: true, user: { select: { display_name: true, email: true } } } } } },
                _count: { select: { assignments: { where: this.assignmentCountWhere(ctx) } } },
            },
        });
        if (!role) throw new NotFoundException({ message: 'Role not found', code: 'role_not_found' });
        const template = role.template_role_id ? await this.prisma.role.findUnique({ where: { id: role.template_role_id }, select: { id: true, name: true } }) : null;
        const is_template = role.organization_id === null;
        // A template this organization edited shows (and grants) the organization's set (01 §111).
        const override = is_template
            ? await this.prisma.roleTemplateOverride.findUnique({
                where: { organization_id_role_id: { organization_id: ctx.organization_id, role_id: id } },
                select: { updated_at: true, permissions: { select: { permission_id: true, effect: true, permission: { select: PERMISSION_SELECT } } } },
            })
            : null;
        const permissions = override ? override.permissions.map((p) => ({ role_id: id, conditions: null, max_scope_type: null, ...p })) : role.permissions;
        return { ...role, permissions, is_template, is_editable: !is_template || role.type !== RoleType.SYSTEM, is_customized: !!override, customized_at: override?.updated_at ?? null, template };
    }

    /** One published version of a role: the snapshot of its name, scope and permissions at publish time. */
    async findVersion(ctx: OrgContext, id: string, version: number) {
        const role = await this.prisma.role.findFirst({ where: { id, OR: [{ organization_id: null }, { organization_id: ctx.organization_id }] }, select: { id: true } });
        if (!role) throw new NotFoundException({ message: 'Role not found', code: 'role_not_found' });
        const snapshot = await this.prisma.roleVersion.findUnique({
            where: { role_id_version: { role_id: id, version } },
            select: { id: true, role_id: true, version: true, name: true, description: true, default_scope: true, modules: true, permissions: true, note: true, published_at: true, published_by: { select: { id: true, user: { select: { display_name: true, email: true } } } } },
        });
        if (!snapshot) throw new NotFoundException({ message: 'Role version not found', code: 'role_version_not_found' });
        return snapshot;
    }

    async create(ctx: OrgContext, dto: CreateRoleDto) {
        let permissions: RolePermissionInput[] = dto.permissions ?? [];
        let template: Awaited<ReturnType<RolesService['findOne']>> | null = null;
        if (dto.template_role_id) {
            template = await this.findOne(ctx, dto.template_role_id);
            if (template.type === RoleType.CUSTOMER_PORTAL) throw new BadRequestException({ message: 'Customer portal roles cannot be cloned here', code: 'role_not_clonable' });
            if (!dto.permissions) permissions = template.permissions.map((p) => ({ key: p.permission.key, effect: p.effect }));
        }
        const type = dto.type ?? (template && CUSTOM_TYPES.includes(template.type) ? template.type : RoleType.ORGANIZATION);
        if (!CUSTOM_TYPES.includes(type)) throw new BadRequestException({ message: 'Custom roles are organization, branch, team or project roles', code: 'invalid_role_type' });
        const resolved = await this.resolvePermissions(ctx, permissions);

        try {
            const role = await this.prisma.$transaction(async (tx) => {
                const created = await tx.role.create({
                    data: {
                        organization_id: ctx.organization_id,
                        name: dto.name,
                        slug: await this.uniqueSlug(tx, ctx, dto.name),
                        description: dto.description ?? template?.description ?? null,
                        type,
                        status: RoleStatus.DRAFT,
                        is_system: false,
                        template_role_id: template?.id ?? null,
                        default_scope: dto.default_scope ?? template?.default_scope ?? ScopeType.ORGANIZATION,
                        modules: dto.modules ?? template?.modules ?? [],
                        version: 0,
                    },
                });
                if (resolved.length) await tx.rolePermission.createMany({ data: resolved.map((p) => ({ role_id: created.id, permission_id: p.permission_id, effect: p.effect })) });
                return created;
            });
            await this.audit.record(ctx, 'role.created', { resource_type: 'role', resource_id: role.id, metadata: { name: role.name, template_role_id: template?.id ?? null, permissions: resolved.length } });
            this.events.publish(ctx, { event_key: 'users.role.created', module: MODULE, entity_kind: 'role', entity_id: role.id, payload: { name: role.name } });
            return this.findOne(ctx, role.id);
        } catch (error) {
            this.rethrowUnique(error);
        }
    }

    async update(ctx: OrgContext, id: string, dto: UpdateRoleDto) {
        const role = await this.visibleRole(ctx, id);
        if (role.organization_id === null) return this.customizeTemplate(ctx, role, dto);
        const before = await this.ownRole(ctx, id);
        if (before.status === RoleStatus.DEPRECATED) throw new ConflictException({ message: 'Deprecated roles cannot be edited', code: 'role_deprecated' });
        if (dto.type && !CUSTOM_TYPES.includes(dto.type)) throw new BadRequestException({ message: 'Custom roles are organization, branch, team or project roles', code: 'invalid_role_type' });
        const resolved = dto.permissions ? await this.resolvePermissions(ctx, dto.permissions, before.permissions.map((p) => p.permission.key)) : null;
        const { permissions: _ignored, ...fields } = dto;
        try {
            await this.prisma.$transaction(async (tx) => {
                await tx.role.update({ where: { id }, data: fields });
                if (resolved) {
                    await tx.rolePermission.deleteMany({ where: { role_id: id } });
                    if (resolved.length) await tx.rolePermission.createMany({ data: resolved.map((p) => ({ role_id: id, permission_id: p.permission_id, effect: p.effect })) });
                }
            });
        } catch (error) {
            this.rethrowUnique(error);
        }
        // Published roles apply immediately to everyone holding them.
        if (before.status === RoleStatus.PUBLISHED) await this.authorization.invalidate(ctx.organization_id);
        const beforeKeys = before.permissions.map((p) => `${p.effect === 'DENY' ? '!' : ''}${p.permission.key}`);
        const afterKeys = resolved?.map((p) => `${p.effect === 'DENY' ? '!' : ''}${p.key}`);
        await this.audit.record(ctx, 'role.updated', {
            resource_type: 'role', resource_id: id,
            metadata: {
                before: { name: before.name, description: before.description, default_scope: before.default_scope },
                after: fields,
                ...(afterKeys && { added: afterKeys.filter((k) => !beforeKeys.includes(k)), removed: beforeKeys.filter((k) => !afterKeys.includes(k)) }),
            },
        });
        this.events.publish(ctx, { event_key: 'users.role.updated', module: MODULE, entity_kind: 'role', entity_id: id, payload: { name: dto.name ?? before.name } });
        return this.findOne(ctx, id);
    }

    async publish(ctx: OrgContext, id: string, note?: string) {
        const role = await this.ownRole(ctx, id);
        if (role.status === RoleStatus.DEPRECATED) throw new ConflictException({ message: 'Deprecated roles cannot be published', code: 'role_deprecated' });
        const version = (role.version ?? 0) + 1;
        await this.prisma.$transaction(async (tx) => {
            await tx.role.update({ where: { id }, data: { status: RoleStatus.PUBLISHED, version, published_at: new Date() } });
            await tx.roleVersion.create({
                data: {
                    role_id: id,
                    version,
                    name: role.name,
                    description: role.description,
                    default_scope: role.default_scope,
                    modules: role.modules,
                    permissions: role.permissions.map((p) => ({ permission_key: p.permission.key, effect: p.effect, conditions: p.conditions })) as Prisma.InputJsonValue,
                    restrictions: (role.restrictions ?? undefined) as Prisma.InputJsonValue,
                    note: note ?? null,
                    published_by_membership_id: ctx.membership_id,
                },
            });
        });
        await this.authorization.invalidate(ctx.organization_id);
        await this.audit.record(ctx, 'role.published', { resource_type: 'role_version', resource_id: id, metadata: { role_id: id, name: role.name, version, note: note ?? null } });
        this.events.publish(ctx, { event_key: 'users.role.published', module: MODULE, entity_kind: 'role', entity_id: id, payload: { name: role.name, version } });
        return this.findOne(ctx, id);
    }

    async deprecate(ctx: OrgContext, id: string) {
        const role = await this.ownRole(ctx, id);
        if (role.status === RoleStatus.DEPRECATED) return this.findOne(ctx, id);
        await this.prisma.role.update({ where: { id }, data: { status: RoleStatus.DEPRECATED } });
        await this.authorization.invalidate(ctx.organization_id);
        await this.audit.record(ctx, 'role.deprecated', { resource_type: 'role', resource_id: id, metadata: { name: role.name } });
        this.events.publish(ctx, { event_key: 'users.role.deprecated', module: MODULE, entity_kind: 'role', entity_id: id, payload: { name: role.name } });
        return this.findOne(ctx, id);
    }

    /** Assignments of a role that still grant something (not revoked, not ended), in this organization. */
    private liveAssignmentsWhere(ctx: OrgContext, roleId: string): Prisma.RoleAssignmentWhereInput {
        return { role_id: roleId, revoked_at: null, OR: [{ valid_until: null }, { valid_until: { gt: new Date() } }], AND: [this.assignmentCountWhere(ctx)] };
    }

    /**
     * What deleting a custom role would touch (01 §110): the members and service accounts holding it (with their scope), pending
     * invitations offering it, SSO group mappings granting it and customer portal members on it.
     */
    async usage(ctx: OrgContext, id: string) {
        const role = await this.ownRole(ctx, id);
        const [assignments, invitations, ssoGroupMappings, portalMembers] = await Promise.all([
            this.prisma.roleAssignment.findMany({
                where: this.liveAssignmentsWhere(ctx, id),
                orderBy: { created_at: 'asc' },
                select: {
                    id: true, scope_type: true, scope_id: true, valid_until: true, sso_configuration_id: true,
                    membership: { select: { id: true, status: true, user: { select: USER_SELECT } } },
                    service_account: { select: { id: true, name: true } },
                },
            }),
            this.prisma.invitation.count({ where: { organization_id: ctx.organization_id, role_id: id, status: 'PENDING' } }),
            this.prisma.ssoGroupMapping.count({ where: { role_id: id } }),
            this.prisma.customerPortalMembership.count({ where: { organization_id: ctx.organization_id, role_id: id } }),
        ]);
        const labels = await this.scopeLabels(ctx, assignments);
        return {
            role: { id: role.id, name: role.name, type: role.type, status: role.status },
            assignments: assignments.map((a) => ({
                id: a.id,
                scope_type: a.scope_type,
                scope_id: a.scope_id,
                scope_label: a.scope_id ? labels.get(a.scope_id) ?? null : null,
                valid_until: a.valid_until,
                from_sso: !!a.sso_configuration_id,
                membership: a.membership,
                service_account: a.service_account,
            })),
            pending_invitations: invitations,
            sso_group_mappings: ssoGroupMappings,
            customer_portal_members: portalMembers,
        };
    }

    /** Names of the branches, teams, projects and customers assignments are scoped to. */
    private async scopeLabels(ctx: OrgContext, rows: { scope_type: ScopeType; scope_id: string | null }[]) {
        const ids = (types: ScopeType[]) => [...new Set(rows.filter((r) => r.scope_id && types.includes(r.scope_type)).map((r) => r.scope_id!))];
        const org = ctx.organization_id;
        const [branches, teams, projects, customers] = await Promise.all([
            this.prisma.branch.findMany({ where: { organization_id: org, id: { in: ids([ScopeType.BRANCH, ScopeType.BRANCH_HIERARCHY]) } }, select: { id: true, name: true } }),
            this.prisma.team.findMany({ where: { organization_id: org, id: { in: ids([ScopeType.TEAM]) } }, select: { id: true, name: true } }),
            this.prisma.project.findMany({ where: { organization_id: org, id: { in: ids([ScopeType.PROJECT]) } }, select: { id: true, name: true } }),
            this.prisma.crmCompany.findMany({ where: { organization_id: org, id: { in: ids([ScopeType.CUSTOMER]) } }, select: { id: true, name: true } }),
        ]);
        return new Map([...branches, ...teams, ...projects, ...customers].map((x) => [x.id, x.name]));
    }

    /**
     * Delete a custom role (01 §110). Everyone who holds it gets the replacement chosen for them (same scope and end date) or
     * loses it (`role_id: null`); pending invitations move to `invitation_role_id` or are cancelled. Every live assignment needs
     * a decision, so nobody silently loses access. The role, its versions, permissions and SSO group mappings are deleted.
     */
    async remove(ctx: OrgContext, id: string, dto: DeleteRoleInput) {
        const role = await this.ownRole(ctx, id);
        const [live, invitations, portalMembers] = await Promise.all([
            this.prisma.roleAssignment.findMany({ where: this.liveAssignmentsWhere(ctx, id), select: { id: true, membership_id: true, service_account_id: true, scope_type: true, scope_id: true, valid_until: true, reason: true } }),
            this.prisma.invitation.count({ where: { organization_id: ctx.organization_id, role_id: id, status: 'PENDING' } }),
            this.prisma.customerPortalMembership.count({ where: { organization_id: ctx.organization_id, role_id: id } }),
        ]);
        if (portalMembers > 0) throw new ConflictException({ message: `${portalMembers} customer portal members use this role. Give them another role first.`, code: 'role_in_use_portal', count: portalMembers });

        const decisions = new Map(dto.assignments.map((d) => [d.assignment_id, d.role_id]));
        const unknown = dto.assignments.filter((d) => !live.some((a) => a.id === d.assignment_id)).map((d) => d.assignment_id);
        if (unknown.length) throw new BadRequestException({ message: 'Some assignments are not active assignments of this role', code: 'role_assignment_not_found', assignment_ids: unknown });
        const missing = live.filter((a) => !decisions.has(a.id)).map((a) => a.id);
        if (missing.length) throw new ConflictException({ message: `${live.length} members or service accounts hold this role. Choose a new role for each, or remove it from them.`, code: 'role_in_use', assignment_ids: missing });
        if (invitations > 0 && dto.invitation_role_id === undefined) {
            throw new ConflictException({ message: `${invitations} pending invitations offer this role. Pick the role they offer instead, or cancel them.`, code: 'role_in_use_invitations', count: invitations });
        }

        // Replacement roles: published, assignable and not wider than the caller (privilege escalation rule).
        const targets = [...new Set([...decisions.values(), dto.invitation_role_id].filter((v): v is string => !!v))];
        if (targets.includes(id)) throw new BadRequestException({ message: 'Pick a different role than the one being deleted', code: 'role_replacement_same' });
        if (targets.length && !ctx.can('users.roles.assign')) throw new ForbiddenException({ message: 'Moving members to another role needs users.roles.assign', code: 'permission_denied', permissions: ['users.roles.assign'] });
        const replacement = new Map(await Promise.all(targets.map(async (t) => [t, await this.access.assertAssignableRole(ctx, t)] as const)));

        // Never leave the organization without an owner.
        const full = await this.access.findRole(ctx, id);
        if (this.access.grantsOwnership(full)) {
            const owners = await this.access.ownerMembershipIds(ctx.organization_id);
            const losing = new Set(live.filter((a) => a.membership_id && a.scope_type === ScopeType.ORGANIZATION && !(decisions.get(a.id) && this.access.grantsOwnership(replacement.get(decisions.get(a.id)!)!))).map((a) => a.membership_id!));
            const stillOwners = await Promise.all(owners.map(async (m) => {
                if (!losing.has(m)) return true;
                const other = await this.prisma.roleAssignment.count({ where: { membership_id: m, role_id: { not: id }, scope_type: ScopeType.ORGANIZATION, revoked_at: null, role: { permissions: { some: { effect: 'ALLOW', permission: { key: OWNER_PERMISSION } } } } } });
                return other > 0;
            }));
            if (!stillOwners.some(Boolean)) throw new ConflictException({ message: 'The organization needs at least one owner. Make someone else an owner first.', code: 'last_owner' });
        }

        let moved = 0;
        let removed = 0;
        await this.prisma.$transaction(async (tx) => {
            for (const a of live) {
                const target = decisions.get(a.id) ?? null;
                if (!target) { removed++; continue; }
                const holder = a.membership_id ? { membership_id: a.membership_id } : { service_account_id: a.service_account_id };
                const exists = await tx.roleAssignment.findFirst({ where: { ...holder, role_id: target, scope_type: a.scope_type, scope_id: a.scope_id, revoked_at: null }, select: { id: true } });
                if (!exists) {
                    await tx.roleAssignment.create({ data: { ...holder, role_id: target, scope_type: a.scope_type, scope_id: a.scope_id, valid_until: a.valid_until, reason: a.reason ?? `Replaces deleted role ${role.name}`, granted_by_user_id: ctx.user_id } });
                }
                moved++;
            }
            if (invitations > 0) {
                await tx.invitation.updateMany({
                    where: { organization_id: ctx.organization_id, role_id: id, status: 'PENDING' },
                    data: dto.invitation_role_id ? { role_id: dto.invitation_role_id } : { status: 'CANCELLED' },
                });
            }
            // Cascades: permissions, versions, template overrides, SSO group mappings and the (old) assignments.
            await tx.role.delete({ where: { id } });
        });
        await this.authorization.invalidate(ctx.organization_id);
        const metadata = {
            name: role.name, moved, removed,
            replacements: [...replacement.values()].map((r) => ({ id: r.id, name: r.name })),
            invitations: invitations ? { count: invitations, action: dto.invitation_role_id ? 'moved' : 'cancelled', role_id: dto.invitation_role_id ?? null } : null,
        };
        await this.audit.record(ctx, 'role.deleted', { resource_type: 'role', resource_id: id, metadata: { ...metadata, sensitive: true } });
        this.events.publish(ctx, { event_key: 'users.role.deleted', module: MODULE, entity_kind: 'role', entity_id: id, payload: metadata });
        return { success: true as const, moved, removed, invitations_moved: dto.invitation_role_id ? invitations : 0, invitations_cancelled: dto.invitation_role_id ? 0 : invitations };
    }

    /**
     * 01 §111 — change the permissions of a system role for this organization only. Takes effect immediately for
     * everyone holding it here (templates are always published); other organizations keep the defaults. Name,
     * description, scope and type stay the template's. The Owner role always has every permission and cannot change.
     */
    private async customizeTemplate(ctx: OrgContext, role: Awaited<ReturnType<RolesService['visibleRole']>>, dto: UpdateRoleDto) {
        if (role.type === RoleType.SYSTEM) throw new ForbiddenException({ message: 'The Owner role always has every permission and cannot be changed.', code: 'role_template_locked' });
        const { permissions, ...fields } = dto;
        if (Object.values(fields).some((v) => v !== undefined)) throw new BadRequestException({ message: 'Only the permissions of a system role can be changed. Clone it to rename it or change its scope.', code: 'role_template_fields_read_only' });
        if (!permissions) return this.findOne(ctx, role.id);
        const current = (await this.access.findRole(ctx, role.id)).permissions.map((p) => ({ key: p.permission.key, effect: p.effect }));
        const resolved = await this.resolvePermissions(ctx, permissions, current.map((p) => p.key));
        await this.prisma.$transaction(async (tx) => {
            const override = await tx.roleTemplateOverride.upsert({
                where: { organization_id_role_id: { organization_id: ctx.organization_id, role_id: role.id } },
                create: { organization_id: ctx.organization_id, role_id: role.id, updated_by_membership_id: ctx.membership_id },
                update: { updated_by_membership_id: ctx.membership_id, updated_at: new Date() },
                select: { id: true },
            });
            await tx.roleTemplateOverridePermission.deleteMany({ where: { override_id: override.id } });
            if (resolved.length) await tx.roleTemplateOverridePermission.createMany({ data: resolved.map((p) => ({ override_id: override.id, permission_id: p.permission_id, effect: p.effect })) });
        });
        await this.authorization.invalidate(ctx.organization_id);
        const beforeKeys = current.map((p) => `${p.effect === 'DENY' ? '!' : ''}${p.key}`);
        const afterKeys = resolved.map((p) => `${p.effect === 'DENY' ? '!' : ''}${p.key}`);
        await this.audit.record(ctx, 'role.template_customized', {
            resource_type: 'role', resource_id: role.id,
            metadata: { name: role.name, added: afterKeys.filter((k) => !beforeKeys.includes(k)), removed: beforeKeys.filter((k) => !afterKeys.includes(k)) },
        });
        this.events.publish(ctx, { event_key: 'users.role.updated', module: MODULE, entity_kind: 'role', entity_id: role.id, payload: { name: role.name } });
        return this.findOne(ctx, role.id);
    }

    /** Drop this organization's changes to a system role: it grants the platform defaults again. */
    async resetTemplate(ctx: OrgContext, id: string) {
        const role = await this.visibleRole(ctx, id);
        if (role.organization_id !== null) throw new BadRequestException({ message: 'Only system roles can be reset to their defaults', code: 'role_not_template' });
        const { count } = await this.prisma.roleTemplateOverride.deleteMany({ where: { organization_id: ctx.organization_id, role_id: id } });
        if (count) {
            await this.authorization.invalidate(ctx.organization_id);
            await this.audit.record(ctx, 'role.template_reset', { resource_type: 'role', resource_id: id, metadata: { name: role.name } });
            this.events.publish(ctx, { event_key: 'users.role.updated', module: MODULE, entity_kind: 'role', entity_id: id, payload: { name: role.name } });
        }
        return this.findOne(ctx, id);
    }

    private async visibleRole(ctx: OrgContext, id: string) {
        const role = await this.prisma.role.findFirst({ where: { id, OR: [{ organization_id: null }, { organization_id: ctx.organization_id }] }, select: { id: true, name: true, type: true, organization_id: true } });
        if (!role) throw new NotFoundException({ message: 'Role not found', code: 'role_not_found' });
        return role;
    }

    /** Organization-owned role (templates are changed through customizeTemplate, never published or deprecated). */
    private async ownRole(ctx: OrgContext, id: string) {
        const role = await this.prisma.role.findFirst({
            where: { id, OR: [{ organization_id: null }, { organization_id: ctx.organization_id }] },
            include: { permissions: { include: { permission: { select: { key: true } } } } },
        });
        if (!role) throw new NotFoundException({ message: 'Role not found', code: 'role_not_found' });
        if (role.organization_id === null) throw new ForbiddenException({ message: 'System roles are always published. Edit their permissions directly, or clone them.', code: 'role_template_read_only' });
        return role;
    }

    /**
     * Map keys to permission ids. New ALLOW keys must be held by the editor; keys already in the role
     * (inherited from a template) may stay even if the editor lacks them.
     */
    private async resolvePermissions(ctx: OrgContext, input: RolePermissionInput[], keep: string[] = []) {
        const byKey = new Map<string, PermissionEffect>();
        for (const p of input) byKey.set(p.key, p.effect ?? PermissionEffect.ALLOW);
        const keys = [...byKey.keys()];
        const rows = await this.prisma.permission.findMany({ where: { key: { in: keys } }, select: { id: true, key: true } });
        const unknown = keys.filter((k) => !rows.some((r) => r.key === k));
        if (unknown.length) throw new BadRequestException({ message: `Unknown permission keys: ${unknown.slice(0, 5).join(', ')}`, code: 'unknown_permission' });
        this.access.assertHoldsAll(ctx, keys.filter((k) => byKey.get(k) === PermissionEffect.ALLOW && !keep.includes(k)));
        return rows.map((r) => ({ permission_id: r.id, key: r.key, effect: byKey.get(r.key) as PermissionEffect }));
    }

    private async uniqueSlug(tx: Prisma.TransactionClient, ctx: OrgContext, name: string) {
        const base = slugify(name) || 'role';
        let slug = base;
        for (let i = 2; await tx.role.findFirst({ where: { organization_id: ctx.organization_id, slug }, select: { id: true } }); i++) slug = `${base}-${i}`;
        return slug;
    }

    private rethrowUnique(error: unknown): never {
        if (isUniqueViolation(error)) {
            throw new ConflictException({ message: 'A role with this name already exists', code: 'role_conflict' });
        }
        throw error;
    }
}
