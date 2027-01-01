import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { NotificationAdminService } from '../notification-admin.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodBodyPipe } from '@/shared/pipes/zod-body.pipe';
import { SetOrgDefaultInput, SetOrgDefaultSchema } from '../../dto/notification-admin.dto';

/** 14 §6 layer 4 — organization defaults per module / event type and mandatory events. */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller('notification-defaults')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationDefaultsController {
    constructor(private readonly admin: NotificationAdminService) { }

    @Get()
    @RequirePermission('notifications.defaults.manage')
    @ApiOperation({
        summary: 'List notification defaults',
        description: 'Returns the organization\'s defaults, which apply to members who have not set their own preference: `modules` (one row per module) and `events` (overrides for single event types), plus the organization\'s `enabled_channels`, `portal_enabled_channels` and the `available_modules`.',
    })
    list(@CurrentOrg() ctx: OrgContext) {
        return this.admin.listDefaults(ctx);
    }

    @Put()
    @RequirePermission('notifications.defaults.manage')
    @ApiOperation({
        summary: 'Set a notification default',
        description: [
            'Creates or replaces the default for exactly one `module` or one `event_type_id`: whether it is on, which channels it uses (in-app is always included), delivery mode and digest frequency.',
            '',
            '`is_mandatory: true` makes the event (or every event of the module) mandatory: members can no longer turn it off and it skips their preferences and delivery rules. Changing `is_mandatory` is recorded as the sensitive audit event `notification.default_mandatory_changed`. Answers `404` `event_type_not_found`. Publishes `notification.default.updated`.',
        ].join('\n'),
    })
    set(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(SetOrgDefaultSchema)) dto: SetOrgDefaultInput) {
        return this.admin.setDefault(ctx, dto);
    }

    @Delete(':id')
    @ApiParam({ name: 'id', description: 'ID of the organization default (UUID).' })
    @RequirePermission('notifications.defaults.manage')
    @ApiOperation({
        summary: 'Remove a notification default',
        description: 'Deletes an organization default, so the module default (for an event override) or the platform default applies again. Removing a mandatory default is flagged as sensitive in the audit event. Answers `404` `default_not_found`. Publishes `notification.default.removed` and returns `{ success: true }`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.removeDefault(ctx, id);
    }
}
