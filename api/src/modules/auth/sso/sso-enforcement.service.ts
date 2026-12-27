import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';

export const emailDomain = (email: string) => email.trim().toLowerCase().split('@')[1]?.replace(/\.$/, '') ?? '';

/**
 * 01 §73 "SSO requirement": an email on a verified domain of an organization that requires SSO (with an enabled
 * identity provider) cannot sign in or sign up with a password. The answer depends on the domain only, never on whether
 * the address has an account, so it does not reveal accounts.
 */
@Injectable()
export class SsoEnforcementService {
    constructor(private readonly prisma: PrismaService) { }

    async requiredForEmail(email: string): Promise<boolean> {
        const domain = emailDomain(email);
        if (!domain) return false;
        const row = await this.prisma.organizationDomain.findFirst({
            where: {
                domain,
                status: 'VERIFIED',
                organization: { security_policy: { sso_required: true }, sso_configurations: { some: { enabled: true } } },
            },
            select: { id: true },
        });
        return !!row;
    }

    async assertPasswordAllowed(email: string) {
        if (await this.requiredForEmail(email)) {
            throw new ForbiddenException({ message: 'Your organization requires single sign-on. Use “Sign in with SSO”.', code: 'sso_required' });
        }
    }
}
