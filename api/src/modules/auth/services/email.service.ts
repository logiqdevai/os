import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { Prisma } from 'generated/prisma';
import { CreateJwtService } from '@/shared/utils/jwt/jwt.service';
import { CredentialsService } from '@/shared/authorization/credentials.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { AuditService } from '@/shared/audit/audit.service';
import { RegisterEmailDto } from '../dto/register-email.dto';
import { LoginEmailDto } from '../dto/login-email.dto';
import { OrganizationSetupService, validTimezone } from './organization-setup.service';
import { OrganizationCopyService } from '../../admin/organizations/copy/organization-copy.service';
import { SecurityPolicyService } from '../../admin/security/security-policy.service';
import { MfaRequirementService } from '@/shared/authorization/mfa-requirement.service';
import { MFA_CHALLENGE_TTL_SECONDS, MfaService } from '../mfa/mfa.service';
import { AuthRateLimitService } from '../mfa/auth-rate-limit.service';
import { AccountAppearanceService } from './account-appearance.service';
import { AccountPreferencesService } from './account-preferences.service';
import { StarterDataService } from '@/shared/starter-data/starter-data.service';
import { organizationLogoUrl, profilePhotoUrl } from '@/shared/media/media-urls';
import { SsoEnforcementService } from '../sso/sso-enforcement.service';
import { SsoLogoutService } from '../sso/sso-logout.service';
import { openSsoSessionLink, ssoSessionColumns } from '../sso/sso-session-link';
import { countryOfIp } from '@/shared/utils/geo/ip-country.utils';
import { CopySourceInput } from '../../admin/organizations/copy/interfaces/organization-copy.interface';
import { MfaFactorInput } from '../mfa/interfaces/mfa.interface';
import { ClientMeta } from '../interfaces/email.interface';
import { SsoSessionLink } from '../sso/interfaces/sso-session-link.interface';
import { sha256 } from '@/shared/utils/crypto/hash.utils';
import { isUniqueViolation } from '@/core/databases/prisma/prisma-errors.utils';

/** bcrypt hash of a random value: compared against when the email has no account, so timing does not leak it. */
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(randomBytes(16).toString('hex'), 10);

/**
 * Strips secrets before a User leaves the API and turns the stored photo key into its public URL (the key itself is
 * never sent). Dropping the key without the URL left the session without `profile_photo_url`, so an uploaded photo
 * never showed in the profile preview or the shell.
 */
const publicUser = <T extends { password?: string | null; profile_photo_key?: string | null }>(user: T) => {
    const { password, profile_photo_key, ...rest } = user;
    return { ...rest, profile_photo_url: profilePhotoUrl(profile_photo_key) };
};

