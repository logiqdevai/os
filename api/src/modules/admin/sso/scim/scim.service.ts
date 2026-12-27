import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MembershipStatus, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { CredentialsService } from '@/shared/authorization/credentials.service';
import { EmailAuthService } from '../../../auth/services/email.service';
import { SsoAccessSyncService } from '../../../auth/sso/sso-access-sync.service';
import { emailDomain } from '../../../auth/sso/sso-enforcement.service';
import { AdminAccessService } from '../../shared/admin-access.service';
import { scimBaseUrl } from '../sso-config.utils';
import type { ScimCaller } from './scim-auth.guard';
import {
    excludes,
    FilterClause,
    isScimId,
    listResponse,
    memberFilterValue,
    memberIds,
    normalizeAttr,
    pageOf,
    parseFilter,
    patchOperations,
    SCIM,
    scimBoolean,
    ScimError,
    scimString,
} from './scim.utils';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ACTIVE_STATUSES: MembershipStatus[] = [MembershipStatus.ACTIVE, MembershipStatus.INVITED];

/** Attributes a SCIM create / replace / patch may change on a member. Anything else (addresses, phones, extensions) is ignored. */
interface UserChanges {
    user_name?: string | null;
    active?: boolean;
    first_name?: string | null;
    last_name?: string | null;
    display_name?: string | null;
    job_title?: string | null;
    external_id?: string | null;
}

const userInclude = (ssoConfigurationId: string) =>
    ({
        user: { select: { id: true, email: true, first_name: true, last_name: true, display_name: true, status: true } },
        scim_groups: { where: { group: { sso_configuration_id: ssoConfigurationId } }, select: { group: { select: { id: true, display_name: true } } } },
    }) satisfies Prisma.MembershipInclude;
type ScimMember = Prisma.MembershipGetPayload<{ include: ReturnType<typeof userInclude> }>;

const GROUP_INCLUDE = { members: { select: { membership_id: true, membership: { select: { user: { select: { email: true } } } } }, orderBy: { created_at: 'asc' } } } satisfies Prisma.ScimGroupInclude;
type ScimGroupRow = Prisma.ScimGroupGetPayload<{ include: typeof GROUP_INCLUDE }>;

/**
 * SCIM 2.0 provisioning (01 §67–68, §71). A SCIM User is a Membership of the token's organization (userName = the
 * account's email); a SCIM Group is a ScimGroup of the token's identity provider, matched by name against its group
 * mappings. Scope: only internal members whose email is on a VERIFIED domain of the organization are visible or
 * changeable, so a token can never reach other tenants, guests or people outside the company's domains. Access comes
 * only from admin-approved group mappings (SsoAccessSyncService); `active: false` deactivates the membership and ends
 * its sessions; the last owner can never be deactivated. Every change is audited (actor SYSTEM, channel api, token id).
 */
