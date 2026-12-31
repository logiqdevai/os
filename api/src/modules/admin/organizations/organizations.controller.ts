import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { OrganizationsService } from './organizations.service';

@ApiTags('Admin · Organizations')
@ApiBearerAuth()
@Controller('organizations')
@UseGuards(JwtGuard)
export class OrganizationsController {
    constructor(private readonly organizations: OrganizationsService) { }

    @Get()
    @ApiOperation({
        summary: 'List your organizations',
        description: [
            'Lists every organization the signed-in user is an active member of, oldest membership first. Each entry has the name, status, logos, the user\'s organization-wide `roles`, `active_members` and `is_default` (where new sessions open).',
            '',
            'It also says what the user may do with it: `can_delete` (holds `organizations.organization.delete` and is a member of at least one other organization, since the last one cannot be removed), `can_copy` and `copy_categories` (holds `organizations.organization.copy`; the categories they can copy into a new organization). `copy` is the latest copy into this organization the user started, with its `status` (`QUEUED`, `RUNNING`, `COMPLETED`, `FAILED`) and `result`: what was copied per category.',
            '',
            'To switch, call `POST /auth/switch-organization/:organizationId`; to remove the active organization, `DELETE /organization`; to create one (optionally from an existing one), `POST /auth/organizations`.',
        ].join('\n'),
    })
    mine(@CurrentUser('id') userId: string) {
        return this.organizations.mine(userId);
    }
}