@Injectable()
export class EmailAuthService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly jwtService: CreateJwtService,
        private readonly credentials: CredentialsService,
        private readonly authorization: AuthorizationService,
        private readonly audit: AuditService,
        private readonly organizations: OrganizationSetupService,
        private readonly securityPolicy: SecurityPolicyService,
        private readonly mfa: MfaService,
        private readonly mfaRequirement: MfaRequirementService,
        private readonly rateLimit: AuthRateLimitService,
        private readonly appearance: AccountAppearanceService,
        private readonly preferences: AccountPreferencesService,
        private readonly starterData: StarterDataService,
        private readonly ssoEnforcement: SsoEnforcementService,
        private readonly ssoLogout: SsoLogoutService,
        private readonly copies: OrganizationCopyService,
    ) { }

    async registerWithEmail(dto: RegisterEmailDto, meta: ClientMeta) {
        await this.rateLimit.consume(`register:${meta.ip_address ?? 'unknown'}`, 10, 3600);
        const email = dto.email.trim().toLowerCase();
        // 01 §73: addresses on a domain that requires SSO get their account through SSO (JIT or invitation), not a password.
        await this.ssoEnforcement.assertPasswordAllowed(email);
        if (dto.invitation_token) await this.assertInvitationUsableFor(dto.invitation_token, email);
        const existing = await this.prisma.user.findUnique({ where: { email } });
        // A person added by an admin before signing up (no password yet, e.g. a new hire) claims that user through their
        // invitation; anyone else with an existing user must sign in instead (the invite page sends them to sign in).
        const claim = !!existing && existing.password === null && !!dto.invitation_token;
        if (existing && !claim) {
            throw new ConflictException({
                message: dto.invitation_token ? 'An account with this email already exists. Sign in to accept the invitation.' : 'An account with this email already exists',
                code: 'email_taken',
            });
        }
        if (!dto.organization_name && !dto.invitation_token) {
            throw new BadRequestException({ message: 'Enter your agency name or use an invitation link', code: 'organization_required' });
        }

        // Joining through an invitation follows that organization's password rules (01 §73); a new organization starts on defaults.
        if (dto.invitation_token) this.securityPolicy.assertPassword(dto.password, await this.securityPolicy.passwordRulesForInvitation(dto.invitation_token));
        const password = await bcrypt.hash(dto.password, 10);

        const { user, organizationId } = await this.prisma.$transaction(async (tx) => {
            const account = {
                password,
                first_name: dto.first_name.trim(),
                last_name: dto.last_name.trim(),
                display_name: `${dto.first_name.trim()} ${dto.last_name.trim()}`,
                timezone: validTimezone(dto.timezone),
                password_changed_at: new Date(),
            };
            const user = existing
                ? await tx.user.update({ where: { id: existing.id }, data: { ...account, status: 'ACTIVE' } })
                : await tx.user.create({ data: { email, ...account } });
            let organizationId: string | null = null;
            if (dto.organization_name) {
                const { organization } = await this.organizations.createOrganization(tx, { name: dto.organization_name.trim(), owner_user_id: user.id, timezone: dto.timezone, country: dto.country });
                organizationId = organization.id;
            }
            await tx.user.update({ where: { id: user.id }, data: { default_organization_id: organizationId } });
            return { user, organizationId };
        });

        // Org-owned starter data (skills, labels, tags, categories, tax rates, ...) once the organization is committed.
        if (organizationId) await this.starterData.apply(organizationId);

        let activeOrg = organizationId;
        if (dto.invitation_token) {
            const accepted = await this.acceptInvitation(user.id, dto.invitation_token);
            activeOrg = activeOrg ?? accepted.organization_id;
        }

        const { password_max_age_days: _maxAge, ...session } = await this.issueSession(user.id, user.role, activeOrg, meta);
        await this.audit.record(null, 'user.registered', { resource_type: 'user', resource_id: user.id, metadata: { organization_id: activeOrg } });
        // Joining an organization that requires MFA for everyone: the app sends the person to enrolment first.
        const requirement = await this.mfaRequirement.requirementFor(user.id, activeOrg);
        return { ...session, mfa_enrollment_required: requirement.required, mfa_required_reason: requirement.reason, user: publicUser(user) };
    }

    /**
     * Step 1 of sign-in. Without MFA this returns a session. With MFA it returns `{ mfa_required, mfa_token }`
     * and the session is issued by `completeMfaLogin` (POST /auth/mfa/verify) after a valid code (01 §74).
     */
    async loginWithEmail(dto: LoginEmailDto, meta: ClientMeta) {
        const email = dto.email.trim().toLowerCase();
        await this.rateLimit.consume(`login-ip:${meta.ip_address ?? 'unknown'}`, 30, 300);
        await this.rateLimit.consume(`login-email:${email}`, 10, 300);
        await this.ssoEnforcement.assertPasswordAllowed(email);
        const user = await this.prisma.user.findUnique({ where: { email } });
        // Always run bcrypt so the response time does not reveal whether the email has an account.
        const passwordOk = await bcrypt.compare(dto.password, user?.password || DUMMY_PASSWORD_HASH);
        const ok = !!user && !!user.password && passwordOk;
        if (!ok) {
            await this.audit.record(null, 'user.login_failed', {
                resource_type: 'user',
                resource_id: user?.id ?? null,
                outcome: 'FAILURE',
                metadata: { ip: meta.ip_address, user_agent: meta.user_agent, ...(user ? {} : { unknown_email_hash: sha256(email).slice(0, 16) }) },
            });
            throw new UnauthorizedException({ message: 'Invalid email or password', code: 'invalid_credentials' });
        }
        if (user.status !== 'ACTIVE') throw new ForbiddenException({ message: 'This account is not active', code: 'user_inactive' });

        if (user.mfa_enabled) {
            return { mfa_required: true as const, mfa_token: await this.mfa.createChallenge(user.id), mfa_methods: ['TOTP', 'RECOVERY_CODE'], expires_in_seconds: MFA_CHALLENGE_TTL_SECONDS };
        }
        return this.finishLogin(user, meta, null);
    }

    /** Step 2 of sign-in for users with MFA: the challenge token from step 1 plus a TOTP code or a recovery code. */
    async completeMfaLogin(input: { mfa_token: string } & MfaFactorInput, meta: ClientMeta) {
        const { user_id, method, sso } = await this.mfa.verifyChallenge(input.mfa_token, input, meta.ip_address ?? null);
        const user = await this.prisma.user.findUnique({ where: { id: user_id } });
        if (!user || user.status !== 'ACTIVE') throw new ForbiddenException({ message: 'This account is not active', code: 'user_inactive' });
        const remaining = method === 'RECOVERY_CODE' ? (await this.mfa.status(user.id, null)).recovery_codes.remaining : null;
        // An SSO sign-in that needed the MFA step keeps its identity-provider session (single logout).
        const link = openSsoSessionLink(sso);
        return { ...(await this.finishLogin(user, meta, method, link ? { method: 'sso', sso_configuration_id: link.sso_configuration_id, link } : null)), recovery_codes_remaining: remaining };
    }

    /**
     * Sign-in after the identity provider vouched for the user (01 §69, SsoSignInService). Same rules as a password
     * sign-in from here on: accounts with MFA get the MFA step, then the normal session.
     */
    async signInWithSso(userId: string, ssoConfigurationId: string, meta: ClientMeta, sealedLink: string | null) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || user.status !== 'ACTIVE') throw new ForbiddenException({ message: 'This account is not active', code: 'user_inactive' });
        if (user.mfa_enabled) {
            return { mfa_required: true as const, mfa_token: await this.mfa.createChallenge(user.id, sealedLink), mfa_methods: ['TOTP', 'RECOVERY_CODE'], expires_in_seconds: MFA_CHALLENGE_TTL_SECONDS };
        }
        return this.finishLogin(user, meta, null, { method: 'sso', sso_configuration_id: ssoConfigurationId, link: openSsoSessionLink(sealedLink) });
    }

    private async finishLogin(
        user: { id: string; role: string; default_organization_id: string | null; password_changed_at: Date | null; mfa_enabled: boolean; password?: string },
        meta: ClientMeta,
        mfaMethod: string | null,
        via: { method: 'sso'; sso_configuration_id: string; link: SsoSessionLink | null } | null = null,
    ) {
        const session = await this.issueSession(user.id, user.role, user.default_organization_id, meta, via?.link ?? null);
        await this.prisma.user.update({ where: { id: user.id }, data: { last_login_at: new Date() } });
        await this.audit.record(null, 'user.login', {
            resource_type: 'user',
            resource_id: user.id,
            metadata: { ip: meta.ip_address, mfa: mfaMethod, ...(via ? { method: 'sso', sso_configuration_id: via.sso_configuration_id } : { method: 'password' }) },
        });
        // 01 §73 password max age: the app asks the user to choose a new password (sign-in still succeeds). Not for SSO
        // sign-ins: the identity provider owns those credentials.
        const maxAge = session.password_max_age_days;
        const password_change_required = !via && !!user.password && !!maxAge && (!user.password_changed_at || user.password_changed_at.getTime() < Date.now() - maxAge * 86400_000);
        // 01 §74: members the policy requires to use MFA but who have not enrolled get a session that only reaches
        // /auth/* until they enrol (PermissionsGuard answers 403 mfa_enrollment_required elsewhere).
        const requirement = user.mfa_enabled ? null : await this.mfaRequirement.requirementFor(user.id, user.default_organization_id);
        const { password_max_age_days: _maxAge, ...rest } = session;
        return {
            ...rest,
            password_change_required,
            mfa_enrollment_required: !!requirement?.required,
            mfa_required_reason: requirement?.reason ?? null,
            user: publicUser(user),
        };
    }

    /** Session lifetime and IP allow-list come from the active organization's security policy (01 §72–73). */
    private async issueSession(userId: string, role: string, organizationId: string | null, meta: ClientMeta, ssoLink: SsoSessionLink | null = null) {
        const policy = await this.securityPolicy.sessionPolicy(organizationId);
        this.securityPolicy.assertIpAllowed(policy.allowed_ip_ranges, meta.ip_address);
        this.securityPolicy.assertCountryAllowed(policy.allowed_countries, meta.ip_address);
        const expires = new Date(Date.now() + policy.duration_minutes * 60_000);
        const session = await this.prisma.userSession.create({
            data: {
                user_id: userId,
                active_organization_id: organizationId,
                token_hash: sha256(`${userId}:${Date.now()}:${Math.random()}`),
                user_agent: meta.user_agent?.slice(0, 500) ?? null,
                ip_address: meta.ip_address ?? null,
                location_approx: countryOfIp(meta.ip_address),
                browser: browserName(meta.user_agent),
                expires_at: expires,
                ...ssoSessionColumns(ssoLink),
            },
        });
        const access_token = await this.jwtService.signToken({ id: userId, role, sid: session.id });
        // OAuth style: seconds until the access token expires (not a timestamp).
        const expires_in = Math.max(0, this.jwtService.getExpirationTime(access_token) - Math.floor(Date.now() / 1000));
        return { access_token, expires_in, session_id: session.id, password_max_age_days: policy.password_max_age_days };
    }

    /**
     * Ends the current session. A session signed in with SSO also returns `sso_logout_url`: the app sends the browser
     * there so the identity provider ends its session too (single logout, 01 §69).
     */
    async logout(userId: string, sessionId: string | null) {
        if (!sessionId) return { success: true, sso_logout_url: null };
        const session = await this.prisma.userSession.findFirst({ where: { id: sessionId, user_id: userId } });
        await this.prisma.userSession.updateMany({ where: { id: sessionId, user_id: userId }, data: { revoked_at: new Date(), revoked_reason: 'logout' } });
        await this.credentials.markSessionRevoked(sessionId);
        await this.audit.record(null, 'user.logout', { resource_type: 'user', resource_id: userId, metadata: session?.sso_configuration_id ? { method: 'sso', sso_configuration_id: session.sso_configuration_id } : {} });
        const sso_logout_url = session && !session.revoked_at ? await this.ssoLogout.logoutUrl(session) : null;
        if (session && sso_logout_url) await this.ssoLogout.recordSpInitiated(session, session.active_organization_id);
        return { success: true, sso_logout_url };
    }

    /** Session bootstrap for the app: user, organizations, active organization, effective permissions, enabled modules. */
    async me(userId: string, requestedOrgId: string | null) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new UnauthorizedException({ message: 'User not found', code: 'invalid_token' });

        const memberships = await this.prisma.membership.findMany({
            where: { user_id: userId, organization: { deleted_at: null } },
            select: {
                id: true, status: true, job_title: true, organization_id: true, default_branch_id: true,
                organization: { select: { id: true, display_name: true, slug: true, logo_key: true, logo_dark_key: true, branding: true, default_currency: true, default_timezone: true, country: true } },
            },
            orderBy: { joined_at: 'asc' },
        });
        const customerMemberships = await this.prisma.customerPortalMembership.findMany({
            where: { user_id: userId },
            select: { id: true, organization_id: true, customer_id: true, status: true },
        });

        const activeMemberships = memberships.filter((m) => m.status === 'ACTIVE');
        const active =
            activeMemberships.find((m) => m.organization_id === requestedOrgId) ??
            activeMemberships.find((m) => m.organization_id === user.default_organization_id) ??
            activeMemberships[0] ??
            null;

        let permissions: string[] = [];
        let modules: string[] = [];
        let branches: { id: string; name: string; is_headquarters: boolean }[] = [];
        if (active) {
            const effective = await this.authorization.effectiveFor({ organization_id: active.organization_id, membership_id: active.id });
            permissions = Object.keys(effective.permissions).sort();
            modules = effective.modules;
            branches = await this.prisma.branch.findMany({
                where: { organization_id: active.organization_id, status: 'ACTIVE' },
                select: { id: true, name: true, is_headquarters: true },
                orderBy: [{ is_headquarters: 'desc' }, { name: 'asc' }],
            });
        }

        const requirement = await this.mfaRequirement.requirementFor(userId, active?.organization_id ?? null);

        const [appearance, preferences] = await Promise.all([this.appearance.get(userId, active?.organization_id ?? null), this.preferences.get(userId)]);

        return {
            user: publicUser(user),
            appearance,
            preferences,
            mfa: { enabled: user.mfa_enabled, required: requirement.required, required_reason: requirement.reason, enrollment_required: requirement.required && !user.mfa_enabled },
            organizations: activeMemberships.map((m) => ({ ...m.organization, membership_id: m.id, job_title: m.job_title })),
            active_organization: active ? { ...active.organization, membership_id: active.id, default_branch_id: active.default_branch_id } : null,
            customer_memberships: customerMemberships,
            permissions,
            modules,
            branches,
        };
    }

    async switchOrganization(userId: string, organizationId: string) {
        const membership = await this.prisma.membership.findUnique({ where: { user_id_organization_id: { user_id: userId, organization_id: organizationId } } });
        if (!membership || membership.status !== 'ACTIVE') throw new NotFoundException({ message: 'Organization not found', code: 'organization_not_found' });
        await this.prisma.user.update({ where: { id: userId }, data: { default_organization_id: organizationId } });
        return this.me(userId, organizationId);
    }

    async createOrganization(userId: string, dto: { name: string; timezone?: string; country?: string; copy_from?: CopySourceInput }) {
        // 01 §149 — checked before anything is created, so a refused copy creates no organization.
        const copyFrom = dto.copy_from ? await this.copies.prepare(userId, dto.copy_from) : null;
        const { organization } = await this.prisma.$transaction(async (tx) => {
            const result = await this.organizations.createOrganization(tx, { name: dto.name.trim(), owner_user_id: userId, timezone: dto.timezone, country: dto.country });
            await tx.user.update({ where: { id: userId }, data: { default_organization_id: result.organization.id } });
            return result;
        });
        await this.starterData.apply(organization.id);
        await this.audit.record(null, 'organization.created', { resource_type: 'organization', resource_id: organization.id, metadata: { organization_id: organization.id, ...(copyFrom && { copied_from_organization_id: copyFrom.organization_id, categories: copyFrom.categories }) } });
        if (copyFrom) await this.copies.enqueue(organization.id, userId, copyFrom);
        return this.me(userId, organization.id);
    }

    /**
     * Preview an invitation before signing up / in (public, by token). `has_account` decides where the invite page sends
     * the person (sign in vs. create account). A customer portal invitation also returns the customer company and, when
     * the address belongs to one of its CRM contacts, the contact's name — the sign-up form starts filled with them.
     */
    async invitationPreview(token: string) {
        const invitation = await this.prisma.invitation.findUnique({
            where: { token_hash: sha256(token) },
            select: {
                email: true, status: true, expires_at: true, audience: true, organization_id: true, customer_id: true,
                organization: { select: { display_name: true, logo_key: true } },
                role: { select: { name: true } },
                customer: { select: { name: true, country: true } },
            },
        });
        if (!invitation) throw new NotFoundException({ message: 'Invitation not found', code: 'invitation_not_found' });
        const expired = invitation.expires_at < new Date();
        // A user without a password was added by an admin and has not signed up yet: they create their account.
        const existing = await this.prisma.user.findUnique({ where: { email: invitation.email.toLowerCase() }, select: { password: true } });
        const contact = invitation.customer_id
            ? await this.prisma.crmContact.findFirst({
                where: { organization_id: invitation.organization_id, company_id: invitation.customer_id, archived_at: null, email: { equals: invitation.email, mode: 'insensitive' } },
                select: { first_name: true, last_name: true, address: true },
            })
            : null;
        const contactCountry = (contact?.address as { country?: string } | null)?.country ?? null;
        const { organization_id: _org, customer_id: _customer, organization, customer, ...rest } = invitation;
        return {
            ...rest,
            status: expired && invitation.status === 'PENDING' ? 'EXPIRED' : invitation.status,
            has_account: !!existing?.password,
            organization: { display_name: organization.display_name, logo_url: organizationLogoUrl(organization.logo_key) },
            customer: customer ? { name: customer.name, country: contactCountry ?? customer.country ?? null } : null,
            invitee: contact ? { first_name: contact.first_name, last_name: contact.last_name ?? null } : null,
        };
    }

    /**
     * Sign-up through an invitation (01 §65, 07 §2): only the invited address can use it, and only while it is pending —
     * checked before anything is created, so a refused sign-up leaves no account behind.
     */
    private async assertInvitationUsableFor(token: string, email: string) {
        const invitation = await this.prisma.invitation.findUnique({ where: { token_hash: sha256(token) }, select: { email: true, status: true, expires_at: true } });
        if (!invitation) throw new NotFoundException({ message: 'Invitation not found', code: 'invitation_not_found' });
        if (invitation.status !== 'PENDING' || invitation.expires_at < new Date()) {
            throw new BadRequestException({ message: 'This invitation is no longer valid. Ask for a new one.', code: 'invitation_not_pending' });
        }
        if (invitation.email.toLowerCase() !== email) {
            throw new ForbiddenException({ message: `This invitation is for ${invitation.email}. Sign up with that address.`, code: 'invitation_email_mismatch' });
        }
    }

    /** Accept a MEMBER invitation for the signed-in user (01 §65–66). */
    async acceptInvitation(userId: string, token: string) {
        const invitation = await this.prisma.invitation.findUnique({ where: { token_hash: sha256(token) } });
        if (!invitation) throw new NotFoundException({ message: 'Invitation not found', code: 'invitation_not_found' });
        return this.acceptInvitationRecord(userId, invitation);
    }

    /** Accept a loaded invitation for a user: the token holder, or the person the identity provider vouched for (SSO). */
    async acceptInvitationRecord(userId: string, invitation: Prisma.InvitationGetPayload<object>) {
        if (invitation.status !== 'PENDING') throw new BadRequestException({ message: `Invitation is ${invitation.status.toLowerCase()}`, code: 'invitation_not_pending' });
        if (invitation.expires_at < new Date()) {
            await this.prisma.invitation.update({ where: { id: invitation.id }, data: { status: 'EXPIRED' } });
            throw new BadRequestException({ message: 'Invitation has expired', code: 'invitation_expired' });
        }
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
            throw new ForbiddenException({ message: 'This invitation was sent to a different email address', code: 'invitation_email_mismatch' });
        }

        if (invitation.audience === 'CUSTOMER_PORTAL') {
            const pm = await this.prisma.$transaction(async (tx) => {
                await this.claimInvitation(tx, invitation.id);
                const portalMembership = await tx.customerPortalMembership.upsert({
                    where: { organization_id_customer_id_user_id: { organization_id: invitation.organization_id, customer_id: invitation.customer_id, user_id: userId } },
                    update: { status: 'ACTIVE', role_id: invitation.role_id ?? undefined },
                    create: { user_id: userId, organization_id: invitation.organization_id, customer_id: invitation.customer_id, role_id: invitation.role_id, status: 'ACTIVE' },
                });
                await tx.invitation.update({ where: { id: invitation.id }, data: { status: 'ACCEPTED', accepted_at: new Date(), portal_membership_id: portalMembership.id } });
                return portalMembership;
            });
            return { organization_id: invitation.organization_id, portal_membership_id: pm.id };
        }

        const membership = await this.prisma.$transaction(async (tx) => {
            await this.claimInvitation(tx, invitation.id);
            const existing = await tx.membership.findUnique({ where: { user_id_organization_id: { user_id: userId, organization_id: invitation.organization_id } } });
            const membership = existing
                ? await tx.membership.update({ where: { id: existing.id }, data: { status: 'ACTIVE', deactivated_at: null } })
                : await tx.membership.create({
                    data: {
                        user_id: userId,
                        organization_id: invitation.organization_id,
                        type: invitation.type,
                        status: 'ACTIVE',
                        provisioning_source: 'INVITATION_LINK',
                        invited_by_user_id: invitation.invited_by_user_id,
                        default_branch_id: invitation.branch_id,
                        default_team_id: invitation.team_id,
                    },
                });
            if (invitation.branch_id) {
                await tx.membershipBranch.upsert({
                    where: { membership_id_branch_id: { membership_id: membership.id, branch_id: invitation.branch_id } },
                    update: {},
                    create: { membership_id: membership.id, branch_id: invitation.branch_id, is_primary: true },
                });
            }
            if (invitation.team_id) {
                await tx.teamMembership.upsert({
                    where: { team_id_membership_id: { team_id: invitation.team_id, membership_id: membership.id } },
                    update: {},
                    create: { team_id: invitation.team_id, membership_id: membership.id },
                });
            }
            if (invitation.role_id) {
                await tx.roleAssignment.create({
                    data: {
                        membership_id: membership.id,
                        role_id: invitation.role_id,
                        scope_type: invitation.scope_type,
                        scope_id: invitation.scope_id,
                        valid_until: invitation.valid_until,
                        granted_by_user_id: invitation.invited_by_user_id,
                        reason: 'Invitation accepted',
                    },
                });
            }
            await tx.invitation.update({ where: { id: invitation.id }, data: { status: 'ACCEPTED', accepted_at: new Date(), membership_id: membership.id } });
            if (!user.default_organization_id) await tx.user.update({ where: { id: userId }, data: { default_organization_id: invitation.organization_id } });
            return membership;
        });
        await this.authorization.invalidate(invitation.organization_id);
        const ctx = await this.authorization.contextFor({ organization_id: invitation.organization_id, membership_id: membership.id, channel: 'ui' });
        await this.audit.record(ctx, 'invitation.accepted', { resource_type: 'invitation', resource_id: invitation.id, metadata: { membership_id: membership.id } });
        return { organization_id: invitation.organization_id, membership_id: membership.id };
    }

    /** Single use: only one request can move a PENDING invitation forward (concurrent accepts lose with 409). */
    private async claimInvitation(tx: Prisma.TransactionClient, invitationId: string) {
        const claimed = await tx.invitation.updateMany({ where: { id: invitationId, status: 'PENDING', expires_at: { gt: new Date() } }, data: { status: 'ACCEPTED', accepted_at: new Date() } });
        if (!claimed.count) throw new ConflictException({ message: 'This invitation was already used', code: 'invitation_not_pending' });
    }

    async sessions(userId: string, currentSessionId: string | null) {
        await this.assertCanViewOwnSessions(userId);
        const sessions = await this.prisma.userSession.findMany({
            where: { user_id: userId, revoked_at: null, expires_at: { gt: new Date() } },
            select: { id: true, browser: true, device: true, ip_address: true, last_activity_at: true, created_at: true, user_agent: true },
            orderBy: { created_at: 'desc' },
            take: 50,
        });
        return sessions.map((s) => ({ ...s, current: s.id === currentSessionId }));
    }

    async revokeSession(userId: string, sessionId: string) {
        await this.assertCanViewOwnSessions(userId);
        const res = await this.prisma.userSession.updateMany({ where: { id: sessionId, user_id: userId, revoked_at: null }, data: { revoked_at: new Date(), revoked_reason: 'user_revoked' } });
        if (!res.count) throw new NotFoundException({ message: 'Session not found', code: 'session_not_found' });
        await this.credentials.markSessionRevoked(sessionId);
        return { success: true };
    }

    /** Security policy `members_can_view_sessions` (01 §72): 403 when any of the user's organizations hides sessions from members. */
    private async assertCanViewOwnSessions(userId: string) {
        if (await this.securityPolicy.canViewOwnSessions(userId)) return;
        throw new ForbiddenException({ message: 'Your organization does not let members view or manage their own sessions. Ask an administrator.', code: 'sessions_hidden_by_policy' });
    }

    async updateProfile(userId: string, data: { first_name?: string; last_name?: string; display_name?: string; timezone?: string; locale?: string; language?: string; phone?: string | null }) {
        const before = data.phone !== undefined ? await this.prisma.user.findUnique({ where: { id: userId }, select: { phone: true } }) : null;
        const phoneChanged = !!before && (before.phone ?? null) !== (data.phone ?? null);
        const user = await this.prisma.user
            .update({ where: { id: userId }, data: { ...data, ...(phoneChanged ? { phone_verified_at: null } : {}) } })
            .catch((e) => {
                if (isUniqueViolation(e)) throw new ConflictException({ message: 'This phone number is already used by another account', code: 'phone_taken' });
                throw e;
            });
        if (phoneChanged) await this.audit.record(null, 'user.phone_changed', { resource_type: 'user', resource_id: userId, metadata: { removed: !data.phone } });
        return publicUser(user);
    }

    /** Change own password. Every other session of the user is signed out (the current one stays). */
    async changePassword(userId: string, current: string, next: string, currentSessionId: string | null) {
        await this.rateLimit.consume(`change-password:${userId}`, 5, 900);
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user?.password || !(await bcrypt.compare(current, user.password))) {
            await this.audit.record(null, 'user.password_change_failed', { resource_type: 'user', resource_id: userId, outcome: 'FAILURE', metadata: { reason: 'invalid_current_password' } });
            throw new BadRequestException({ message: 'Current password is incorrect', code: 'invalid_password' });
        }
        this.securityPolicy.assertPassword(next, await this.securityPolicy.passwordRulesForUser(userId));
        await this.prisma.user.update({ where: { id: userId }, data: { password: await bcrypt.hash(next, 10), password_changed_at: new Date() } });
        const revoked = await this.revokeUserSessions(userId, currentSessionId, 'password_changed');
        await this.audit.record(null, 'user.password_changed', { resource_type: 'user', resource_id: userId, metadata: { other_sessions_revoked: revoked } });
        return { success: true, other_sessions_revoked: revoked };
    }

    /** Revoke every active session of a user except `keepSessionId`; returns how many were revoked. */
    async revokeUserSessions(userId: string, keepSessionId: string | null, reason: string): Promise<number> {
        const sessions = await this.prisma.userSession.findMany({
            where: { user_id: userId, revoked_at: null, ...(keepSessionId ? { id: { not: keepSessionId } } : {}) },
            select: { id: true },
        });
        if (!sessions.length) return 0;
        const ids = sessions.map((x) => x.id);
        await this.prisma.userSession.updateMany({ where: { id: { in: ids }, revoked_at: null }, data: { revoked_at: new Date(), revoked_reason: reason } });
        for (const id of ids) await this.credentials.markSessionRevoked(id);
        return ids.length;
    }
}

function browserName(ua?: string | null): string | null {
    if (!ua) return null;
    if (/Edg\//.test(ua)) return 'Edge';
    if (/Chrome\//.test(ua)) return 'Chrome';
    if (/Firefox\//.test(ua)) return 'Firefox';
    if (/Safari\//.test(ua)) return 'Safari';
    return 'Other';
}
