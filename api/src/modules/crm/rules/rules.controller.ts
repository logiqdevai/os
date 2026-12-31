import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CrmTargetPeriod } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import { CrmLeadRulesService } from './lead-rules.service';
import { CrmTargetsService } from './targets.service';
import {
    CreateAssignmentRuleInput, CreateAssignmentRuleSchema, CreateScoringRuleInput, CreateScoringRuleSchema, CreateTargetInput, CreateTargetSchema,
    TargetQuery, TargetQuerySchema, UpdateAssignmentRuleInput, UpdateAssignmentRuleSchema, UpdateScoringRuleInput, UpdateScoringRuleSchema, UpdateTargetInput, UpdateTargetSchema,
} from './dto/rules.dto';

export const TargetListQuerySchema = z.object({ period: z.nativeEnum(CrmTargetPeriod).optional().describe('Only targets of this period length.'), year: z.coerce.number().int().min(2000).max(2100).optional().describe('Calendar year whose targets to list (by period start). Defaults to the current year.') });

/** 02 §6, §11, §31, §33 — lead assignment rules, lead scoring rules and sales targets. */
@ApiTags('CRM · Rules & targets')
@ApiBearerAuth()
@Controller('crm')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmRulesController {
    constructor(private readonly rules: CrmLeadRulesService, private readonly targets: CrmTargetsService) { }

    @Get('rules/fields')
    @RequireAnyPermission('crm.settings.manage', 'crm.scoring_rules.manage')
    @ApiOperation({
        summary: 'List rule condition fields',
        description: 'Returns the lead fields that assignment and scoring rule conditions can test, each with `key`, `label` and `type` (`id`, `text` or `number`): source, status, branch, industry, company size, estimated value, currency, company name, email, email domain, phone and website, followed by active lead custom fields as `cf:<key>` (with their options).',
    })
    fields(@CurrentOrg() ctx: OrgContext) {
        return this.rules.fields(ctx);
    }

    @Get('assignment-rules')
    @RequirePermission('crm.settings.manage')
    @ApiOperation({
        summary: 'List assignment rules',
        description: 'Returns the lead assignment rules in evaluation order (priority, then creation). When a lead is created without an owner, by any channel including imports, the first enabled rule whose conditions match picks the owner; when none matches, the creator becomes the owner.',
    })
    assignmentRules(@CurrentOrg() ctx: OrgContext) {
        return this.rules.assignmentRules(ctx);
    }

    @Post('assignment-rules')
    @RequirePermission('crm.settings.manage')
    @ApiOperation({
        summary: 'Create an assignment rule',
        description: [
            'Adds a lead assignment rule: conditions on lead fields, and who receives matching leads (`assign_to`): one member, or a team or list of members with a `round_robin` or `least_loaded` strategy. Only active members receive leads. The rule is placed last unless `priority` is given.',
            '',
            'Records a `crm.assignment_rule.created` audit event and publishes the event of the same name. Automatic assignments are audited as `crm.lead.auto_assigned`.',
            '',
            '**Errors.** `400` `rule_field_unknown` for an unknown condition field; `404` `reference_not_found` for an unknown team or member.',
        ].join('\n'),
    })
    createAssignmentRule(@CurrentOrg() ctx: OrgContext, @Body(ZBody(CreateAssignmentRuleSchema)) dto: CreateAssignmentRuleInput) {
        return this.rules.createAssignmentRule(ctx, dto);
    }

    @Patch('assignment-rules/:id')
    @RequirePermission('crm.settings.manage')
    @ApiOperation({
        summary: 'Update an assignment rule',
        description: 'Changes the name, conditions, assignee, priority or enabled flag of an assignment rule. Affects leads created afterwards only. Records a `crm.assignment_rule.updated` audit event. Answers `404` `rule_not_found`, `400` `rule_field_unknown` and `404` `reference_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the assignment rule (UUID).' })
    updateAssignmentRule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(UpdateAssignmentRuleSchema)) dto: UpdateAssignmentRuleInput) {
        return this.rules.updateAssignmentRule(ctx, id, dto);
    }

    @Delete('assignment-rules/:id')
    @RequirePermission('crm.settings.manage')
    @ApiOperation({
        summary: 'Delete an assignment rule',
        description: 'Permanently deletes the rule and returns `{ success: true }`. Leads it already assigned keep their owner. Records a `crm.assignment_rule.deleted` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the assignment rule (UUID).' })
    deleteAssignmentRule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.deleteAssignmentRule(ctx, id);
    }

    @Get('scoring-rules')
    @RequirePermission('crm.scoring_rules.manage')
    @ApiOperation({
        summary: 'List scoring rules',
        description: "Returns the lead scoring rules by display order. A lead's `lead_score` is the sum of the points of every enabled rule whose conditions all match, capped between 0 and 100. Scores are computed when a lead is created or updated; `manual_score` is kept separately.",
    })
    scoringRules(@CurrentOrg() ctx: OrgContext) {
        return this.rules.scoringRules(ctx);
    }

    @Post('scoring-rules')
    @RequirePermission('crm.scoring_rules.manage')
    @ApiOperation({
        summary: 'Create a scoring rule',
        description: 'Adds a lead scoring rule: when every condition matches, `points` (−100 to 100) are added to the lead score. Existing leads are not rescored until they change or you call the recalculate endpoint. Records a `crm.scoring_rule.created` audit event. Answers `400` `rule_field_unknown` for an unknown condition field.',
    })
    createScoringRule(@CurrentOrg() ctx: OrgContext, @Body(ZBody(CreateScoringRuleSchema)) dto: CreateScoringRuleInput) {
        return this.rules.createScoringRule(ctx, dto);
    }

    @Patch('scoring-rules/:id')
    @RequirePermission('crm.scoring_rules.manage')
    @ApiOperation({
        summary: 'Update a scoring rule',
        description: 'Changes the name, description, conditions, points, order or enabled flag of a scoring rule. Call the recalculate endpoint to apply the change to existing leads. Records a `crm.scoring_rule.updated` audit event. Answers `404` `rule_not_found` and `400` `rule_field_unknown`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the scoring rule (UUID).' })
    updateScoringRule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(UpdateScoringRuleSchema)) dto: UpdateScoringRuleInput) {
        return this.rules.updateScoringRule(ctx, id, dto);
    }

    @Delete('scoring-rules/:id')
    @RequirePermission('crm.scoring_rules.manage')
    @ApiOperation({
        summary: 'Delete a scoring rule',
        description: 'Permanently deletes the rule and returns `{ success: true }`. Existing scores are kept until recalculated. Records a `crm.scoring_rule.deleted` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the scoring rule (UUID).' })
    deleteScoringRule(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.deleteScoringRule(ctx, id);
    }

    @Post('scoring-rules/recalculate')
    @RequirePermission('crm.scoring_rules.manage')
    @ApiOperation({
        summary: 'Recalculate lead scores',
        description: 'Recomputes `lead_score` for every open lead (not converted, archived or merged) with the current enabled scoring rules, and returns `{ leads, changed }`. With no enabled rules, scores are cleared. Records a `crm.lead.scores_recalculated` audit event. Runs synchronously.',
    })
    recalculate(@CurrentOrg() ctx: OrgContext) {
        return this.rules.rescoreAll(ctx);
    }

    @Get('targets/attainment')
    @RequirePermission('crm.targets.read')
    @ApiOperation({
        summary: 'Get target attainment',
        description: [
            'Returns the sales targets whose period contains `date` (today by default), each with `actual`, `attainment_percent` (actual ÷ amount) and `elapsed_percent` (share of the period that has passed, for pacing).',
            '',
            'Actuals are computed from deals that are not archived or merged: won value or won count by close date in the period, or value created in the period, for the member, the team (team deals plus deals owned by its members) or the whole organization, optionally limited to one pipeline.',
            '',
            "Without an organization-wide `crm.targets.read` scope you see your own targets, targets of teams in your scope and organization targets. Money amounts are `null` without `crm.financials.read`.",
        ].join('\n'),
    })
    attainment(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TargetQuerySchema)) q: TargetQuery) {
        return this.targets.findAll(ctx, q);
    }

    @Get('targets')
    @RequirePermission('crm.targets.read')
    @ApiOperation({
        summary: 'List sales targets',
        description: 'Returns the sales targets starting in one calendar year (current year by default), sorted by period start, each with its member, team, pipeline, `actual`, `attainment_percent` and `elapsed_percent`. Same visibility and money rules as the attainment endpoint.',
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TargetListQuerySchema)) q: z.infer<typeof TargetListQuerySchema>) {
        return this.targets.list(ctx, q);
    }

    @Post('targets')
    @RequirePermission('crm.targets.manage')
    @ApiOperation({
        summary: 'Create a sales target',
        description: [
            "Sets a target for a member, a team or the whole organization for one month, quarter or year. `period_start` is snapped to the start of the period and `period_end` is computed. Currency defaults to the organization's.",
            '',
            'Records a `crm.target.created` audit event and publishes the event of the same name, which notifies the member for individual targets.',
            '',
            '**Errors.** `400` `target_owner_and_team` when both a member and a team are given; `400` `target_exists` when a target for the same member or team, pipeline, period and metric exists; `404` `reference_not_found`.',
        ].join('\n'),
    })
    createTarget(@CurrentOrg() ctx: OrgContext, @Body(ZBody(CreateTargetSchema)) dto: CreateTargetInput) {
        return this.targets.create(ctx, dto);
    }

    @Patch('targets/:id')
    @RequirePermission('crm.targets.manage')
    @ApiOperation({
        summary: 'Update a sales target',
        description: 'Changes the member or team, pipeline, period, metric, amount or currency of a target. A new period or period start is snapped to the period boundaries again. Records a `crm.target.updated` audit event. Answers `404` `target_not_found` and `400` `target_owner_and_team`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the sales target (UUID).' })
    updateTarget(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(UpdateTargetSchema)) dto: UpdateTargetInput) {
        return this.targets.update(ctx, id, dto);
    }

    @Delete('targets/:id')
    @RequirePermission('crm.targets.manage')
    @ApiOperation({
        summary: 'Delete a sales target',
        description: 'Permanently deletes the target and returns `{ success: true }`. Records a `crm.target.deleted` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the sales target (UUID).' })
    removeTarget(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.targets.remove(ctx, id);
    }
}
