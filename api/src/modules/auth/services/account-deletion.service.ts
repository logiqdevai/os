import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AccountDeletionReason, MembershipStatus, UserStatus } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { CredentialsService } from '@/shared/authorization/credentials.service';
import { StorageService } from '@/modules/files/storage/storage.service';
import { AdminAccessService } from '@/modules/admin/shared/admin-access.service';
import { OrganizationRemovalService } from '@/modules/admin/organizations/removal/organization-removal.service';

/** What happens to one organization when the account is deleted. */
export type AccountDeletionOutcome = 'removed' | 'left' | 'blocked';

export interface AccountDeletionOrganization {
    id: string;
    display_name: string;
    /** `removed`: you are its only member, it is removed with its data and files. `left`: you leave it, its data stays. `blocked`: you are its only owner and others remain. */
    outcome: AccountDeletionOutcome;
    /** Other active members (0 when it is removed). */
    other_members: number;
}

export interface AccountDeletionPreview {
    email: string;
    /** The account has a password: deleting asks for it. Accounts that only sign in with SSO confirm with their email. */
    requires_password: boolean;
    organizations: AccountDeletionOrganization[];
    /** True when no organization blocks the deletion. */
    can_delete: boolean;
}

export interface DeleteAccountInput {
    reasons: AccountDeletionReason[];
    other_reason?: string | null;
    password?: string | null;
    confirm_email: string;
}

export interface AccountDeleted {
    deleted: true;
    organizations_removed: number;
    organizations_left: number;
}

/**
 * Deleting your own account (01 §127). The person is anonymized, not hard-deleted: work they did in organizations that
 * go on (tasks, time entries, messages) stays, shown as "Deleted user". Organizations where they were the only member
 * are removed with their files; in the others the membership ends like an offboarding. Sign-in methods, sessions,
 * devices, personal settings and the profile photo are deleted. The reasons are kept apart, without a link to the user.
 */
@Injectable()
export class AccountDeletionService {
    private readonly logger = new Logger(AccountDeletionService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly authorization: AuthorizationService,
        private readonly storage: StorageService,
        private readonly access: AdminAccessService,
        private readonly removal: OrganizationRemovalService,
        private readonly credentials: CredentialsService,
    ) {}

