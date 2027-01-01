import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PortalCustomerService } from './portal-customer.service';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';

/** Session bootstrap that needs only a signed-in user (before a company is chosen). */
@ApiTags('Client portal · Customer')
@ApiBearerAuth()
@Controller('portal/me')
@UseGuards(JwtGuard)
export class PortalSessionController {
    constructor(private readonly portal: PortalCustomerService) { }

    @Get('memberships')
    @ApiOperation({
        summary: 'List your portal memberships',
        description: 'Lists every company the signed-in user can open in the client portal: the membership `id`, the agency `organization` (name, logo, slug), the customer `company`, your role name and when you were last active, most recently used first. Send the chosen `id` as the `X-Portal-Membership-Id` header on the other portal endpoints when there is more than one.',
    })
    memberships(@CurrentUser('id') userId: string) {
        return this.portal.memberships(userId);
    }
}
