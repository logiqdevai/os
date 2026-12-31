import { Controller, Get, Module, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { OverviewService } from './overview.service';

@ApiTags('Admin · Overview')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtGuard, PermissionsGuard)
export class OverviewController {
    constructor(private readonly overview: OverviewService) { }

    @Get('overview')
    @RequireAnyPermission('users.members.read', 'organizations.audit.read', 'organizations.settings.manage', 'users.roles.read', 'organizations.teams.read', 'organizations.branches.read')
    @ApiOperation({
        summary: 'Get the admin overview',
        description: [
            'Returns a one-call summary of the organization for an administration dashboard. Each block is filled only when you hold the permission for its data and is `null` otherwise:',
            '',
            '- `members` (`users.members.read`): active, suspended, deactivated and external counts, plus MFA coverage in percent.',
            '- `invitations` (`users.members.invite` or `users.members.read`): pending member invitations and those expiring within 2 days.',
            '- `structure`: counts of active branches (`organizations.branches.read`) and teams (`organizations.teams.read`).',
            '- `roles` (`users.roles.read`): custom roles, draft roles, system templates and role assignments expiring within 14 days.',
            '- `security` (`organizations.modules.manage`): the modules that are switched off.',
            '- `developers`: active API keys, active service accounts, MCP calls awaiting confirmation and integration totals with errors, each `null` without its own permission.',
            '- `recent_sensitive_events` (`organizations.audit.read`): the 8 latest sensitive audit events.',
            '',
            '`onboarding` is always present and flags setup steps already done (invited someone, branches, teams, an integration, branding).',
        ].join('\n'),
    })
    get(@CurrentOrg() ctx: OrgContext) {
        return this.overview.get(ctx);
    }
}

@Module({
    controllers: [OverviewController],
    providers: [OverviewService],
})
export class OverviewModule { }
