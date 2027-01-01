import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ContractObligationStatus } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ContractObligationsService } from './obligations.service';
import { CreateObligationDto, ObligationQuery, ObligationQuerySchema, UpdateObligationDto } from './dto/obligation.dto';

const READ = 'contracts.contracts.read';
const MANAGE = 'contracts.obligations.manage';

const ID_PARAM = { name: 'id', description: 'ID of the obligation (UUID).' };

@ApiTags('Contracts · Obligations')
@ApiBearerAuth()
@Controller('contract-obligations')
@UseGuards(JwtGuard, PermissionsGuard)
export class ContractObligationsController {
    constructor(private readonly obligations: ContractObligationsService) { }

    @Get() @RequirePermission(READ)
    @ApiOperation({
        summary: 'List contract obligations',
        description: [
            'Returns a paginated list of obligations across the contracts you can see (contracts in the trash excluded). AI suggestions that are pending review or rejected are not listed.',
            '',
            'Filter by `contract_id`, `status` (comma-separated), `type`, `responsible_membership_id`, `mine=true` (assigned to you), `overdue=true` (open with a past due date) or `due_within_days` (open and due between today and N days from now). `search` matches the title.',
            '',
            'Default order is by due date (empty dates last), then newest first; `order_by` accepts `due_date`, `created_at`, `title` or `status`. Each item includes the contract, the source section, the `responsible` member and `is_overdue`, which is `true` for `OPEN`, `IN_PROGRESS` or `OVERDUE` obligations whose due date has passed.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ObligationQuerySchema)) q: ObligationQuery) { return this.obligations.findAll(ctx, q); }

    @Get(':id') @RequirePermission(READ)
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Get a contract obligation',
        description: 'Returns one obligation with its contract, source section, `responsible` member and derived `is_overdue`. Answers `404` `obligation_not_found` when it does not exist, its contract is in the trash or outside your scope. Obligations that are AI suggestions still waiting for review are returned too.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.obligations.findOne(ctx, id); }

    @Post() @RequirePermission(MANAGE)
    @ApiOperation({
        summary: 'Create a contract obligation',
        description: [
            'Adds an obligation to a contract you can see: something a party must do or deliver (deliverable, payment, report, renewal notice, SLA, security review, customer approval). Optionally link the contract section it comes from, the responsible party, a responsible member and a project.',
            '',
            'Errors: `404` `contract_not_found`; `400` `section_not_found` or `party_not_found` when the section or party is not part of this contract; `404` `membership_not_found` or `project_not_found`. Records an audit event on the contract and publishes `contracts.obligation.created` with the responsible member as assignee.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateObligationDto) { return this.obligations.create(ctx, dto); }

    @Patch(':id') @RequirePermission(MANAGE)
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Update a contract obligation',
        description: [
            'Changes the fields you send, including `status`. Setting `FULFILLED` stamps `fulfilled_at` (once); any other status clears it.',
            '',
            'Errors: `404` `obligation_not_found`; `400` `section_not_found` or `party_not_found`; `404` `membership_not_found` or `project_not_found`. Records an audit event and publishes `contracts.obligation.fulfilled` when the status becomes `FULFILLED`, otherwise `contracts.obligation.updated`.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateObligationDto) { return this.obligations.update(ctx, id, dto); }

    @Post(':id/fulfil') @RequirePermission(MANAGE)
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Mark a contract obligation as fulfilled',
        description: 'Shortcut for setting `status` to `FULFILLED`. Stamps `fulfilled_at` the first time, records an audit event and publishes `contracts.obligation.fulfilled`. Works from any status. Returns the updated obligation; `404` `obligation_not_found` when it does not exist or is outside your scope.',
    })
    fulfil(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.obligations.setStatus(ctx, id, ContractObligationStatus.FULFILLED); }

    @Post(':id/waive') @RequirePermission(MANAGE)
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Waive a contract obligation',
        description: 'Shortcut for setting `status` to `WAIVED`: the obligation no longer needs to be met and is not counted as open or overdue. Clears `fulfilled_at`, records an audit event and publishes `contracts.obligation.updated`. Returns the updated obligation; `404` `obligation_not_found`.',
    })
    waive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.obligations.setStatus(ctx, id, ContractObligationStatus.WAIVED); }

    @Delete(':id') @RequirePermission(MANAGE)
    @ApiParam(ID_PARAM)
    @ApiOperation({
        summary: 'Delete a contract obligation',
        description: 'Moves the obligation to the Contracts trash, where it can be restored until the trash period ends (restoring needs the contract to be out of the trash first); after that it is deleted for good. `404` `obligation_not_found` when it does not exist or is outside your scope.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) { return this.obligations.remove(ctx, id); }
}
