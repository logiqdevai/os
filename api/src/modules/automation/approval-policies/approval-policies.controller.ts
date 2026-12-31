import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ApprovalPoliciesService } from './approval-policies.service';
import {
    ApprovalPolicyQuery, ApprovalPolicyQuerySchema, CreateApprovalPolicyInput, CreateApprovalPolicySchema, UpdateApprovalPolicyInput, UpdateApprovalPolicySchema,
} from './dto/approval-policy.dto';

/** 20 §4, §6 — reusable approval policies. Reading is open to workflow builders; changes need automation.approval_policies.manage. */
@ApiTags('Automation · Approval policies')
@ApiBearerAuth()
@Controller('automation/approval-policies')
@UseGuards(JwtGuard, PermissionsGuard)
export class ApprovalPoliciesController {
    constructor(private readonly policies: ApprovalPoliciesService) { }

    @Get()
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'List approval policies',
        description: [
            'Returns a page of approval policies, sorted by name. Active policies are returned by default; pass `archived=true` to list archived ones instead. `search` matches the policy name.',
            '',
            'Each policy includes the resolved `approvers` (members), `teams`, `roles` and `escalate_to` member, plus `approval_count`: how many approval requests have used the policy.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ApprovalPolicyQuerySchema)) query: ApprovalPolicyQuery) {
        return this.policies.findAll(ctx, query);
    }

    @Post()
    @RequirePermission('automation.approval_policies.manage')
    @ApiOperation({
        summary: 'Create an approval policy',
        description: [
            'Creates a reusable approval policy that workflow approval steps reference with `policy_id`. Approvers are resolved when the step is reached: the listed members, the active members of the listed teams and the holders of the listed roles, limited to active members of the organization. The first decision wins.',
            '',
            '- `allow_rule_owner: false` (default) removes the workflow owner from the approvers.',
            '- `delegate_when_out_of_office: true` (default) skips approvers on approved leave that day, unless that would leave nobody.',
            '- `escalate_after_hours` requires `escalate_to_membership_id`.',
            '',
            '**Errors.** `400` `approver_not_found`, `team_not_found` or `role_not_found` when a reference is not part of this organization; `400` `escalation_target_required`; `409` `approval_policy_name_taken` when the name is already used.',
            '',
            'Records an audit event and publishes `automation.approval_policy.created` on the event bus.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(CreateApprovalPolicySchema)) dto: CreateApprovalPolicyInput) {
        return this.policies.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Get an approval policy',
        description: [
            'Returns one approval policy with its resolved approvers, teams, roles and escalation target, plus `used_by_rules`: up to 50 non-archived workflows whose approval steps reference this policy (`id`, `name`, `status`).',
            '',
            'Answers `404` `approval_policy_not_found` when the policy does not exist in your organization.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the approval policy (UUID).' })
    @Get(':id')
    @RequirePermission('automation.rules.read')
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.policies.findOne(ctx, id);
    }

    @ApiOperation({
        summary: 'Update an approval policy',
        description: [
            'Changes any field of an approval policy; omitted fields keep their value. Changes apply to approval steps reached from now on; requests already waiting keep the approvers they were sent to.',
            '',
            'When you send `approver_membership_ids`, `approver_team_ids` and `approver_role_ids` together, at least one of them must be non-empty (`400` `approvers_required`). The same reference checks and `409` `approval_policy_name_taken` as on create apply. Records an audit event with the previous approvers and publishes `automation.approval_policy.updated`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the approval policy (UUID).' })
    @Patch(':id')
    @RequirePermission('automation.approval_policies.manage')
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(UpdateApprovalPolicySchema)) dto: UpdateApprovalPolicyInput) {
        return this.policies.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Archive an approval policy',
        description: 'Archives the policy: it disappears from the default list and can no longer be chosen in a workflow approval step (saving or publishing a workflow that references it fails with `400` `rule_invalid`). The policy is never deleted and can be restored. Records an audit event and publishes `automation.approval_policy.archived`. Returns the updated policy.',
    })
    @ApiParam({ name: 'id', description: 'ID of the approval policy (UUID).' })
    @Post(':id/archive')
    @RequirePermission('automation.approval_policies.manage')
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.policies.setArchived(ctx, id, true);
    }

    @ApiOperation({
        summary: 'Restore an archived approval policy',
        description: 'Brings an archived policy back into use, so workflow approval steps can reference it again. Records an audit event and publishes `automation.approval_policy.restored`. Returns the updated policy.',
    })
    @ApiParam({ name: 'id', description: 'ID of the approval policy (UUID).' })
    @Post(':id/restore')
    @RequirePermission('automation.approval_policies.manage')
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.policies.setArchived(ctx, id, false);
    }
}
