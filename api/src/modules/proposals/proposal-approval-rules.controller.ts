import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { ProposalTemplatesService } from './proposal-templates.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { CreateApprovalRuleDto, UpdateApprovalRuleDto } from './dto/proposal-template.dto';

export const RULE_PARAM = { name: 'id', description: 'ID of the proposal approval rule (UUID).' };

@ApiTags('Proposals · Approval rules')
@ApiBearerAuth()
@Controller('proposal-approval-rules')
@UseGuards(JwtGuard, PermissionsGuard)
export class ProposalApprovalRulesController {
    constructor(private readonly templates: ProposalTemplatesService) { }

    @ApiOperation({
        summary: 'List proposal approval rules',
        description: 'Returns every proposal approval rule of the organization, ordered by `priority` (lowest first) then creation date, with its conditions, steps, `enabled` flag and `approvers` (the members named in its steps). Disabled rules are included. Not paginated. Use the review preview of a proposal version to see which rules would apply to it.',
    })
    @Get()
    @RequirePermission('proposals.approval_rules.manage')
    findAll(@CurrentOrg() ctx: OrgContext) {
        return this.templates.rules(ctx);
    }

    @ApiOperation({
        summary: 'Create a proposal approval rule',
        description: [
            'Creates a rule that requires approval before a proposal version can be sent. When a version is submitted, every enabled rule whose conditions all match its totals adds its steps; steps run in order of their number. With no matching rule, submitting approves the version at once.',
            '',
            'Conditions test `gross_total`, `net_total`, `discount_percent`, `discount_total`, `recurring_monthly`, `currency` or `requires_contract`. Priority defaults to 100 and `enabled` to `true`.',
            '',
            'Errors: `409` `approver_not_found` when an approver is not a member. Records an audit event.',
        ].join('\n'),
    })
    @Post()
    @RequirePermission('proposals.approval_rules.manage')
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateApprovalRuleDto) {
        return this.templates.createRule(ctx, dto);
    }

    @ApiOperation({
        summary: 'Update a proposal approval rule',
        description: 'Changes the fields you send; `conditions` and `steps` are replaced as a whole. Versions already submitted keep their approval steps. Set `enabled: false` to pause the rule. Errors: `404` `proposal_approval_rule_not_found`; `409` `approver_not_found`. Records an audit event with before and after values.',
    })
    @ApiParam(RULE_PARAM)
    @Patch(':id')
    @RequirePermission('proposals.approval_rules.manage')
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateApprovalRuleDto) {
        return this.templates.updateRule(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Delete a proposal approval rule',
        description: 'Deletes the rule permanently (it does not go to the trash). Approval steps it already created on submitted versions stay. Returns `{ success: true }`; `404` `proposal_approval_rule_not_found`. Records an audit event. To pause a rule instead, set `enabled: false`.',
    })
    @ApiParam(RULE_PARAM)
    @Delete(':id')
    @RequirePermission('proposals.approval_rules.manage')
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.deleteRule(ctx, id);
    }
}
