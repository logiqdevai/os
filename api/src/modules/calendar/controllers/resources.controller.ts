import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { ResourcesService } from '../resources.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { CALENDAR_READ_ANY } from '../calendar.constants';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { CreateResourceDto, ResourceQuery, ResourceQuerySchema, UpdateResourceDto } from '../dto/availability.dto';
import { CalendarRange, CalendarRangeSchema } from '../dto/calendar-range-query.schema';
import { BookingActionDto } from '../dto/booking.dto';

export const RESOURCE_ID = { name: 'id', description: 'ID of the room or equipment (UUID).' };

/** 19 §6 — rooms and equipment. */
@ApiTags('Calendar · Resources')
@ApiBearerAuth()
@Controller('calendar/resources')
@UseGuards(JwtGuard, PermissionsGuard)
export class ResourcesController {
    constructor(private readonly resources: ResourcesService) { }

    @Get()
    @RequireAnyPermission(...CALENDAR_READ_ANY)
    @ApiOperation({
        summary: 'List rooms and equipment',
        description: [
            "Returns the organization's bookable resources (rooms, equipment, vehicles and others) with their branch, sorted by kind and then name.",
            '',
            "Filter by `kind` or `search` (name or location); `archived=true` lists archived resources instead of active ones. Book a resource by adding it to an event's `resource_ids`.",
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ResourceQuerySchema)) query: ResourceQuery) {
        return this.resources.list(ctx, query);
    }

    @Get('requests')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'List resource requests',
        description: [
            "Returns the resource bookings waiting for approval across the organization, oldest first: each with the resource, and the event's title, times and organizer.",
            '',
            'Only resources with `requires_approval` produce requests; bookings on cancelled events are left out. Approve or decline each one with the request endpoints.',
        ].join('\n'),
    })
    requests(@CurrentOrg() ctx: OrgContext) {
        return this.resources.requests(ctx);
    }

    @Get(':id/schedule')
    @RequireAnyPermission(...CALENDAR_READ_ANY)
    @ApiOperation({
        summary: 'Get a resource schedule',
        description: [
            'Returns `{ resource, bookings }`: the resource and its approved and requested bookings in `[from, to)`, with recurring events expanded, sorted by start. Each booking has its start, end, status, event ID and title.',
            '',
            'Bookings on private events of other people show as "Busy" without an event ID. Answers `404` `resource_not_found`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    schedule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(CalendarRangeSchema)) q: CalendarRange) {
        return this.resources.schedule(ctx, id, q.from, q.to);
    }

    @Post()
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Create a resource',
        description: [
            'Creates a bookable room, equipment, vehicle or other resource (kind defaults to `ROOM`) with optional code, capacity, location, color and branch. A resource calendar is created with it for conflict checks.',
            '',
            'With `requires_approval`, bookings start as requests that a resource manager approves. Errors: `409` `resource_code_taken`, `404` `branch_not_found`. Audited as `calendar_resource.created`; emits `calendar.resource_created`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateResourceDto) {
        return this.resources.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Update a resource',
        description: [
            'Updates a resource. Send only the fields to change. A new name or color is copied to its resource calendar. Changing `requires_approval` affects new bookings only; existing requests and approvals keep their status.',
            '',
            'Errors: `404` `resource_not_found`, `404` `branch_not_found`, `409` `resource_code_taken`. Audited as `calendar_resource.updated`; emits `calendar.resource_updated`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateResourceDto) {
        return this.resources.update(ctx, id, dto);
    }

    @Post(':id/archive')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Archive a resource',
        description: [
            'Archives a resource and its resource calendar so it is no longer offered for booking. Existing bookings stay on their events, and requests already waiting stay in the approval list. Archived resources are listed with `archived=true` and can be restored at any time.',
            '',
            'Answers `404` `resource_not_found`. Audited as `calendar_resource.archived`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.resources.archive(ctx, id, true);
    }

    @Post(':id/restore')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Restore a resource',
        description: [
            'Restores an archived resource and its resource calendar so it can be booked again and appears in the resource list. Its existing bookings are unchanged. Restoring a resource that is not archived changes nothing.',
            '',
            'Answers `404` `resource_not_found`. Audited as `calendar_resource.restored`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.resources.archive(ctx, id, false);
    }

    @Post(':id/requests/:eventId/approve')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Approve a resource request',
        description: [
            'Approves the booking of this resource on an event. The optional `reason` is saved as the decision note. The event organizer is notified.',
            '',
            'Before approving, the resource is checked against its other approved bookings; a clash answers `409` `resource_conflict`. Answers `404` `resource_request_not_found` when the event did not request this resource. Audited as `calendar_resource.request_approved`; emits `calendar.resource_approved`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    @ApiParam({ name: 'eventId', description: 'ID of the event that requested the resource (UUID).' })
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('eventId', ParseUUIDPipe) eventId: string, @Body() dto: BookingActionDto) {
        return this.resources.decide(ctx, eventId, id, true, dto.reason);
    }

    @Post(':id/requests/:eventId/decline')
    @RequirePermission('calendar.resources.manage')
    @ApiOperation({
        summary: 'Decline a resource request',
        description: [
            'Declines the booking of this resource on an event. The optional `reason` is saved as the decision note. The event keeps its other details and the organizer is notified.',
            '',
            'Answers `404` `resource_request_not_found` when the event did not request this resource. Audited as `calendar_resource.request_declined`; emits `calendar.resource_declined`.',
        ].join('\n'),
    })
    @ApiParam(RESOURCE_ID)
    @ApiParam({ name: 'eventId', description: 'ID of the event that requested the resource (UUID).' })
    decline(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('eventId', ParseUUIDPipe) eventId: string, @Body() dto: BookingActionDto) {
        return this.resources.decide(ctx, eventId, id, false, dto.reason);
    }
}
