import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { IncidentsService } from './incidents.service';
import { CreateIncidentDto, IncidentQuery, IncidentQuerySchema, IncidentTicketsDto, IncidentUpdateDto, UpdateIncidentDto } from './dto/incident.dto';

@ApiTags('Support · Incidents')
@ApiBearerAuth()
@Controller('support/incidents')
@UseGuards(JwtGuard, PermissionsGuard)
export class IncidentsController {
    constructor(private readonly incidents: IncidentsService) { }

    @Get()
    @RequirePermission('support.tickets.read')
    @ApiOperation({
        summary: 'List incidents',
        description: 'Returns a paginated list of incidents (problems affecting several customers, grouping their tickets), open ones first and then most recently resolved, newest first within each. Filter by `status` and `severity`; `search` matches the title. Each row includes its latest timeline update and the number of linked tickets.',
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(IncidentQuerySchema)) q: IncidentQuery) {
        return this.incidents.findAll(ctx, q);
    }

    @Get(':id')
    @RequirePermission('support.tickets.read')
    @ApiParam({ name: 'id', description: 'ID of the incident (UUID).' })
    @ApiOperation({
        summary: 'Get an incident',
        description: 'Returns an incident with its owner, its full timeline of updates (newest first, with authors) and its linked tickets. Only the tickets within your visibility scope on `support.tickets.read` are listed. Answers `404` `incident_not_found`.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.incidents.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('support.tickets.update')
    @ApiOperation({
        summary: 'Create an incident',
        description: [
            'Declares an incident in the `CONFIRMED` status and returns it. Default severity `MINOR`; the owner defaults to you. Tickets in `ticket_ids` are linked to it, and `first_reported_at` is the creation time of the oldest of them (or now).',
            '',
            'Records an audit event and publishes `support.incident.created`. Answers `404` `ticket_not_found` when a ticket does not exist or is outside your visibility scope.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateIncidentDto) {
        return this.incidents.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('support.tickets.update')
    @ApiParam({ name: 'id', description: 'ID of the incident (UUID).' })
    @ApiOperation({
        summary: 'Update an incident',
        description: [
            'Updates the fields you send and returns the incident. Use `status` to confirm (`CONFIRMED`), dismiss (`DISMISSED`) or resolve (`RESOLVED`) it: resolving sets `resolved_at`, any other status clears it. Tickets in `ticket_ids` are added to the incident; existing links are kept.',
            '',
            'Records an audit event and publishes `support.incident.resolved` when it was resolved, `support.incident.updated` otherwise. Answers `404` `ticket_not_found` for tickets you cannot see.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateIncidentDto) {
        return this.incidents.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequirePermission('support.tickets.delete')
    @ApiParam({ name: 'id', description: 'ID of the incident (UUID).' })
    @ApiOperation({
        summary: 'Delete an incident',
        description: 'Moves the incident to the Support trash, where it can be restored until the trash period ends. Its tickets keep the link meanwhile, but tickets no longer show a trashed incident. The link is removed only when the incident is permanently deleted.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.incidents.remove(ctx, id);
    }

    @Post(':id/tickets')
    @RequirePermission('support.tickets.update')
    @ApiParam({ name: 'id', description: 'ID of the incident (UUID).' })
    @ApiOperation({
        summary: 'Attach tickets to an incident',
        description: 'Links the tickets in `ticket_ids` to the incident, moving them from any other incident, updates its ticket count and returns the incident. Records an audit event and publishes `support.incident.updated`. Answers `404` `ticket_not_found` when a ticket does not exist or is outside your visibility scope.',
    })
    attach(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IncidentTicketsDto) {
        return this.incidents.attachTickets(ctx, id, dto.ticket_ids);
    }

    @Delete(':id/tickets/:ticketId')
    @RequirePermission('support.tickets.update')
    @ApiParam({ name: 'id', description: 'ID of the incident (UUID).' })
    @ApiParam({ name: 'ticketId', description: 'ID of the ticket to detach (UUID).' })
    @ApiOperation({
        summary: 'Detach a ticket from an incident',
        description: 'Removes the link between the ticket and the incident, updates the ticket count and returns the incident. Detaching a ticket that is not linked changes nothing. Records an audit event.',
    })
    detach(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('ticketId', ParseUUIDPipe) ticketId: string) {
        return this.incidents.detachTicket(ctx, id, ticketId);
    }

    @Post(':id/updates')
    @RequirePermission('support.tickets.update')
    @ApiParam({ name: 'id', description: 'ID of the incident (UUID).' })
    @ApiOperation({
        summary: 'Post an incident update',
        description: [
            'Adds a status-page style update (`INVESTIGATING`, `IDENTIFIED`, `MONITORING` or `RESOLVED`) to the incident timeline and returns it. An update with status `RESOLVED` also resolves the incident.',
            '',
            'Updates are internal by default. With `customer_visible: true` they are published to customers in the portal; this needs `support.incidents.publish` (`403` `permission_denied`). Records an audit event and publishes `support.incident.update_published` (with the customers whose tickets are linked) or `support.incident.update_added`.',
        ].join('\n'),
    })
    postUpdate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IncidentUpdateDto) {
        return this.incidents.postUpdate(ctx, id, dto);
    }
}
