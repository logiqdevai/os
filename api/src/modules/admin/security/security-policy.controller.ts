import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { SecurityPolicyService } from './security-policy.service';
import { UpdateSecurityPolicyInput, UpdateSecurityPolicySchema } from './dto/security-policy.dto';
import { AdminBody } from '@/shared/pipes/zod-body.pipe';

/** Organization security policy. Manage-only screen: there is no read-only variant. */
@ApiTags('Admin · Security policy')
@ApiBearerAuth()
@Controller('security-policy')
@UseGuards(JwtGuard, PermissionsGuard)
export class SecurityPolicyController {
    constructor(private readonly policy: SecurityPolicyService) { }

    @Get()
    @RequirePermission('organizations.security.manage')
    @ApiOperation({
        summary: 'Get the security policy',
        description: [
            'Returns the organization\'s security policy: MFA requirements, password rules, session lifetime and idle timeout, allowed email domains, IP ranges and countries, who may invite, session visibility and whether SSO is required.',
            '',
            'An organization that never saved a policy gets the defaults, with `is_default: true` and `updated_at: null`. `context` helps avoid lock-outs: `caller_ip` (your current address), `sso_enabled` (an identity provider is enabled) and `verified_domains` (number of verified domains).',
        ].join('\n'),
    })
    get(@CurrentOrg() ctx: OrgContext) {
        return this.policy.get(ctx);
    }

    @Patch()
    @RequirePermission('organizations.security.manage')
    @ApiOperation({
        summary: 'Update the security policy',
        description: [
            'Changes the fields you send and keeps the rest; the first save creates the policy from the defaults. Returns the full policy in the same shape as the read endpoint. New MFA requirements and idle timeouts apply immediately.',
            '',
            '**Lock-out guards.**',
            '- `400` `ip_lockout` when `allowed_ip_ranges` would not include your current address.',
            '- `400` `country_lockout` when `allowed_countries` would not include the country of your current address.',
            '- `400` `mfa_self_enrollment_required` when a new `mfa_policy` would require two-step verification from you and you have not set it up (API keys and service accounts are exempt).',
            '- `409` `sso_not_ready` when turning on `sso_required` without an enabled identity provider and a verified domain.',
            '- `400` `domains_required` when turning on `restrict_invitations_to_domains` without any `allowed_email_domains`.',
            '',
            'When something changes, an `organization.security_policy_changed` audit event records the before and after values, and the `organizations.security_policy.changed` event is published with the changed field names.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Body(AdminBody(UpdateSecurityPolicySchema)) dto: UpdateSecurityPolicyInput) {
        return this.policy.update(ctx, dto);
    }
}
