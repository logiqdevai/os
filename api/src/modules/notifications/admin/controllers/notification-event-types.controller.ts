import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { NotificationAdminService } from '../notification-admin.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { CreateEventTypeInput, CreateEventTypeSchema, EventTypeQuery, EventTypeQuerySchema, UpdateEventTypeInput, UpdateEventTypeSchema } from '../../dto/notification-admin.dto';
import { ZodBodyPipe } from '@/shared/pipes/zod-body.pipe';

/** Viewing the catalog is open to anyone who administers any part of notifications (mockup 14 "Event catalog"). */
export const CATALOG_VIEW = ['notifications.defaults.manage', 'notifications.event_types.manage', 'notifications.templates.manage', 'notifications.delivery_rules.manage'];

export const EVENT_TYPE_ID = { name: 'id', description: 'ID of the notification event type (UUID).' };

/** 14 §4, §14 — event catalog. Platform rows (organization_id null) are read-only. */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller('notification-event-types')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationEventTypesController {
    constructor(private readonly admin: NotificationAdminService) { }

    @Get()
    @RequireAnyPermission(...CATALOG_VIEW)
    @ApiOperation({
        summary: 'List notification event types',
        description: [
            'Returns a page of the event catalog: platform event types (defined by the platform, read-only) and your organization\'s own, sorted by module and key. Each has `scope` (`platform` or `organization`), category, priority, default and forced channels, `mandatory_by_default`, plus your organization\'s overrides: `org_mandatory`, `org_enabled` and `org_template_count`.',
            '',
            'Filter by `module`, `category`, `scope`, `mandatory` and `active`; `search` matches key and name. The response also carries catalog-wide `stats` (total, mandatory, customer-visible).',
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(EventTypeQuerySchema)) q: EventTypeQuery) {
        return this.admin.listEventTypes(ctx, q);
    }

    @Get(':id')
    @ApiParam(EVENT_TYPE_ID)
    @RequireAnyPermission(...CATALOG_VIEW)
    @ApiOperation({
        summary: 'Get a notification event type',
        description: 'Returns one event type with `editable` (only organization event types), your organization\'s templates for it, its organization default, the delivery rules that target it, the 20 most recent events received and `stats.notifications_30d`. Answers `404` `event_type_not_found`.',
    })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.getEventType(ctx, id);
    }

    @Post()
    @RequirePermission('notifications.event_types.manage')
    @ApiOperation({
        summary: 'Create a notification event type',
        description: 'Registers an event type of your own organization, for example for notifications your workflows send. The `key` must be unique in the organization (`409` `event_type_key_taken`); `default_channels` defaults to in-app only. Creating a mandatory event type is flagged as sensitive in the audit event. Publishes `notification.event_type.created`.',
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(CreateEventTypeSchema)) dto: CreateEventTypeInput) {
        return this.admin.createEventType(ctx, dto);
    }

    @Patch(':id')
    @ApiParam(EVENT_TYPE_ID)
    @RequirePermission('notifications.event_types.manage')
    @ApiOperation({
        summary: 'Update a notification event type',
        description: 'Changes an organization event type; `key` and `module` cannot change. Platform event types answer `403` `platform_event_type_read_only`: adapt them with organization defaults and templates instead. Changing `mandatory_by_default` is flagged as sensitive in the audit event. Publishes `notification.event_type.updated`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodBodyPipe(UpdateEventTypeSchema)) dto: UpdateEventTypeInput) {
        return this.admin.updateEventType(ctx, id, dto);
    }

    @Post(':id/deprecate')
    @ApiParam(EVENT_TYPE_ID)
    @RequirePermission('notifications.event_types.manage')
    @ApiOperation({
        summary: 'Deprecate a notification event type',
        description: 'Marks an organization event type as deprecated and inactive: it disappears from members\' preference lists, while past notifications and their history are kept. Platform event types answer `403` `platform_event_type_read_only`. Records an audit event and publishes `notification.event_type.deprecated`.',
    })
    deprecate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.deprecateEventType(ctx, id);
    }
}