    async preview(userId: string): Promise<AccountDeletionPreview> {
        const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true, password: true } });
        if (!user) throw new NotFoundException({ message: 'Account not found', code: 'user_not_found' });
        const plan = await this.plan(userId);
        return {
            email: user.email,
            requires_password: !!user.password,
            organizations: plan.map(({ membership_id: _m, ...o }) => o),
            can_delete: plan.every((o) => o.outcome !== 'blocked'),
        };
    }

    async delete(userId: string, input: DeleteAccountInput): Promise<AccountDeleted> {
        const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, password: true, profile_photo_key: true } });
        if (!user) throw new NotFoundException({ message: 'Account not found', code: 'user_not_found' });

        const reasons = [...new Set(input.reasons)];
        const other = input.other_reason?.trim() || null;
        if (!reasons.length) throw new BadRequestException({ message: 'Pick at least one reason', code: 'reason_required' });
        if (reasons.includes(AccountDeletionReason.OTHER) && !other) throw new BadRequestException({ message: 'Tell us the other reason', code: 'other_reason_required' });
        if (input.confirm_email.trim().toLowerCase() !== user.email.toLowerCase()) {
            throw new BadRequestException({ message: 'Type your email address to confirm', code: 'confirmation_mismatch' });
        }
        if (user.password && !(input.password && (await bcrypt.compare(input.password, user.password)))) {
            throw new UnauthorizedException({ message: 'The password is not correct', code: 'invalid_password' });
        }

        const plan = await this.plan(userId);
        const blocked = plan.filter((o) => o.outcome === 'blocked');
        if (blocked.length) {
            throw new ConflictException({
                message: `You are the only owner of ${blocked.map((o) => o.display_name).join(', ')}. Make someone else an owner or remove the organization first.`,
                code: 'sole_owner',
                organizations: blocked.map((o) => ({ id: o.id, display_name: o.display_name })),
            });
        }

        // Organizations that end with the account: removed like "Remove organization", files included.
        for (const org of plan.filter((o) => o.outcome === 'removed')) {
            const ctx = await this.authorization.contextFor({ organization_id: org.id, membership_id: org.membership_id, channel: 'ui' });
            await this.removal.remove(ctx, 'account_deleted');
        }

        // Organizations that go on: the membership ends like an offboarding, the work stays.
        const now = new Date();
        for (const org of plan.filter((o) => o.outcome === 'left')) {
            const ctx = await this.authorization.contextFor({ organization_id: org.id, membership_id: org.membership_id, channel: 'ui' });
            await this.prisma.$transaction(async (tx) => {
                const [roles, branches, teams, keys] = await Promise.all([
                    tx.roleAssignment.updateMany({ where: { membership_id: org.membership_id, revoked_at: null }, data: { revoked_at: now } }),
                    tx.membershipBranch.updateMany({ where: { membership_id: org.membership_id, ended_at: null }, data: { ended_at: now } }),
                    tx.teamMembership.updateMany({ where: { membership_id: org.membership_id, ended_at: null }, data: { ended_at: now } }),
                    tx.apiKey.updateMany({ where: { membership_id: org.membership_id, revoked_at: null }, data: { revoked_at: now } }),
                ]);
                const offboarding = { by_membership_id: org.membership_id, at: now.toISOString(), reason: 'Account deleted', roles_revoked: roles.count, branches_ended: branches.count, teams_ended: teams.count, api_keys_revoked: keys.count };
                await tx.membership.update({ where: { id: org.membership_id }, data: { status: MembershipStatus.DEACTIVATED, deactivated_at: now, offboarding } });
                await this.audit.record(ctx, 'user.account_deleted', { resource_type: 'membership', resource_id: org.membership_id, metadata: offboarding }, tx);
            });
            await this.authorization.invalidate(org.id);
        }

        // Every open session stops at once (not after the session cache expires), on every API instance.
        const sessions = await this.prisma.userSession.findMany({ where: { user_id: userId }, select: { id: true } });
        await Promise.all(sessions.map((s) => this.credentials.markSessionRevoked(s.id)));

        // The person: sign-in, devices and personal data go; the row stays, anonymized, so their past work keeps an author.
        await this.prisma.$transaction(async (tx) => {
            const grants = await tx.mcpOAuthGrant.findMany({ where: { user_id: userId, revoked_at: null }, select: { id: true } });
            await tx.mcpOAuthToken.updateMany({ where: { grant_id: { in: grants.map((g) => g.id) }, revoked_at: null }, data: { revoked_at: now } });
            await tx.mcpOAuthGrant.updateMany({ where: { id: { in: grants.map((g) => g.id) } }, data: { revoked_at: now } });
            await tx.customerPortalMembership.updateMany({ where: { user_id: userId }, data: { status: MembershipStatus.DEACTIVATED } });
            await tx.userSession.deleteMany({ where: { user_id: userId } });
            await tx.userAuthMethod.deleteMany({ where: { user_id: userId } });
            await tx.userDevice.deleteMany({ where: { user_id: userId } });
            await tx.passwordResetToken.deleteMany({ where: { user_uuid: userId } });
            await tx.notificationPushDevice.deleteMany({ where: { user_id: userId } });
            await tx.messagingUserKey.deleteMany({ where: { user_id: userId } });
            await tx.userPreference.deleteMany({ where: { user_id: userId } });
            await tx.userAppearance.deleteMany({ where: { user_id: userId } });
            await tx.user.update({
                where: { id: userId },
                data: {
                    email: `deleted-${userId}@deleted.invalid`, phone: null, password: null, first_name: null, last_name: null, display_name: 'Deleted user',
                    profile_photo_key: null, locale: null, timezone: null, language: null, email_verified_at: null, phone_verified_at: null, mfa_enabled: false,
                    default_organization_id: null, status: UserStatus.DEACTIVATED, deactivated_at: now,
                },
            });
            await tx.accountDeletionFeedback.create({
                data: { reasons, other_reason: other, organizations_removed: plan.filter((o) => o.outcome === 'removed').length, organizations_left: plan.filter((o) => o.outcome === 'left').length },
            });
        });
        await this.storage.deletePrefix(`users/${userId}/`).catch((error: Error) => this.logger.warn(`account ${userId}: profile photo not deleted: ${error.message}`));
        await this.audit.record(null, 'user.account_deleted', { resource_type: 'user', resource_id: userId, metadata: { reasons, organizations: plan.map((o) => ({ id: o.id, outcome: o.outcome })) } });

        return { deleted: true, organizations_removed: plan.filter((o) => o.outcome === 'removed').length, organizations_left: plan.filter((o) => o.outcome === 'left').length };
    }

    /** Per organization the person belongs to: removed with the account, left, or blocked (only owner, others remain). */
    private async plan(userId: string): Promise<(AccountDeletionOrganization & { membership_id: string })[]> {
        const memberships = await this.prisma.membership.findMany({
            where: { user_id: userId, status: { not: MembershipStatus.DEACTIVATED }, organization: { deleted_at: null } },
            select: { id: true, organization: { select: { id: true, display_name: true } } },
            orderBy: { joined_at: 'asc' },
        });
        return Promise.all(
            memberships.map(async (m) => {
                const others = await this.prisma.membership.count({ where: { organization_id: m.organization.id, status: MembershipStatus.ACTIVE, id: { not: m.id } } });
                let outcome: AccountDeletionOutcome = others ? 'left' : 'removed';
                if (others) {
                    const owners = await this.access.ownerMembershipIds(m.organization.id);
                    if (owners.includes(m.id) && owners.length === 1) outcome = 'blocked';
                }
                return { id: m.organization.id, display_name: m.organization.display_name, outcome, other_members: others, membership_id: m.id };
            }),
        );
    }
}
