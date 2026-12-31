import { z } from 'zod';
import { AccessReviewDecision, AccessReviewStatus, ModuleKey, ReviewerStrategy, ScopeType } from 'generated/prisma';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export const CreateAccessReviewSchema = z
    .object({
        name: z.string().trim().min(1).max(160).describe('Name of the review, e.g. "Q1 2027 access certification".'),
        description: z.string().trim().max(2000).optional().describe('Optional instructions or context shown to reviewers.'),
        /** Who is reviewed. */
        scope_type: z.enum([ScopeType.ORGANIZATION, ScopeType.BRANCH, ScopeType.BRANCH_HIERARCHY, ScopeType.TEAM]).default(ScopeType.ORGANIZATION).describe('Who is reviewed: `ORGANIZATION` (every member, the default), `BRANCH` (members of one branch), `BRANCH_HIERARCHY` (members of a branch and all its sub-branches) or `TEAM` (members of one team).'),
        scope_id: z.string().uuid().optional().describe('ID of the branch or team to review. Required unless `scope_type` is `ORGANIZATION`.'),
        /** Only members with access to these modules. Empty = everyone in scope. */
        modules: z.array(z.nativeEnum(ModuleKey)).max(40).default([]).describe('Only review members who hold at least one permission in these modules. Empty (the default) reviews everyone in scope.'),
        reviewer_strategy: z.nativeEnum(ReviewerStrategy).default(ReviewerStrategy.BRANCH_MANAGERS).describe("How reviewers are picked when the review starts: `BRANCH_MANAGERS` (default; a manager of the member's branch), `TEAM_LEADS` (a lead of one of the member's teams), `LINE_MANAGER` (the member's manager in the employee directory) or `SPECIFIC` (the members in `reviewer_membership_ids`, assigned in turn). Members without a match fall back to the review creator, then an owner."),
        reviewer_membership_ids: z.array(z.string().uuid()).max(50).default([]).describe('Membership IDs of the reviewers when `reviewer_strategy` is `SPECIFIC` (at least one required; ignored otherwise). Each must be an active member.'),
        starts_at: z.coerce.date().optional().meta({ description: 'Planned start date (ISO 8601). Informational only: the review starts when you start it, and this is set to the actual start time when empty. Must not be after `due_at`.', example: '2027-01-05T09:00:00Z' }),
        due_at: z.coerce.date().meta({ description: 'Date by which reviewers should decide (ISO 8601). Must be in the future.', example: '2027-01-31T17:00:00Z' }),
        /** Create and start in one step. */
        start: z.boolean().optional().describe('Set to `true` to start the review right after creating it.'),
    })
    .strict()
    .refine((v) => v.scope_type === ScopeType.ORGANIZATION || !!v.scope_id, { message: 'Pick the branch or team to review', path: ['scope_id'] })
    .refine((v) => v.reviewer_strategy !== ReviewerStrategy.SPECIFIC || v.reviewer_membership_ids.length > 0, { message: 'Pick at least one reviewer', path: ['reviewer_membership_ids'] });
export type CreateAccessReviewInput = z.infer<typeof CreateAccessReviewSchema>;

export const AccessReviewQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(AccessReviewStatus).optional().describe('Only reviews in this status: `DRAFT`, `IN_PROGRESS`, `COMPLETED` or `CANCELLED`.'),
});
export type AccessReviewQuery = z.infer<typeof AccessReviewQuerySchema>;

export const AccessReviewItemQuerySchema = BaseListQuerySchema.extend({
    decision: z.nativeEnum(AccessReviewDecision).optional().describe('Only items with this decision: `PENDING`, `CERTIFIED`, `REVOKED` or `MODIFIED`.'),
    reviewer_membership_id: z.string().uuid().optional().describe('Only items assigned to this reviewer (membership ID). Ignored when you only see your own items.'),
    /** Only items assigned to me. */
    mine: z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean()).optional().describe('`true` to return only items assigned to you.'),
});
export type AccessReviewItemQuery = z.infer<typeof AccessReviewItemQuerySchema>;

/** What a MODIFIED decision changes when applied (ids come from the item's access_snapshot). */
export const RequestedChangesSchema = z
    .object({
        remove_role_assignment_ids: z.array(z.string().uuid()).max(50).default([]).describe("Role assignments to remove, as `roles[].assignment_id` values from the item's `access_snapshot`."),
        revoke_grant_ids: z.array(z.string().uuid()).max(100).default([]).describe("Direct permission grants to revoke, as `grants[].grant_id` values from the item's `access_snapshot`."),
        disable_modules: z.array(z.nativeEnum(ModuleKey)).max(40).default([]).describe('Modules to switch off for the member.'),
    })
    .strict();
export type RequestedChanges = z.infer<typeof RequestedChangesSchema>;

export const DecideItemSchema = z
    .object({
        decision: z.enum([AccessReviewDecision.CERTIFIED, AccessReviewDecision.REVOKED, AccessReviewDecision.MODIFIED]).describe('`CERTIFIED` keeps the access as is, `REVOKED` removes every role assignment and allow grant, `MODIFIED` applies only the `changes`.'),
        comment: z.string().trim().max(1000).optional().describe('Reason for the decision. Required for `REVOKED` and `MODIFIED`.'),
        changes: RequestedChangesSchema.optional().describe('What to change. Required for `MODIFIED`, with at least one entry.'),
    })
    .strict()
    .refine((v) => v.decision === AccessReviewDecision.CERTIFIED || !!v.comment, { message: 'Add a comment for a revoke or modify decision', path: ['comment'] })
    .refine(
        (v) => v.decision !== AccessReviewDecision.MODIFIED || (!!v.changes && v.changes.remove_role_assignment_ids.length + v.changes.revoke_grant_ids.length + v.changes.disable_modules.length > 0),
        { message: 'Pick what to change', path: ['changes'] },
    );
export type DecideItemInput = z.infer<typeof DecideItemSchema>;

export const ReassignItemSchema = z.object({ reviewer_membership_id: z.string().uuid().describe('Membership ID of the new reviewer. Must be an active member other than the member under review.') }).strict();
export type ReassignItemInput = z.infer<typeof ReassignItemSchema>;
