import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { SlaPoliciesService } from './sla-policies.service';
import { CreateSlaPolicyDto, UpdateSlaPolicyDto } from './dto/sla-policy.dto';

@ApiTags('Support · SLA policies')
@ApiBearerAuth()
@Controller('support/sla-policies')
@UseGuards(JwtGuard, PermissionsGuard)
export class SlaPoliciesController {
    constructor(private readonly policies: SlaPoliciesService) { }

    @Get()
    @RequireAnyPermission('support.tickets.read', 'support.sla_policies.manage')
    @ApiQuery({ name: 'archived', required: false, description: 'Send `true` to include archived policies. Default: only active policies.', schema: { type: 'string', enum: ['true', 'false'] } })
    @ApiOperation({
        summary: 'List SLA policies',
        description: 'Returns the SLA policies of the organization, the default one first, each with its targets per priority (urgent first) and the number of unresolved tickets using it. The first call creates a default `Standard` policy when the organization has none.',
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.policies.findAll(ctx, archived === 'true');
    }

    @Get(':id')
    @RequireAnyPermission('support.tickets.read', 'support.sla_policies.manage')
    @ApiParam({ name: 'id', description: 'ID of the SLA policy (UUID).' })
    @ApiOperation({
        summary: 'Get an SLA policy',
        description: 'Returns one policy, archived or not, with its conditions, at-risk threshold, business-hours setting and targets per priority. Answers `404` `sla_policy_not_found`.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.policies.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('support.sla_policies.manage')
    @ApiOperation({
        summary: 'Create an SLA policy',
        description: [
            'Creates a policy with response and resolution targets per ticket priority. A new ticket gets a policy in this order: the one set on the ticket, the category default, the inbox default, the first non-default policy whose `conditions` match the ticket, then the default policy.',
            '',
            'Targets are in minutes, counted in calendar time or, with `use_business_hours`, only during the organization business hours. A ticket is flagged at risk when `at_risk_threshold_percent` of a target time has passed (default 80). `is_default: true` makes it the default policy in the support settings.',
            '',
            'Records an audit event and publishes `support.sla_policy.created`. **Errors.** `409` `sla_policy_conflict` for a duplicate name; `400` `sla_target_duplicate` when a priority is listed twice; `400` `sla_target_invalid` when a resolution time is shorter than the first response time.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateSlaPolicyDto) {
        return this.policies.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('support.sla_policies.manage')
    @ApiParam({ name: 'id', description: 'ID of the SLA policy (UUID).' })
    @ApiOperation({
        summary: 'Update an SLA policy',
        description: 'Updates the fields you send and returns the policy. When `targets` is sent it replaces all targets of the policy. Changes apply to timers started afterwards; running timers of existing tickets keep their due dates until the ticket priority or policy changes. Records an audit event and publishes `support.sla_policy.updated`. Same errors as on create.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSlaPolicyDto) {
        return this.policies.update(ctx, id, dto);
    }

    @Post(':id/archive')
    @RequirePermission('support.sla_policies.manage')
    @ApiParam({ name: 'id', description: 'ID of the SLA policy (UUID).' })
    @ApiOperation({
        summary: 'Archive an SLA policy',
        description: 'Archives the policy so new tickets no longer get it; tickets that already use it keep their timers. Returns the policy. Records an audit event and publishes `support.sla_policy.archived`. Answers `409` `sla_policy_is_default` for the default policy.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.policies.archive(ctx, id);
    }

    @Post(':id/restore')
    @RequirePermission('support.sla_policies.manage')
    @ApiParam({ name: 'id', description: 'ID of the SLA policy (UUID).' })
    @ApiOperation({
        summary: 'Restore an SLA policy',
        description: 'Makes an archived policy available again and returns it. Records an audit event and publishes `support.sla_policy.restored`.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.policies.restore(ctx, id);
    }
}
