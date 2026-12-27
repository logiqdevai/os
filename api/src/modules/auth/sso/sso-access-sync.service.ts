import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';

export interface SsoAccessChanges {
    groups_matched: string[];
    roles_added: string[];
    roles_revoked: string[];
    teams_added: number;
    branches_added: number;
    modules_opened: number;
}

/**
 * 01 §71 — a member's identity-provider groups → the provider's group mappings → roles (added and revoked: only the
 * assignments this provider granted, RoleAssignment.sso_configuration_id), teams, branches and module access (added).
 * Used at every SSO sign-in (groups from the assertion / ID token) and by SCIM (groups pushed to /scim/v2/Groups); both
 * count: the groups a member has are the ones sent at sign-in plus the SCIM groups they belong to. Roles that are no
 * longer assignable (draft, deprecated, portal) are skipped. Mappings were checked against the assignment rules when an
 * admin saved them (01 §63), so neither channel can grant more than an admin allowed.
 */
@Injectable()
export class SsoAccessSyncService {
    constructor(private readonly prisma: PrismaService) { }

    /** Display names of the SCIM groups the member is in for this provider. */
    async scimGroupsOf(ssoConfigurationId: string, membershipId: string): Promise<string[]> {
        const rows = await this.prisma.scimGroupMember.findMany({ where: { membership_id: membershipId, group: { sso_configuration_id: ssoConfigurationId } }, select: { group: { select: { display_name: true } } } });
        return rows.map((r) => r.group.display_name);
    }

    async sync(ssoConfigurationId: string, membershipId: string, groups: string[]): Promise<SsoAccessChanges | null> {
        const mappings = await this.prisma.ssoGroupMapping.findMany({ where: { sso_configuration_id: ssoConfigurationId }, include: { role: { select: { id: true, status: true, type: true } } } });
        const own = new Set(groups.map((g) => g.toLowerCase()));
        const matched = mappings.filter((m) => own.has(m.external_group.toLowerCase()));
        const wanted = new Set(matched.filter((m) => m.role && m.role.status === 'PUBLISHED' && m.role.type !== 'CUSTOMER_PORTAL').map((m) => m.role_id!));
        const current = await this.prisma.roleAssignment.findMany({ where: { membership_id: membershipId, sso_configuration_id: ssoConfigurationId, revoked_at: null }, select: { id: true, role_id: true } });
        const have = new Set(current.map((a) => a.role_id));
        const rolesAdded = [...wanted].filter((id) => !have.has(id));
        const revoke = current.filter((a) => !wanted.has(a.role_id));
        const teams = [...new Set(matched.map((m) => m.team_id).filter(Boolean))] as string[];
        const branches = [...new Set(matched.map((m) => m.branch_id).filter(Boolean))] as string[];
        const modules = [...new Set(matched.flatMap((m) => m.modules))];

        const result = await this.prisma.$transaction(async (tx) => {
            if (rolesAdded.length) {
                await tx.roleAssignment.createMany({ data: rolesAdded.map((role_id) => ({ membership_id: membershipId, role_id, scope_type: 'ORGANIZATION' as const, sso_configuration_id: ssoConfigurationId, reason: 'SSO group mapping' })) });
            }
            if (revoke.length) await tx.roleAssignment.updateMany({ where: { id: { in: revoke.map((a) => a.id) } }, data: { revoked_at: new Date() } });
            const teamsAdded = teams.length
                ? (await tx.teamMembership.createMany({ data: teams.map((team_id) => ({ team_id, membership_id: membershipId })), skipDuplicates: true })).count
                : 0;
            const branchesAdded = branches.length
                ? (await tx.membershipBranch.createMany({ data: branches.map((branch_id) => ({ membership_id: membershipId, branch_id })), skipDuplicates: true })).count
                : 0;
            if (branches.length) await tx.membership.updateMany({ where: { id: membershipId, default_branch_id: null }, data: { default_branch_id: branches[0] } });
            if (teams.length) await tx.membership.updateMany({ where: { id: membershipId, default_team_id: null }, data: { default_team_id: teams[0] } });
            // Module access is a block-list (01 §12): a mapped module is unblocked when an admin had blocked it.
            const modulesOpened = modules.length ? (await tx.membershipModuleAccess.updateMany({ where: { membership_id: membershipId, module: { in: modules }, enabled: false }, data: { enabled: true } })).count : 0;
            return { teamsAdded, branchesAdded, modulesOpened };
        });
        const changed = rolesAdded.length || revoke.length || result.teamsAdded || result.branchesAdded || result.modulesOpened;
        return changed
            ? { groups_matched: matched.map((m) => m.external_group), roles_added: rolesAdded, roles_revoked: revoke.map((a) => a.role_id), teams_added: result.teamsAdded, branches_added: result.branchesAdded, modules_opened: result.modulesOpened }
            : null;
    }
}