@Injectable()
export class ScimService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
        private readonly audit: AuditService,
        private readonly authorization: AuthorizationService,
        private readonly credentials: CredentialsService,
        private readonly access: AdminAccessService,
        private readonly accessSync: SsoAccessSyncService,
        private readonly auth: EmailAuthService,
    ) { }

    base() {
        return scimBaseUrl(this.config.get<string>('API_URL') ?? 'http://localhost:3000');
    }

    // ---------------------------------------------------------------------------------------------
    // Users
    // ---------------------------------------------------------------------------------------------

    async listUsers(caller: ScimCaller, query: Record<string, unknown>) {
        const { skip, take, startIndex } = pageOf(query);
        const where: Prisma.MembershipWhereInput = { AND: [await this.userScope(caller), ...parseFilter(query.filter as string | undefined).map((c) => this.userClause(c))] };
        const [total, rows] = await Promise.all([
            this.prisma.membership.count({ where }),
            take ? this.prisma.membership.findMany({ where, include: userInclude(caller.sso_configuration.id), orderBy: [{ joined_at: 'asc' }, { id: 'asc' }], skip, take }) : Promise.resolve([]),
        ]);
        return listResponse(rows.map((m) => this.toUser(m)), total, startIndex);
    }

    async getUser(caller: ScimCaller, id: string) {
        return this.toUser(await this.findMember(caller, id));
    }

    async createUser(caller: ScimCaller, body: Record<string, unknown>) {
        const changes = this.collectUser(body ?? {});
        const email = (changes.user_name ?? primaryEmail(body?.emails))?.toLowerCase() ?? null;
        if (!email || !EMAIL_RE.test(email)) throw new ScimError(400, 'userName must be the member’s work email address', 'invalidValue');
        if (!(await this.verifiedDomains(caller)).includes(emailDomain(email))) {
            throw new ScimError(400, `${emailDomain(email)} is not a verified domain of this organization. Verify it in Admin → Domains first.`, 'invalidValue');
        }
        let user = await this.prisma.user.findUnique({ where: { email } });
        const existing = user ? await this.prisma.membership.findUnique({ where: { user_id_organization_id: { user_id: user.id, organization_id: caller.organization_id } } }) : null;
        if (existing && existing.type !== 'INTERNAL') throw new ScimError(409, 'This person is a guest or external collaborator of the organization; an administrator manages their access', 'uniqueness');
        if (existing && existing.status !== MembershipStatus.DEACTIVATED) throw new ScimError(409, `A member with userName ${email} already exists`, 'uniqueness');

        const names = { first_name: changes.first_name ?? null, last_name: changes.last_name ?? null };
        if (!user) {
            user = await this.prisma.user.create({
                data: {
                    email,
                    ...names,
                    display_name: changes.display_name ?? ([names.first_name, names.last_name].filter(Boolean).join(' ') || email.split('@')[0]),
                    // The organization verified the domain and its identity provider vouches for the address; the person signs in with SSO.
                    status: 'ACTIVE',
                    email_verified_at: new Date(),
                    default_organization_id: caller.organization_id,
                },
            });
        } else if (user.status === 'INVITED' || user.status === 'PENDING_VERIFICATION') {
            user = await this.prisma.user.update({ where: { id: user.id }, data: { status: 'ACTIVE', email_verified_at: user.email_verified_at ?? new Date() } });
        }

        let membershipId: string;
        let reactivated = false;
        if (existing) {
            // Deactivated earlier (or deleted in the identity provider) and provisioned again: the same membership comes back.
            membershipId = existing.id;
            reactivated = true;
        } else {
            const invitation = await this.prisma.invitation.findFirst({
                where: { organization_id: caller.organization_id, audience: 'MEMBER', status: 'PENDING', expires_at: { gt: new Date() }, email: { equals: email, mode: 'insensitive' } },
                orderBy: { created_at: 'desc' },
            });
            if (invitation) {
                // An admin invited this person already: the invitation's role, branch and team apply.
                membershipId = (await this.auth.acceptInvitationRecord(user.id, invitation)).membership_id;
            } else {
                membershipId = (
                    await this.prisma.membership.create({
                        data: { user_id: user.id, organization_id: caller.organization_id, type: 'INTERNAL', status: MembershipStatus.ACTIVE, provisioning_source: 'SCIM' },
                    })
                ).id;
            }
        }
        const member = await this.findMember(caller, membershipId);
        await this.apply(caller, member, { ...changes, active: changes.active ?? true, user_name: undefined }, reactivated ? 'scim.user_reactivated' : 'scim.user_created');
        return this.toUser(await this.findMember(caller, membershipId));
    }

    /** PUT — the attributes sent replace the stored ones (missing optional ones are cleared). */
    async replaceUser(caller: ScimCaller, id: string, body: Record<string, unknown>) {
        const member = await this.findMember(caller, id);
        const changes = this.collectUser(body ?? {});
        await this.apply(caller, member, { external_id: null, job_title: null, ...changes });
        return this.toUser(await this.findMember(caller, id));
    }

    async patchUser(caller: ScimCaller, id: string, body: Record<string, unknown>) {
        const member = await this.findMember(caller, id);
        const changes: UserChanges = {};
        for (const op of patchOperations(body)) {
            if (op.path) this.userAttr(changes, normalizeAttr(op.path), op.op === 'remove' ? null : op.value, op.op === 'remove');
            else if (op.value && typeof op.value === 'object') for (const [k, v] of Object.entries(op.value as Record<string, unknown>)) this.userAttr(changes, normalizeAttr(k), v, op.op === 'remove');
        }
        await this.apply(caller, member, changes);
        return this.toUser(await this.findMember(caller, id));
    }

    /**
     * DELETE — the membership is deactivated (sessions end, SCIM groups and the external id are dropped); the records the
     * member created stay. An administrator can remove the member for good on the Members page.
     */
    async deleteUser(caller: ScimCaller, id: string) {
        const member = await this.findMember(caller, id);
        const groups = await this.prisma.scimGroupMember.deleteMany({ where: { membership_id: member.id, group: { sso_configuration_id: caller.sso_configuration.id } } });
        if (member.status !== MembershipStatus.DEACTIVATED) await this.deactivate(caller, member);
        await this.prisma.membership.update({ where: { id: member.id }, data: { external_id: null } });
        if (groups.count) await this.resync(caller, [member.id]);
        await this.record(caller, 'scim.user_deleted', member.id, { user_id: member.user_id, groups_left: groups.count });
        await this.touch(caller);
    }

    // ---------------------------------------------------------------------------------------------
    // Groups
    // ---------------------------------------------------------------------------------------------

    async listGroups(caller: ScimCaller, query: Record<string, unknown>) {
        const { skip, take, startIndex } = pageOf(query);
        const where: Prisma.ScimGroupWhereInput = { AND: [{ sso_configuration_id: caller.sso_configuration.id }, ...parseFilter(query.filter as string | undefined).map((c) => this.groupClause(c))] };
        const [total, rows] = await Promise.all([
            this.prisma.scimGroup.count({ where }),
            take ? this.prisma.scimGroup.findMany({ where, include: GROUP_INCLUDE, orderBy: [{ created_at: 'asc' }, { id: 'asc' }], skip, take }) : Promise.resolve([]),
        ]);
        const noMembers = excludes(query, 'members');
        return listResponse(rows.map((g) => this.toGroup(g, noMembers)), total, startIndex);
    }

    async getGroup(caller: ScimCaller, id: string, query: Record<string, unknown> = {}) {
        return this.toGroup(await this.findGroup(caller, id), excludes(query, 'members'));
    }

    async createGroup(caller: ScimCaller, body: Record<string, unknown>) {
        const displayName = scimString(body?.displayName, 200);
        if (!displayName) throw new ScimError(400, 'displayName is required', 'invalidValue');
        await this.assertGroupNameFree(caller, displayName, null);
        const members = await this.inScope(caller, memberIds(body?.members));
        const group = await this.prisma.scimGroup.create({
            data: {
                organization_id: caller.organization_id,
                sso_configuration_id: caller.sso_configuration.id,
                display_name: displayName,
                external_id: scimString(body?.externalId),
                members: { create: members.map((membership_id) => ({ membership_id })) },
            },
        });
        if (members.length) await this.resync(caller, members);
        await this.record(caller, 'scim.group_created', group.id, { display_name: displayName, members: members.length }, 'scim_group');
        await this.touch(caller);
        return this.toGroup(await this.findGroup(caller, group.id), false);
    }

    async replaceGroup(caller: ScimCaller, id: string, body: Record<string, unknown>) {
        const group = await this.findGroup(caller, id);
        const displayName = scimString(body?.displayName, 200) ?? group.display_name;
        await this.applyGroup(caller, group, { display_name: displayName, external_id: scimString(body?.externalId), members: await this.inScope(caller, memberIds(body?.members)) });
        return this.toGroup(await this.findGroup(caller, id), false);
    }

    async patchGroup(caller: ScimCaller, id: string, body: Record<string, unknown>, query: Record<string, unknown> = {}) {
        const group = await this.findGroup(caller, id);
        let displayName = group.display_name;
        let externalId: string | null | undefined;
        const members = new Set(group.members.map((m) => m.membership_id));
        for (const op of patchOperations(body)) {
            const path = op.path ? normalizeAttr(op.path) : null;
            if (path === null) {
                // { op: replace, value: { displayName, externalId, members } } (Entra ID / Okta)
                const value = (op.value ?? {}) as Record<string, unknown>;
                if (typeof value !== 'object') throw new ScimError(400, 'A PATCH without a path needs an object value', 'invalidValue');
                if ('displayName' in value) displayName = scimString(value.displayName, 200) ?? displayName;
                if ('externalId' in value) externalId = scimString(value.externalId);
                if ('members' in value) this.patchMembers(members, op.op, await this.inScope(caller, memberIds(value.members)));
            } else if (path === 'displayname') {
                if (op.op === 'remove') throw new ScimError(400, 'displayName is required', 'mutability');
                displayName = scimString(op.value, 200) ?? displayName;
            } else if (path === 'externalid') {
                externalId = op.op === 'remove' ? null : scimString(op.value);
            } else if (path === 'members') {
                if (op.op === 'remove' && op.value == null) members.clear();
                else this.patchMembers(members, op.op, op.op === 'remove' ? memberIds(op.value) : await this.inScope(caller, memberIds(op.value)));
            } else if (memberFilterValue(op.path!)) {
                if (op.op !== 'remove') throw new ScimError(400, 'Only "remove" is supported on a filtered members path', 'invalidPath');
                members.delete(memberFilterValue(op.path!)!);
            } else {
                throw new ScimError(400, `Unsupported path "${op.path!.slice(0, 100)}"`, 'invalidPath');
            }
        }
        await this.applyGroup(caller, group, { display_name: displayName, external_id: externalId === undefined ? group.external_id : externalId, members: [...members] });
        return this.toGroup(await this.findGroup(caller, id), excludes(query, 'members'));
    }

    async deleteGroup(caller: ScimCaller, id: string) {
        const group = await this.findGroup(caller, id);
        await this.prisma.scimGroup.delete({ where: { id: group.id } });
        const former = group.members.map((m) => m.membership_id);
        if (former.length) await this.resync(caller, former);
        await this.record(caller, 'scim.group_deleted', group.id, { display_name: group.display_name, members: former.length }, 'scim_group');
        await this.touch(caller);
    }

    // ---------------------------------------------------------------------------------------------
    // Internals — users
    // ---------------------------------------------------------------------------------------------

    /** Internal members of the token's organization whose email is on one of its verified domains. */
    private async userScope(caller: ScimCaller): Promise<Prisma.MembershipWhereInput> {
        const domains = await this.verifiedDomains(caller);
        return {
            organization_id: caller.organization_id,
            type: 'INTERNAL',
            user: domains.length ? { OR: domains.map((d) => ({ email: { endsWith: `@${d}`, mode: 'insensitive' as const } })) } : { id: { in: [] } },
        };
    }

    private async verifiedDomains(caller: ScimCaller) {
        const rows = await this.prisma.organizationDomain.findMany({ where: { organization_id: caller.organization_id, status: 'VERIFIED' }, select: { domain: true } });
        return rows.map((r) => r.domain.toLowerCase());
    }

    private async findMember(caller: ScimCaller, id: string): Promise<ScimMember> {
        const member = isScimId(id) ? await this.prisma.membership.findFirst({ where: { id, ...(await this.userScope(caller)) }, include: userInclude(caller.sso_configuration.id) }) : null;
        if (!member) throw new ScimError(404, `User ${String(id).slice(0, 60)} not found`);
        return member;
    }

    private userClause(c: FilterClause): Prisma.MembershipWhereInput {
        const text = typeof c.value === 'string' ? c.value : null;
        switch (c.attr) {
            case 'username':
            case 'emails':
            case 'emails.value':
            case 'emails[type eq "work"].value':
            case 'emails[primary eq true].value':
                return text ? { user: { email: { equals: text, mode: 'insensitive' } } } : { id: { in: [] } };
            case 'externalid':
                return text ? { external_id: text } : { external_id: null };
            case 'id':
                return text && isScimId(text) ? { id: text } : { id: { in: [] } };
            case 'displayname':
                return text ? { user: { display_name: { equals: text, mode: 'insensitive' } } } : { id: { in: [] } };
            case 'active':
                return c.value === true ? { status: { in: ACTIVE_STATUSES } } : { status: { notIn: ACTIVE_STATUSES } };
            default:
                throw new ScimError(400, `Filtering on "${c.attr}" is not supported (use userName, externalId, id, displayName or active)`, 'invalidFilter');
        }
    }

    /** Attributes of a create / PUT body. */
    private collectUser(body: Record<string, unknown>): UserChanges {
        const changes: UserChanges = {};
        for (const [key, value] of Object.entries(body)) this.userAttr(changes, normalizeAttr(key), value, false);
        return changes;
    }

    /** One attribute path (lower-cased) → the change it makes. Unknown or read-only attributes are ignored. */
    private userAttr(changes: UserChanges, path: string, value: unknown, remove: boolean) {
        switch (path) {
            case 'active':
                if (!remove) changes.active = scimBoolean(value);
                return;
            case 'username':
                if (!remove) changes.user_name = scimString(value, 320);
                return;
            case 'externalid':
                changes.external_id = remove ? null : scimString(value);
                return;
            case 'title':
                changes.job_title = remove ? null : scimString(value, 200);
                return;
            case 'displayname':
                changes.display_name = remove ? null : scimString(value, 200);
                return;
            case 'name.givenname':
                changes.first_name = remove ? null : scimString(value, 80);
                return;
            case 'name.familyname':
                changes.last_name = remove ? null : scimString(value, 80);
                return;
            case 'name': {
                const name = (value ?? {}) as Record<string, unknown>;
                if (remove) Object.assign(changes, { first_name: null, last_name: null });
                else if (typeof name === 'object') {
                    if ('givenName' in name) changes.first_name = scimString(name.givenName, 80);
                    if ('familyName' in name) changes.last_name = scimString(name.familyName, 80);
                }
                return;
            }
            default:
                // emails, phoneNumbers, addresses, locale, the enterprise extension…: not stored here. The email is the
                // account's identity and only changes through userName checks below.
                return;
        }
    }

    /** Applies the changes to the member (and the account's names), then audits what changed. */
    private async apply(caller: ScimCaller, member: ScimMember, changes: UserChanges, event: string = 'scim.user_updated') {
        if (changes.user_name && changes.user_name.toLowerCase() !== member.user.email.toLowerCase()) {
            throw new ScimError(400, 'userName is the member’s sign-in email and cannot be changed through SCIM', 'mutability');
        }
        const userData: Prisma.UserUpdateInput = {};
        if (changes.first_name !== undefined && changes.first_name !== member.user.first_name) userData.first_name = changes.first_name;
        if (changes.last_name !== undefined && changes.last_name !== member.user.last_name) userData.last_name = changes.last_name;
        if (changes.display_name !== undefined && changes.display_name !== member.user.display_name) userData.display_name = changes.display_name;
        const memberData: Prisma.MembershipUpdateInput = {};
        if (changes.external_id !== undefined && changes.external_id !== member.external_id) memberData.external_id = changes.external_id;
        if (changes.job_title !== undefined && changes.job_title !== member.job_title) memberData.job_title = changes.job_title;
        if (Object.keys(userData).length) await this.prisma.user.update({ where: { id: member.user_id }, data: userData });
        if (Object.keys(memberData).length) await this.prisma.membership.update({ where: { id: member.id }, data: memberData });

        const isActive = ACTIVE_STATUSES.includes(member.status);
        let statusEvent: string | null = null;
        if (changes.active === false && isActive) {
            await this.deactivate(caller, member);
            statusEvent = 'scim.user_deactivated';
        } else if (changes.active === true && !isActive) {
            await this.prisma.membership.update({ where: { id: member.id }, data: { status: MembershipStatus.ACTIVE, suspended_at: null, deactivated_at: null } });
            await this.authorization.invalidate(caller.organization_id);
            statusEvent = 'scim.user_reactivated';
        }
        const fields = [...Object.keys(userData), ...Object.keys(memberData)];
        if (event !== 'scim.user_updated') await this.record(caller, event, member.id, { user_id: member.user_id, fields });
        else if (fields.length) await this.record(caller, event, member.id, { user_id: member.user_id, fields });
        if (statusEvent && statusEvent !== event) await this.record(caller, statusEvent, member.id, { user_id: member.user_id });
        if (event === 'scim.user_created' || event === 'scim.user_reactivated') await this.authorization.invalidate(caller.organization_id);
        await this.touch(caller);
    }

    /** `active: false` — the membership is deactivated and its sessions end. The last owner can never be deactivated. */
    private async deactivate(caller: ScimCaller, member: ScimMember) {
        const owners = await this.access.ownerMembershipIds(caller.organization_id);
        if (owners.includes(member.id) && owners.length <= 1) {
            throw new ScimError(400, 'This member is the organization’s only owner and cannot be deactivated. Make someone else an owner first.', 'mutability');
        }
        await this.prisma.membership.update({ where: { id: member.id }, data: { status: MembershipStatus.DEACTIVATED, deactivated_at: new Date() } });
        const sessions = await this.prisma.userSession.findMany({ where: { user_id: member.user_id, active_organization_id: caller.organization_id, revoked_at: null }, select: { id: true } });
        if (sessions.length) {
            await this.prisma.userSession.updateMany({ where: { id: { in: sessions.map((s) => s.id) } }, data: { revoked_at: new Date(), revoked_reason: 'scim_deactivated' } });
            await Promise.all(sessions.map((s) => this.credentials.markSessionRevoked(s.id)));
        }
        await this.authorization.invalidate(caller.organization_id);
    }

    private toUser(m: ScimMember) {
        const base = this.base();
        const formatted = [m.user.first_name, m.user.last_name].filter(Boolean).join(' ') || null;
        return {
            schemas: [SCIM.USER],
            id: m.id,
            ...(m.external_id && { externalId: m.external_id }),
            userName: m.user.email,
            name: { ...(m.user.first_name && { givenName: m.user.first_name }), ...(m.user.last_name && { familyName: m.user.last_name }), ...(formatted && { formatted }) },
            displayName: m.user.display_name ?? formatted ?? m.user.email,
            ...(m.job_title && { title: m.job_title }),
            active: ACTIVE_STATUSES.includes(m.status),
            emails: [{ value: m.user.email, type: 'work', primary: true }],
            groups: m.scim_groups.map((g) => ({ value: g.group.id, display: g.group.display_name, $ref: `${base}/Groups/${g.group.id}` })),
            meta: { resourceType: 'User', created: m.created_at.toISOString(), lastModified: m.updated_at.toISOString(), location: `${base}/Users/${m.id}` },
        };
    }

    // ---------------------------------------------------------------------------------------------
    // Internals — groups
    // ---------------------------------------------------------------------------------------------

    private async findGroup(caller: ScimCaller, id: string): Promise<ScimGroupRow> {
        const group = isScimId(id) ? await this.prisma.scimGroup.findFirst({ where: { id, sso_configuration_id: caller.sso_configuration.id }, include: GROUP_INCLUDE }) : null;
        if (!group) throw new ScimError(404, `Group ${String(id).slice(0, 60)} not found`);
        return group;
    }

    private groupClause(c: FilterClause): Prisma.ScimGroupWhereInput {
        const text = typeof c.value === 'string' ? c.value : null;
        switch (c.attr) {
            case 'displayname':
                return text ? { display_name: { equals: text, mode: 'insensitive' } } : { id: { in: [] } };
            case 'externalid':
                return text ? { external_id: text } : { external_id: null };
            case 'id':
                return text && isScimId(text) ? { id: text } : { id: { in: [] } };
            case 'members':
            case 'members.value':
                return text && isScimId(text) ? { members: { some: { membership_id: text } } } : { id: { in: [] } };
            default:
                throw new ScimError(400, `Filtering on "${c.attr}" is not supported (use displayName, externalId, id or members.value)`, 'invalidFilter');
        }
    }

    private async assertGroupNameFree(caller: ScimCaller, displayName: string, exceptId: string | null) {
        const clash = await this.prisma.scimGroup.findFirst({ where: { sso_configuration_id: caller.sso_configuration.id, display_name: { equals: displayName, mode: 'insensitive' }, ...(exceptId && { id: { not: exceptId } }) }, select: { id: true } });
        if (clash) throw new ScimError(409, `A group named ${displayName} already exists`, 'uniqueness');
    }

    /** Members that may be in a group: in scope for this token. Unknown ids are skipped (e.g. removed by an admin). */
    private async inScope(caller: ScimCaller, ids: string[]) {
        const valid = [...new Set(ids.filter(isScimId))];
        if (!valid.length) return [];
        const rows = await this.prisma.membership.findMany({ where: { id: { in: valid }, ...(await this.userScope(caller)) }, select: { id: true } });
        return rows.map((r) => r.id);
    }

    private patchMembers(members: Set<string>, op: 'add' | 'replace' | 'remove', ids: string[]) {
        if (op === 'replace') members.clear();
        for (const id of ids) {
            if (op === 'remove') members.delete(id);
            else members.add(id);
        }
    }

    /** Saves name / external id / members; members whose groups changed (or all, on a rename) get their access re-synced. */
    private async applyGroup(caller: ScimCaller, group: ScimGroupRow, next: { display_name: string; external_id: string | null; members: string[] }) {
        const renamed = next.display_name !== group.display_name;
        if (renamed) await this.assertGroupNameFree(caller, next.display_name, group.id);
        const before = new Set(group.members.map((m) => m.membership_id));
        const after = new Set(next.members);
        const added = [...after].filter((id) => !before.has(id));
        const removed = [...before].filter((id) => !after.has(id));
        await this.prisma.$transaction(async (tx) => {
            if (renamed || next.external_id !== group.external_id) await tx.scimGroup.update({ where: { id: group.id }, data: { display_name: next.display_name, external_id: next.external_id } });
            if (removed.length) await tx.scimGroupMember.deleteMany({ where: { scim_group_id: group.id, membership_id: { in: removed } } });
            if (added.length) await tx.scimGroupMember.createMany({ data: added.map((membership_id) => ({ scim_group_id: group.id, membership_id })), skipDuplicates: true });
        });
        const affected = renamed ? [...new Set([...before, ...after])] : [...added, ...removed];
        if (affected.length) await this.resync(caller, affected);
        if (renamed || added.length || removed.length || next.external_id !== group.external_id) {
            await this.record(caller, 'scim.group_updated', group.id, { display_name: next.display_name, ...(renamed && { renamed_from: group.display_name }), members_added: added.length, members_removed: removed.length }, 'scim_group');
        }
        await this.touch(caller);
    }

    /** Group mappings → roles / teams / branches / modules for each member (01 §71), audited as sso.access_synced. */
    private async resync(caller: ScimCaller, membershipIds: string[]) {
        let changed = false;
        for (const id of membershipIds) {
            const changes = await this.accessSync.sync(caller.sso_configuration.id, id, await this.accessSync.scimGroupsOf(caller.sso_configuration.id, id));
            if (!changes) continue;
            changed = true;
            await this.audit.record(caller.ctx, 'sso.access_synced', { resource_type: 'membership', resource_id: id, metadata: { source: 'scim', scim_token_id: caller.token_id, sso_configuration_id: caller.sso_configuration.id, ...changes } });
        }
        if (changed) await this.authorization.invalidate(caller.organization_id);
    }

    private toGroup(g: ScimGroupRow, withoutMembers: boolean) {
        const base = this.base();
        return {
            schemas: [SCIM.GROUP],
            id: g.id,
            ...(g.external_id && { externalId: g.external_id }),
            displayName: g.display_name,
            ...(!withoutMembers && { members: g.members.map((m) => ({ value: m.membership_id, display: m.membership.user.email, $ref: `${base}/Users/${m.membership_id}` })) }),
            meta: { resourceType: 'Group', created: g.created_at.toISOString(), lastModified: g.updated_at.toISOString(), location: `${base}/Groups/${g.id}` },
        };
    }

    // ---------------------------------------------------------------------------------------------

    private async record(caller: ScimCaller, event: string, resourceId: string, metadata: Record<string, unknown>, resourceType = 'membership') {
        await this.audit.record(caller.ctx, event, { resource_type: resourceType, resource_id: resourceId, metadata: { ...metadata, scim_token_id: caller.token_id, sso_configuration_id: caller.sso_configuration.id } });
    }

    private async touch(caller: ScimCaller) {
        await this.prisma.ssoConfiguration.update({ where: { id: caller.sso_configuration.id }, data: { scim_last_synced_at: new Date() } });
    }
}

function primaryEmail(emails: unknown): string | null {
    if (!Array.isArray(emails)) return null;
    const list = emails.filter((e) => e && typeof e === 'object') as Record<string, unknown>[];
    const pick = list.find((e) => e.primary === true || e.primary === 'true') ?? list.find((e) => e.type === 'work') ?? list[0];
    return scimString(pick?.value, 320);
}
