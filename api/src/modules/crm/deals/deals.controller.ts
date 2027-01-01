import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { sendCsv } from '../common/send-csv';
import { AssignOwnerDto } from '../companies/dto/company.dto';
import { CrmDealsService } from './deals.service';
import {
    BoardQuery, BoardQuerySchema, ChangeStageDto, CreateDealDto, DealContactDto, DealQuery, DealQuerySchema,
    LostDealDto, ReopenDealDto, ReplaceLineItemsDto, UpdateDealDto, WonDealDto,
} from './dto/deal.dto';

@ApiTags('CRM · Deals')
@ApiBearerAuth()
@Controller('crm/deals')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmDealsController {
    constructor(private readonly deals: CrmDealsService) { }

    @Get()
    @RequirePermission('crm.deals.read')
    @ApiOperation({
        summary: 'List deals',
        description: [
            'Returns a paginated list of deals, newest first by default. Archived and merged deals are left out; pass `archived=true` to list archived ones.',
            '',
            '`search` matches deal name and company name. Filter by pipeline, stage, status, owner (`me`, `unassigned` or a membership ID), company, contact, team, branch, expected close date range, tag or a custom field value. `order_by` accepts `name`, `value`, `expected_close_date`, `created_at`, `updated_at` or `stage_entered_at`.',
            '',
            'Each deal includes its company, primary contact, owner, stage, pipeline, tags and `weighted_value` (value × probability). `summary` gives the total count and value of all matching deals. Without an organization-wide `crm.deals.read` scope you only see deals you own, co-own or manage, of teams, branches or customers in your scope, or shared with you. Money fields are `null` and `financials_hidden` is `true` without `crm.financials.read`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DealQuerySchema)) query: DealQuery) {
        return this.deals.findAll(ctx, query);
    }

    @Get('board')
    @RequirePermission('crm.deals.read')
    @ApiOperation({
        summary: 'Get the pipeline board',
        description: [
            'Returns one pipeline as a board: every stage with its deal cards, `count`, `total_value` and `weighted_value`, plus `totals` for the open stages. Open columns are sorted by expected close date; won and lost columns show deals updated in the last `closed_days` days, newest first.',
            '',
            'Cards include `weighted_value` and `is_stale` (the deal has been in its stage longer than the stage stale limit). Counts and totals cover the whole column even when only `per_stage` cards are returned. Money figures are `null` and `financials_hidden` is `true` without `crm.financials.read`.',
        ].join('\n'),
    })
    board(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BoardQuerySchema)) query: BoardQuery) {
        return this.deals.board(ctx, query);
    }

    @Get('export')
    @RequirePermission('crm.deals.export')
    @ApiOperation({
        summary: 'Export deals as CSV',
        description: [
            'Downloads the deals matching the same filters as the list (up to 10,000, newest first) as a UTF-8 CSV file. Columns: ID, name, pipeline, stage, status, company, primary contact, owner, value and currency (only with `crm.financials.read`), probability, expected and actual close dates, created date, then one column per active custom field.',
            '',
            'The file name is in `Content-Disposition` and the row count in `X-Record-Count`. Records a `crm.records.exported` audit event and publishes the event of the same name.',
        ].join('\n'),
    })
    @ApiProduces('text/csv')
    async export(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DealQuerySchema)) query: DealQuery, @Res() res: Response) {
        sendCsv(res, await this.deals.export(ctx, query));
    }

    @Get(':id')
    @RequirePermission('crm.deals.read')
    @ApiOperation({
        summary: 'Get a deal',
        description: [
            'Returns one deal with everything needed for its detail page: company, contacts (primary and additional, with roles), owners, team, branch, lead source, loss reason, linked project, the leads it was converted from, line items, the last 50 stage changes, all stages of its pipeline (`pipeline_stages`), tags and `custom_fields`.',
            '',
            'Computed fields: `days_in_stage` and `weighted_value`. Money fields and line items are hidden without `crm.financials.read`. Answers `404` `deal_not_found` when it does not exist or is outside your scope.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.deals.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('crm.deals.create')
    @ApiOperation({
        summary: 'Create a deal',
        description: [
            'Creates a deal in a pipeline stage: the default pipeline and its first open stage when omitted. Probability and forecast category come from the stage, currency from the pipeline (then the organization), and the team from the pipeline. You become the owner unless `owner_membership_id` is given.',
            '',
            'The first stage history entry is recorded. `value` is stored only with `crm.financials.read`. Custom field values go in `custom_fields`. Records a `crm.deal.created` audit event and publishes the event of the same name.',
            '',
            '**Errors.** `400` `stage_not_in_pipeline`; `403` `permission_denied` when assigning other people without `crm.deals.assign`; `404` `reference_not_found` or `pipeline_not_found`; `400` `custom_field_unknown` or `custom_field_invalid`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateDealDto) {
        return this.deals.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('crm.deals.update')
    @ApiOperation({
        summary: 'Update a deal',
        description: [
            'Updates the fields you send. To move the deal between stages use the stage, won, lost and reopen endpoints. Changing the owner, secondary owner or project manager needs `crm.deals.assign` and publishes `crm.deal.assigned`. `value` is ignored without `crm.financials.read` or when the deal has line items.',
            '',
            'Records a `crm.deal.updated` audit event and publishes the event of the same name.',
            '',
            '**Errors.** `404` `deal_not_found` outside your `crm.deals.update` scope; `403` `permission_denied`; `404` `reference_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDealDto) {
        return this.deals.update(ctx, id, dto);
    }

    @Post(':id/stage')
    @RequirePermission('crm.deals.change_stage')
    @ApiOperation({
        summary: 'Move a deal to a stage',
        description: [
            'Moves the deal to `stage_id` and returns the full deal. Status (`OPEN`, `WON`, `LOST`), probability and forecast category follow the stage, and a stage history entry records the time spent in the previous stage. A stage of another pipeline moves the deal to that pipeline.',
            '',
            'Moving to the won stage sets the close date and, unless `set_customer` is `false`, turns a prospect company into a customer. Moving to the lost stage needs `lost_reason_id`. Moving back to an open stage clears the close date and loss reason. Sending the current stage with only `probability` updates the probability.',
            '',
            'Records an audit event and publishes `crm.deal.stage_changed`, plus `crm.deal.won` or `crm.deal.lost` when the status changes. Answers `404` `stage_not_found`, `400` `lost_reason_required` and `404` `deal_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    changeStage(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ChangeStageDto) {
        return this.deals.changeStage(ctx, id, dto);
    }

    @Post(':id/won')
    @RequirePermission('crm.deals.change_stage')
    @ApiOperation({
        summary: 'Mark a deal as won',
        description: 'Moves the deal to the won stage of its pipeline, with the same effects as moving it there: status `WON`, close date (today unless given), stage history, and a prospect company becomes a customer unless `set_customer` is `false`. Publishes `crm.deal.won`. Deals linked to a proposal are also marked won automatically when the proposal is accepted.',
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    won(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WonDealDto) {
        return this.deals.markWon(ctx, id, dto);
    }

    @Post(':id/lost')
    @RequirePermission('crm.deals.change_stage')
    @ApiOperation({
        summary: 'Mark a deal as lost',
        description: 'Moves the deal to the lost stage of its pipeline with a loss reason from the CRM settings, optionally a free-text explanation and the competitor. Sets status `LOST` and the close date (today unless given), records the stage history and publishes `crm.deal.lost`. Answers `404` `reference_not_found` for an unknown loss reason.',
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    lost(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LostDealDto) {
        return this.deals.markLost(ctx, id, dto);
    }

    @Post(':id/reopen')
    @RequirePermission('crm.deals.update')
    @ApiOperation({
        summary: 'Reopen a deal',
        description: 'Moves a closed deal (won, lost or abandoned) back to an open stage: `stage_id`, or the last open stage it was in. Clears the close date and loss reason, resets probability and forecast category from the stage, records the stage history and a `crm.deal.reopened` audit event, and publishes the event of the same name. Answers `409` `deal_open` when the deal is already open and `400` `stage_not_in_pipeline` for a stage that is not an open stage of its pipeline.',
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    reopen(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReopenDealDto) {
        return this.deals.reopen(ctx, id, dto.stage_id);
    }

    @Post(':id/assign')
    @RequirePermission('crm.deals.assign')
    @ApiOperation({
        summary: 'Assign a deal',
        description: 'Sets the owner of the deal to `owner_membership_id`. The deal must be in your `crm.deals.assign` scope. Records a `crm.deal.assigned` audit event and publishes the event of the same name, which notifies the people on the deal.',
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    assign(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignOwnerDto) {
        return this.deals.assign(ctx, id, dto.owner_membership_id);
    }

    @Put(':id/line-items')
    @RequirePermission('crm.deals.update', 'crm.financials.read')
    @ApiOperation({
        summary: 'Replace deal line items',
        description: [
            "Replaces all line items of the deal and recomputes its totals: `value` (net after line and order discounts), `recurring_value`, `one_time_value`, `discount_amount`, `discount_percent` and `tax_amount`. Each line's net is quantity × unit price minus its discount; tax is applied to the net. Returns the full deal.",
            '',
            'An order discount above the limit of your discount policy needs `crm.deals.approve_discount`, and you are then recorded as the approver. Records a `crm.deal.line_items_changed` audit event and publishes `crm.deal.updated`.',
            '',
            '**Errors.** `403` `discount_needs_approval` (with `limit`); `404` `deal_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    lineItems(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReplaceLineItemsDto) {
        return this.deals.replaceLineItems(ctx, id, dto.items, dto.discount_percent);
    }

    @Post(':id/contacts')
    @RequirePermission('crm.deals.update')
    @ApiOperation({
        summary: 'Add a contact to a deal',
        description: 'Adds a contact to the deal with an optional role, or updates the role when the contact is already on it. Returns `{ success: true }` and records a `crm.deal.contact_added` audit event. Answers `404` `reference_not_found` for an unknown contact.',
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    addContact(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DealContactDto) {
        return this.deals.addContact(ctx, id, dto.contact_id, dto.role);
    }

    @Delete(':id/contacts/:contactId')
    @RequirePermission('crm.deals.update')
    @ApiOperation({
        summary: 'Remove a contact from a deal',
        description: 'Removes an additional contact from the deal; the contact record itself is kept. Returns `{ success: true }` and records a `crm.deal.contact_removed` audit event. Answers `404` `deal_contact_not_found` when the contact is not on the deal.',
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    @ApiParam({ name: 'contactId', description: 'ID of the contact to remove (UUID).' })
    removeContact(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('contactId', ParseUUIDPipe) contactId: string) {
        return this.deals.removeContact(ctx, id, contactId);
    }

    @Post(':id/archive')
    @RequirePermission('crm.deals.archive')
    @ApiOperation({
        summary: 'Archive a deal',
        description: 'Archives the deal: it leaves lists, the board, the dashboard and reports but keeps its data, and can be restored at any time. Records a `crm.deal.archived` audit event and publishes the event of the same name.',
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.deals.archive(ctx, id, true);
    }

    @Post(':id/restore')
    @RequirePermission('crm.deals.archive')
    @ApiOperation({
        summary: 'Restore a deal',
        description: 'Unarchives the deal so it appears in lists, the board and reports again. Records a `crm.deal.restored` audit event and publishes the event of the same name.',
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.deals.archive(ctx, id, false);
    }

    @Delete(':id')
    @RequirePermission('crm.deals.delete')
    @ApiOperation({
        summary: 'Delete a deal',
        description: "Moves the deal to the CRM trash and returns `{ id, trashed, purge_at }`. It can be restored from the trash until `purge_at` (the organization's retention period); after that it is deleted for good with its notes, tags and custom field values. Records an audit event and publishes `crm.deal.trashed`.",
    })
    @ApiParam({ name: 'id', description: 'ID of the deal (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.deals.remove(ctx, id);
    }
}
