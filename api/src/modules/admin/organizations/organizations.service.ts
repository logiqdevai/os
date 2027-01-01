import { Injectable } from '@nestjs/common';
import { MembershipStatus, ScopeType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { organizationLogoUrl } from '@/shared/media/media-urls';
import { OrganizationCopyService } from './copy/organization-copy.service';
import { MyOrganization } from './interfaces/organizations.interface';

/** The signed-in user's organizations (01 §25–26), for the Organizations page and the "copy from" picker. */
@Injectable()
export class OrganizationsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly authorization: AuthorizationService,
        private readonly copies: OrganizationCopyService,
    ) { }

    async mine(userId: string): Promise<MyOrganization[]> {
        const [user, memberships] = await Promise.all([
            this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { default_organization_id: true } }),
            this.prisma.membership.findMany({
                where: { user_id: userId, status: MembershipStatus.ACTIVE, organization: { deleted_at: null } },
                orderBy: { joined_at: 'asc' },
                select: {
                    id: true, job_title: true, organization_id: true,
                    organization: {
                        select: {
                            id: true, display_name: true, legal_name: true, slug: true, status: true, logo_key: true, logo_dark_key: true, created_at: true,
                            _count: { select: { memberships: { where: { status: MembershipStatus.ACTIVE } } } },
                        },
                    },
                    role_assignments: { where: { scope_type: ScopeType.ORGANIZATION, revoked_at: null }, select: { role: { select: { name: true } } } },
                },
            }),
        ]);
        const copies = await this.copies.latestFor(userId, memberships.map((m) => m.organization_id));
        const several = memberships.length > 1;
        return Promise.all(memberships.map(async (m) => {
            const effective = await this.authorization.effectiveFor({ organization_id: m.organization_id, membership_id: m.id });
            const can_copy = !!effective.permissions['organizations.organization.copy'];
            const o = m.organization;
            return {
                id: o.id, display_name: o.display_name, legal_name: o.legal_name, slug: o.slug, status: o.status,
                logo_url: organizationLogoUrl(o.logo_key), logo_dark_url: organizationLogoUrl(o.logo_dark_key), created_at: o.created_at,
                membership_id: m.id, job_title: m.job_title,
                roles: [...new Set(m.role_assignments.map((a) => a.role.name))],
                active_members: o._count.memberships,
                is_default: user.default_organization_id === o.id,
                can_delete: several && !!effective.permissions['organizations.organization.delete'],
                can_copy,
                copy_categories: can_copy ? await this.copies.copyableCategories(m.organization_id, m.id) : [],
                copy: copies.get(o.id) ?? null,
            };
        }));
    }
}
