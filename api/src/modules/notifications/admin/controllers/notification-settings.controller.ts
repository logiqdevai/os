import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { NotificationAdminService } from '../notification-admin.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodBodyPipe } from '@/shared/pipes/zod-body.pipe';
import { UpdateOrgSettingsInput, UpdateOrgSettingsSchema } from '../../dto/notification-admin.dto';

/** 14 §5, §8, §11 — organization notification settings. */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller('notification-settings')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationSettingsController {
    constructor(private readonly admin: NotificationAdminService) { }

    @Get()
    @RequirePermission('notifications.settings.manage')
    @ApiOperation({
        summary: 'Get notification settings',
        description: 'Returns the organization\'s notification settings (defaults when never saved): enabled channels for members and the customer portal, sender identities, default level and digest timing, preview hiding, delivery retry settings, retention and whether notification webhook events are published. `providers` tells whether email (your own Resend connection) and SMS (your own Twilio connection) are connected, and how many member browsers can receive push. Also lists the available email and SMS sender identities.',
    })
    get(@CurrentOrg() ctx: OrgContext) {
        return this.admin.getSettings(ctx);
    }

    @Patch()
    @RequirePermission('notifications.settings.manage')
    @ApiOperation({
        summary: 'Update notification settings',
        description: 'Changes the organization\'s notification settings; omitted fields keep their value. In-app is always kept in `enabled_channels`. Sender identities must belong to the organization and match the channel (`404` `sender_identity_not_found`). Records an audit event with the previous values, publishes `notification.settings.updated` and returns the settings as on the get endpoint.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(UpdateOrgSettingsSchema)) dto: UpdateOrgSettingsInput) {
        return this.admin.updateSettings(ctx, dto);
    }
}
