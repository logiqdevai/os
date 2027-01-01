import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { TicketConfigService } from './ticket-config.service';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ArchiveTicketStatusDto, CreateTicketCategoryDto, CreateTicketStatusDto, ReorderDto, UpdateTicketCategoryDto, UpdateTicketStatusDto } from './dto/ticket-config.dto';

export const ARCHIVED_QUERY = { name: 'archived', required: false, description: 'Send `true` to include archived entries. Default: only active ones.', schema: { type: 'string', enum: ['true', 'false'] } };

@ApiTags('Support · Ticket setup')
@ApiBearerAuth()
@Controller('support')
@UseGuards(JwtGuard, PermissionsGuard)
export class TicketConfigController {
    constructor(private readonly config: TicketConfigService) { }

    @Get('ticket-statuses')
    @RequireAnyPermission('support.tickets.read', 'support.settings.manage')
    @ApiQuery(ARCHIVED_QUERY)
    @ApiOperation({
        summary: 'List ticket statuses',
        description: [
            'Returns the ticket statuses of the organization in their display order, each with its category, color, customer label, SLA pause flag, allowed transitions and the number of tickets using it.',
            '',
            'The first call creates the six default statuses (New, Open, Waiting on customer, On hold, Resolved, Closed) when the organization has none.',
        ].join('\n'),
    })
    statuses(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.config.statuses(ctx, archived === 'true');
    }

    @Post('ticket-statuses')
    @RequirePermission('support.settings.manage')
    @ApiOperation({
        summary: 'Create a ticket status',
        description: [
            'Adds a status at the end of the list. The slug is generated from the name and made unique. The `category` decides how the status behaves: `NEW`, `OPEN`, `PENDING_CUSTOMER` and `ON_HOLD` count as open; `RESOLVED` and `CLOSED` count as closed and drive resolution timestamps and CSAT.',
            '',
            'Setting `is_default: true` makes it the status of new tickets and clears the flag on the previous default. Records an audit event and publishes `support.ticket_status.created`.',
        ].join('\n'),
    })
    createStatus(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTicketStatusDto) {
        return this.config.createStatus(ctx, dto);
    }

    @Post('ticket-statuses/reorder')
    @RequirePermission('support.settings.manage')
    @ApiOperation({
        summary: 'Reorder ticket statuses',
        description: 'Sets the display order of statuses to the order of `ids` and returns the active statuses in their new order. Every ID must belong to the organization (`404` `ticket_status_not_found`). Records an audit event.',
    })
    reorderStatuses(@CurrentOrg() ctx: OrgContext, @Body() dto: ReorderDto) {
        return this.config.reorderStatuses(ctx, dto.ids);
    }

    @Patch('ticket-statuses/:id')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the ticket status (UUID).' })
    @ApiOperation({
        summary: 'Update a ticket status',
        description: 'Updates the fields you send. The slug does not change when the name does, so `allowed_transitions` lists that reference it keep working. Setting `is_default: true` clears the flag on every other status. Records an audit event and publishes `support.ticket_status.updated`.',
    })
    updateStatus(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTicketStatusDto) {
        return this.config.updateStatus(ctx, id, dto);
    }

    @Post('ticket-statuses/:id/archive')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the ticket status to archive (UUID).' })
    @ApiOperation({
        summary: 'Archive a ticket status',
        description: [
            'Archives a status so it can no longer be used. Tickets currently in it move to `replacement_status_id`; the response reports how many were moved in `moved`.',
            '',
            '**Errors.** `409` `ticket_status_is_default` for the default status (make another one the default first); `409` `ticket_status_in_use` with `count` when tickets use the status and no replacement was given; `400` `ticket_status_replacement_same` when the replacement is the status itself.',
        ].join('\n'),
    })
    archiveStatus(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ArchiveTicketStatusDto) {
        return this.config.archiveStatus(ctx, id, dto);
    }

    @Post('ticket-statuses/:id/restore')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the archived ticket status (UUID).' })
    @ApiOperation({
        summary: 'Restore a ticket status',
        description: 'Makes an archived status available again and returns it. Tickets that were moved to a replacement when it was archived stay where they are. Records an audit event and publishes `support.ticket_status.restored`.',
    })
    restoreStatus(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.restoreStatus(ctx, id);
    }

    @Get('ticket-categories')
    @RequireAnyPermission('support.tickets.read', 'support.settings.manage')
    @ApiQuery(ARCHIVED_QUERY)
    @ApiOperation({
        summary: 'List ticket categories',
        description: 'Returns the ticket categories in their display order, each with its parent category, routing defaults (team, inbox, priority, SLA policy, project), AI hints and the number of tickets in it. Categories can be nested through `parent_category_id`.',
    })
    categories(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.config.categories(ctx, archived === 'true');
    }

    @Post('ticket-categories')
    @RequirePermission('support.settings.manage')
    @ApiOperation({
        summary: 'Create a ticket category',
        description: [
            'Adds a category at the end of the list; the slug is generated from the name. A ticket created in the category takes its default team, inbox, priority, SLA policy and, when converted to a task, its default project, unless the request sets them.',
            '',
            'Records an audit event and publishes `support.ticket_category.created`. Answers `409` `ticket_category_conflict` when a category with this name exists, and `404` `reference_not_found` for an unknown parent, team, inbox, SLA policy or project.',
        ].join('\n'),
    })
    createCategory(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTicketCategoryDto) {
        return this.config.createCategory(ctx, dto);
    }

    @Patch('ticket-categories/:id')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the ticket category (UUID).' })
    @ApiOperation({
        summary: 'Update a ticket category',
        description: 'Updates the fields you send; send `null` to clear a default. Changes apply to tickets created afterwards. Records an audit event and publishes `support.ticket_category.updated`. Answers `400` `ticket_category_cycle` when the category is set as its own parent and `404` `reference_not_found` for unknown references.',
    })
    updateCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTicketCategoryDto) {
        return this.config.updateCategory(ctx, id, dto);
    }

    @Post('ticket-categories/:id/archive')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the ticket category to archive (UUID).' })
    @ApiOperation({
        summary: 'Archive a ticket category',
        description: 'Archives the category so it can no longer be picked for tickets; tickets already in it keep it. Returns the category. Records an audit event.',
    })
    archiveCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.archiveCategory(ctx, id);
    }

    @Post('ticket-categories/:id/restore')
    @RequirePermission('support.settings.manage')
    @ApiParam({ name: 'id', description: 'ID of the archived ticket category (UUID).' })
    @ApiOperation({
        summary: 'Restore a ticket category',
        description: 'Makes an archived category available again and returns it. Records an audit event and publishes `support.ticket_category.restored`.',
    })
    restoreCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.config.restoreCategory(ctx, id);
    }
}
