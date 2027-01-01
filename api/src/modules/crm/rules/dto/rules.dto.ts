import { z } from 'zod';
import { CrmTargetMetric, CrmTargetPeriod } from 'generated/prisma';

/**
 * One condition over a lead (02 §6, §31). `field` is a lead column from `LEAD_RULE_FIELDS` or `cf:<custom field key>`.
 * All conditions of a rule must match (AND). An empty list always matches.
 */
export const RuleConditionSchema = z.object({
    field: z.string().min(1).max(60).meta({ description: 'Lead field to test, as listed by the rule fields endpoint (for example `lead_source_id`, `industry`, `email_domain`, `estimated_value`), or `cf:<key>` for a lead custom field.', example: 'email_domain' }),
    operator: z.enum(['equals', 'not_equals', 'contains', 'in', 'gt', 'gte', 'lt', 'lte', 'is_empty', 'is_not_empty']).describe('Comparison. Text comparisons are case-insensitive. `in` takes an array or a comma-separated string; `gt`, `gte`, `lt` and `lte` compare numbers; `is_empty` and `is_not_empty` ignore `value`.'),
    value: z.union([z.string().max(200), z.number(), z.boolean(), z.array(z.string().max(200)).max(100)]).optional().nullable().meta({ description: 'Value to compare with. For ID fields use the ID (for example a lead source ID).', example: 'acme.com' }),
});
export type RuleCondition = z.infer<typeof RuleConditionSchema>;

export const AssignToSchema = z.union([
    z.object({ membership_id: z.string().uuid().describe('Always assign to this member.') }),
    /** round_robin = the candidate who least recently received a lead; least_loaded = fewest open leads. */
    z.object({ team_id: z.string().uuid().describe('Distribute among the active members of this team.'), strategy: z.enum(['round_robin', 'least_loaded']).describe('`round_robin`: the member who least recently received a lead; `least_loaded`: the member with the fewest open leads.') }),
    z.object({ membership_ids: z.array(z.string().uuid()).min(1).max(100).describe('Distribute among these members (active ones only).'), strategy: z.enum(['round_robin', 'least_loaded']).describe('`round_robin`: the member who least recently received a lead; `least_loaded`: the member with the fewest open leads.') }),
]).describe('Who receives matching leads: one member, a team, or a list of members.');
export type AssignTo = z.infer<typeof AssignToSchema>;

export const CreateAssignmentRuleSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Rule name.'),
    conditions: z.array(RuleConditionSchema).max(20).default([]).describe('Conditions that must all match (AND), up to 20. An empty list matches every lead.'),
    assign_to: AssignToSchema,
    priority: z.number().int().min(0).max(10000).optional().describe('Evaluation order; lower runs first and the first matching rule wins. Defaults to after the last rule.'),
    enabled: z.boolean().optional().describe('Disabled rules are skipped. Default `true`.'),
});
export const UpdateAssignmentRuleSchema = CreateAssignmentRuleSchema.partial();
export type CreateAssignmentRuleInput = z.infer<typeof CreateAssignmentRuleSchema>;
export type UpdateAssignmentRuleInput = z.infer<typeof UpdateAssignmentRuleSchema>;

export const CreateScoringRuleSchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Rule name.'),
    description: z.string().max(500).optional().nullable().describe('What the rule rewards or penalizes.'),
    conditions: z.array(RuleConditionSchema).min(1).max(20).describe('Conditions that must all match (AND), 1–20.'),
    points: z.number().int().min(-100).max(100).describe('Points added to the lead score when the rule matches (−100 to 100). The total is capped between 0 and 100.'),
    enabled: z.boolean().optional().describe('Disabled rules are skipped. Default `true`.'),
    sort_order: z.number().int().min(0).max(10000).optional().describe('Display order. Default 0.'),
});
export const UpdateScoringRuleSchema = CreateScoringRuleSchema.partial();
export type CreateScoringRuleInput = z.infer<typeof CreateScoringRuleSchema>;
export type UpdateScoringRuleInput = z.infer<typeof UpdateScoringRuleSchema>;

export const CreateTargetSchema = z.object({
    /** Individual target; omit both owner and team for an organization-wide target. */
    owner_membership_id: z.string().uuid().optional().nullable().describe('Member the target is for. Omit both this and `team_id` for an organization-wide target.'),
    team_id: z.string().uuid().optional().nullable().describe('Team the target is for. Cannot be combined with `owner_membership_id`.'),
    pipeline_id: z.string().uuid().optional().nullable().describe('Count only deals in this pipeline. Omit for all pipelines.'),
    period: z.nativeEnum(CrmTargetPeriod).describe('Length of the target period.'),
    /** Any date inside the period; the server snaps it to the month / quarter / year start. */
    period_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).meta({ description: 'Any date inside the period (YYYY-MM-DD). It is snapped to the start of the month, quarter or year.', example: '2026-04-01' }),
    metric: z.nativeEnum(CrmTargetMetric).default(CrmTargetMetric.REVENUE_WON).describe('What is measured: `REVENUE_WON` (value of deals won in the period, default), `DEALS_WON` (number of deals won) or `PIPELINE_CREATED` (value of deals created in the period).'),
    amount: z.number().min(0).max(1e12).meta({ description: 'Target amount: money in `currency` for revenue and pipeline metrics, a count for `DEALS_WON`.', example: 50000 }),
    currency: z.string().length(3).optional().meta({ description: "ISO 4217 currency code. Defaults to the organization's currency.", example: 'EUR' }),
});
export const UpdateTargetSchema = CreateTargetSchema.partial();
export type CreateTargetInput = z.infer<typeof CreateTargetSchema>;
export type UpdateTargetInput = z.infer<typeof UpdateTargetSchema>;

export const TargetQuerySchema = z.object({
    /** Targets whose period contains this date (default today). */
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().meta({ description: 'Return targets whose period contains this date (YYYY-MM-DD). Defaults to today.', example: '2026-05-15' }),
    period: z.nativeEnum(CrmTargetPeriod).optional().describe('Only targets of this period length.'),
    owner: z.string().optional().describe('`me` for your own targets, or a membership ID.'),
    team_id: z.string().uuid().optional().describe('Only targets of this team.'),
});
export type TargetQuery = z.infer<typeof TargetQuerySchema>;

export const TargetListQuerySchema = z.object({ period: z.nativeEnum(CrmTargetPeriod).optional().describe('Only targets of this period length.'), year: z.coerce.number().int().min(2000).max(2100).optional().describe('Calendar year whose targets to list (by period start). Defaults to the current year.') });
