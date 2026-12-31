import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ProposalTemplatesService } from './proposal-templates.service';
import { CreateApprovalRuleDto, CreateProposalTemplateDto, UpdateApprovalRuleDto, UpdateProposalTemplateDto } from './dto/proposal-template.dto';
import { ProposalTemplateQuery, ProposalTemplateQuerySchema } from './dto/proposal-query.schema';

const TEMPLATE_PARAM = { name: 'id', description: 'ID of the proposal template (UUID).' };
const RULE_PARAM = { name: 'id', description: 'ID of the proposal approval rule (UUID).' };

@ApiTags('Proposals · Templates')
@ApiBearerAuth()
@Controller('proposal-templates')
@UseGuards(JwtGuard, PermissionsGuard)
export class ProposalTemplatesController {
    constructor(private readonly templates: ProposalTemplatesService) { }

    @Get()
    @RequireAnyPermission('proposals.templates.manage', 'proposals.proposals.create')
    @ApiOperation({
        summary: 'List proposal templates',
        description: 'Returns a paginated list of proposal templates, the default template first. `search` matches name and description; filter by `work_type` and `language`. Archived templates are excluded unless `archived=true`, which returns only archived ones. Sort with `order_by` on `name` (default), `updated_at` or `created_at`. Each template includes its sections, defaults, current `version` and the number of proposals that use it.',
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ProposalTemplateQuerySchema)) query: ProposalTemplateQuery) {
        return this.templates.findAll(ctx, query);
    }

    @ApiOperation({
        summary: 'Get a proposal template',
        description: 'Returns the template with its sections, defaults (payment terms, line items, payment schedule, tax), variables and validity, the 20 most recent version snapshots (number, change summary, author, date) and the number of proposals created from it. `404` `proposal_template_not_found`.',
    })
    @ApiParam(TEMPLATE_PARAM)
    @Get(':id')
    @RequireAnyPermission('proposals.templates.manage', 'proposals.proposals.create')
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.findOne(ctx, id);
    }

    @ApiOperation({
        summary: 'Create a proposal template',
        description: [
            'Creates a template and its first version snapshot. Proposals created from it copy its sections (with `{{variables}}` such as `{{customer.name}}`), default line items, payment schedule, payment terms and validity days; later template changes never touch existing proposals.',
            '',
            'With `is_default: true` it becomes the organization default and the previous default is unset. Records an audit event and publishes `proposals.template.created`.',
        ].join('\n'),
    })
    @Post()
    @RequirePermission('proposals.templates.manage')
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateProposalTemplateDto) {
        return this.templates.create(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('proposals.templates.manage')
    @ApiParam(TEMPLATE_PARAM)
    @ApiOperation({
        summary: 'Update a proposal template',
        description: 'Changes the fields you send. When `sections`, `defaults`, `variables` or `default_validity_days` change, the template `version` goes up and a new immutable version snapshot is stored with `change_summary`. `is_default: true` unsets the previous default. Proposals already created are not affected. `404` `proposal_template_not_found`. Records an audit event and publishes `proposals.template.updated`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProposalTemplateDto) {
        return this.templates.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Duplicate a proposal template',
        description: 'Creates a new template named "<name> (copy)" with the same description, work type, language, sections, defaults, variables and validity. The copy is never the default. Returns the new template. Records an audit event and publishes `proposals.template.created`. `404` `proposal_template_not_found`.',
    })
    @ApiParam(TEMPLATE_PARAM)
    @Post(':id/duplicate')
    @RequirePermission('proposals.templates.manage')
    duplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.duplicate(ctx, id);
    }

    @ApiOperation({
        summary: 'Archive a proposal template',
        description: 'Sets `archived_at` so the template leaves the list and the new-proposal picker. An archived template is no longer the default. Proposals created from it are not affected. Returns the template; `404` `proposal_template_not_found`. Records an audit event.',
    })
    @ApiParam(TEMPLATE_PARAM)
    @Post(':id/archive')
    @RequirePermission('proposals.templates.manage')
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.archive(ctx, id);
    }

    @ApiOperation({
        summary: 'Restore an archived proposal template',
        description: 'Clears `archived_at` so the template is listed again. It does not become the default again; set `is_default` with an update if needed. Returns the template; `404` `proposal_template_not_found`. Records an audit event.',
    })
    @ApiParam(TEMPLATE_PARAM)
    @Post(':id/restore')
    @RequirePermission('proposals.templates.manage')
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.archive(ctx, id, true);
    }

    @Delete(':id')
    @RequirePermission('proposals.templates.manage')
    @ApiParam(TEMPLATE_PARAM)
    @ApiOperation({
        summary: 'Delete a proposal template',
        description: 'Moves the template to the Proposals trash, where it can be restored until the trash period ends; after that it is deleted for good with its version snapshots. Proposals created from it keep their content. `404` `proposal_template_not_found`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.remove(ctx, id);
    }
}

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
