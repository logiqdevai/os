import { Module } from '@nestjs/common';
import { OverviewModule } from './overview/overview.module';
import { MembersModule } from './members/members.module';
import { InvitationsModule } from './invitations/invitations.module';
import { BranchesModule } from './branches/branches.module';
import { RolesModule } from './roles/roles.module';
import { PermissionsModule } from './permissions/permissions.module';
import { OrganizationModule } from './organization/organization.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { ApiKeysModule } from './api-keys/api-keys.module';
import { ServiceAccountsModule } from './service-accounts/service-accounts.module';
import { ApiActivityModule } from './api-activity/api-activity.module';
import { AiUsageModule } from './ai-usage/ai-usage.module';
import { McpConnectionsModule } from './mcp-connections/mcp-connections.module';
import { AuditLogModule } from './audit/audit-log.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { SessionsModule } from './sessions/sessions.module';
import { SecurityPolicyModule } from './security/security-policy.module';
import { DomainsModule } from './domains/domains.module';
import { SsoModule } from './sso/sso.module';
import { DelegationsModule } from './delegations/delegations.module';
import { AccessReviewsModule } from './access-reviews/access-reviews.module';
import { RetentionModule } from './retention/retention.module';

/**
 * Module 01 Administration (docs/features/01-users-organizations-permissions.md). Teams is registered on its own
 * (reference module); everything else in the admin area is bundled here so feature-modules.ts needs one line.
 */
@Module({
    imports: [
        OverviewModule,
        MembersModule,
        InvitationsModule,
        BranchesModule,
        RolesModule,
        PermissionsModule,
        OrganizationModule,
        OrganizationsModule,
        ApiKeysModule,
        ServiceAccountsModule,
        ApiActivityModule,
        AiUsageModule,
        McpConnectionsModule,
        AuditLogModule,
        IntegrationsModule,
        SessionsModule,
        SecurityPolicyModule,
        DomainsModule,
        SsoModule,
        DelegationsModule,
        AccessReviewsModule,
        RetentionModule,
    ],
})
export class AdminModule { }
