import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

const ids = z.array(z.string().uuid()).max(100);

/** 20 §4, §6 — reusable approver policy. Shared by REST (ZodValidationPipe) and the MCP tools. */
export const CreateApprovalPolicySchema = z.object({
    name: z.string().trim().min(1).max(120).describe('Policy name, unique in the organization.'),
    description: z.string().max(1000).nullish().describe('Optional note on when to use the policy.'),
    approver_membership_ids: ids.default([]).describe('Members who may decide (membership IDs). Listed members are asked first.'),
    approver_team_ids: ids.default([]).describe('Teams whose current members may decide.'),
    approver_role_ids: ids.default([]).describe('Roles (organization roles or role templates) whose holders may decide.'),
    allow_rule_owner: z.boolean().default(false).describe('Whether the owner of the workflow may approve its own request. Default `false`.'),
    expires_after_hours: z.number().int().min(1).max(24 * 90).nullish().describe('Hours after which an undecided request expires and the workflow takes the rejected path (1–2160). Empty falls back to the approval step\'s own setting.'),
    escalate_after_hours: z.number().int().min(1).max(24 * 90).nullish().describe('Hours after which an undecided request is escalated to `escalate_to_membership_id` (1–2160).'),
    escalate_to_membership_id: z.string().uuid().nullish().describe('Member who receives escalated requests. Required when `escalate_after_hours` is set.'),
    delegate_when_out_of_office: z.boolean().default(true).describe('Skip approvers who are on approved leave today, as long as at least one approver remains. Default `true`.'),
});
export type CreateApprovalPolicyInput = z.infer<typeof CreateApprovalPolicySchema>;

export const UpdateApprovalPolicySchema = CreateApprovalPolicySchema.partial();
export type UpdateApprovalPolicyInput = z.infer<typeof UpdateApprovalPolicySchema>;

export const ApprovalPolicyQuerySchema = BaseListQuerySchema.extend({ archived: boolish.describe('`true` lists archived policies only; otherwise only active policies are returned.') });
export type ApprovalPolicyQuery = z.infer<typeof ApprovalPolicyQuerySchema>;
