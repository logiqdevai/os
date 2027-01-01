import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { NotificationAdminService } from '../notification-admin.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodBodyPipe } from '@/shared/pipes/zod-body.pipe';
import { CreateDeliveryRuleInput, CreateDeliveryRuleSchema, UpdateDeliveryRuleInput, UpdateDeliveryRuleSchema } from '../../dto/notification-admin.dto';

/** 14 §9, §16 — dedup / coalesce / throttle / suppress rules. */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller('notification-delivery-rules')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationDeliveryRulesController {
    constructor(private readonly admin: NotificationAdminService) { }

    @Get()
    @RequirePermission('notifications.delivery_rules.manage')
    @ApiOperation({
        summary: 'List delivery rules',
        description: 'Returns all delivery rules of the organization in evaluation order (lowest `priority` first), each with its target event type, if any.',
    })
    list(@CurrentOrg() ctx: OrgContext) {
        return this.admin.listRules(ctx);
    }

    @Post()
    @RequirePermission('notifications.delivery_rules.manage')
    @ApiOperation({
        summary: 'Create a delivery rule',
        description: [
            'Creates a rule that filters notifications before delivery, for one event type, one module or everything, optionally limited to one channel:',
            '',
            '- `SUPPRESS` drops matching notifications.',
            '- `DEDUPLICATE` skips the same event on the same record within `window_seconds`.',
            '- `THROTTLE` allows at most `max_per_window` per recipient within `window_seconds`.',
            '- `COALESCE` folds a new in-app notification into the recipient\'s unread one with the same `coalesce_key`.',
            '',
            'Mandatory events are never filtered. Validation errors answer `400` `validation_failed`; an unknown event type answers `404` `event_type_not_found`. Takes effect within seconds. Records an audit event and publishes `notification.delivery_rule.created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(CreateDeliveryRuleSchema)) dto: CreateDeliveryRuleInput) {
        return this.admin.createRule(ctx, dto);
    }

    @Patch(':id')
    @ApiParam({ name: 'id', description: 'ID of the delivery rule (UUID).' })
    @RequirePermission('notifications.delivery_rules.manage')
    @ApiOperation({
        summary: 'Update a delivery rule',
        description: 'Changes a rule; omitted fields keep their value. Use `is_active` to turn it on or off and `priority` to reorder. The merged rule is validated like on create (`400` `validation_failed`). Answers `404` `delivery_rule_not_found`. Records an audit event and publishes `notification.delivery_rule.updated`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodBodyPipe(UpdateDeliveryRuleSchema)) dto: UpdateDeliveryRuleInput) {
        return this.admin.updateRule(ctx, id, dto);
    }

    @Delete(':id')
    @ApiParam({ name: 'id', description: 'ID of the delivery rule (UUID).' })
    @RequirePermission('notifications.delivery_rules.manage')
    @ApiOperation({
        summary: 'Delete a delivery rule',
        description: 'Permanently deletes a rule. Answers `404` `delivery_rule_not_found`. Records an audit event, publishes `notification.delivery_rule.deleted` and returns `{ success: true }`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.deleteRule(ctx, id);
    }
}
