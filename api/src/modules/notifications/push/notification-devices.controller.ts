import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Headers, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { PushDevicesService } from './push-devices.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { MANAGE_OWN_PREFERENCES } from '../notifications.constants';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodBodyPipe } from '@/shared/pipes/zod-body.pipe';
import { RegisterPushDeviceInput, RegisterPushDeviceSchema } from '../dto/notification-device.dto';

export const DEVICE_ID = { name: 'id', description: 'ID of one of your push devices (UUID).' };

/**
 * 14 §5 — my push devices (mockup 14 "Devices", /notifications/preferences/devices). Own rows only: other users' devices are 404.
 * Registered before the inbox controller so `/notifications/devices` never hits `/notifications/:id`.
 */
@ApiTags('Notifications · Devices')
@ApiBearerAuth()
@Controller('notifications/devices')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationDevicesController {
    constructor(private readonly devices: PushDevicesService) { }

    @Get('push-config')
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'Get the Web Push configuration',
        description: 'Returns `{ public_key, organization_enabled }`: the VAPID public key to pass as `applicationServerKey` to `pushManager.subscribe()`, and whether the organization enabled the push channel. Without it, registered devices receive nothing from this organization. Only signed-in members can call it (`403` `devices_require_user`).',
    })
    config(@CurrentOrg() ctx: OrgContext) {
        return this.devices.config(ctx);
    }

    @Get()
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'List my push devices',
        description: 'Returns the browsers registered for push under your user account, active ones first, then by last use: platform, device name, app version, locale, `last_seen_at`, `failure_count` and `disabled_at` (set after repeated failed sends). Push tokens and subscription keys are never returned. Devices belong to your user, so they are shared across your organizations.',
    })
    list(@CurrentOrg() ctx: OrgContext) {
        return this.devices.list(ctx);
    }

    @Post()
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'Register a push device',
        description: [
            'Registers the current browser for push notifications with the `PushSubscription` from `pushManager.subscribe()`. Idempotent per subscription endpoint: registering the same browser again refreshes it, re-enables it and resets its failure count; on a shared browser it moves to you. The device name defaults to the browser and OS from the `User-Agent` header.',
            '',
            'A new device records an audit event and publishes `notification.device.registered`. Returns the device without its token. Body errors answer `400` `validation_failed`.',
        ].join('\n'),
    })
    register(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(RegisterPushDeviceSchema)) dto: RegisterPushDeviceInput, @Headers('user-agent') ua?: string) {
        return this.devices.register(ctx, dto, ua);
    }

    @Delete(':id')
    @ApiParam(DEVICE_ID)
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'Remove a push device',
        description: 'Deletes one of your devices; it receives no more pushes. Another user\'s device answers `404` `device_not_found`. Records an audit event, publishes `notification.device.removed` and returns `{ success: true }`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.devices.remove(ctx, id);
    }

    @Post(':id/test')
    @ApiParam(DEVICE_ID)
    @RequirePermission(MANAGE_OWN_PREFERENCES)
    @ApiOperation({
        summary: 'Send a test push',
        description: 'Sends a test push notification to one of your devices right away and returns `{ ok, removed, error }`. A successful test re-enables a disabled device. When the push service reports the subscription as expired, the device is deleted and `removed` is `true`. Only browser devices can receive pushes. Records an audit event.',
    })
    test(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.devices.test(ctx, id);
    }
}
