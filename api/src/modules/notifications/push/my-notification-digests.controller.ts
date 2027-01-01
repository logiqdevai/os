import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { PushDevicesService } from './push-devices.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { MANAGE_OWN_PREFERENCES } from '../notifications.constants';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { MyDigestQuery, MyDigestQuerySchema } from '../dto/notification-device.dto';

/** 14 §8 — my digest history (mockup 14 "Quiet hours and digests"). */
@ApiTags('Notifications · Preferences')
@ApiBearerAuth()
@Controller('notifications/digests')
@UseGuards(JwtGuard, PermissionsGuard)
export class MyNotificationDigestsController {
    constructor(private readonly devices: PushDevicesService) { }

    @Get()
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'List my digests',
        description: 'Returns a page of your notification digests in this organization, newest scheduled first (20 per page by default): frequency, channel, module, status, number of items, the period covered, when it was scheduled and sent, and the failure reason. Filter by `status`.',
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(MyDigestQuerySchema)) q: MyDigestQuery) {
        return this.devices.digests(ctx, q);
    }
}
