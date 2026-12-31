import { z } from 'zod';
import { DelegationStatus, ScopeType } from 'generated/prisma';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export const CreateDelegationSchema = z
    .object({
        delegate_membership_id: z.string().uuid().describe('Membership ID of the member who receives the access. Must be active and different from the delegator.'),
        /** On behalf of another member (needs organization-wide users.delegations.manage). Default: the caller. */
        delegator_membership_id: z.string().uuid().optional().describe('Membership ID of the member whose access is delegated. Defaults to you; another member requires organization-wide `users.delegations.manage`.'),
        permission_keys: z.array(z.string().trim().min(3).max(150)).max(100).default([]).meta({ description: 'Permission keys to delegate. At least one permission key or role is required.', example: ['invoices.approve'] }),
        role_ids: z.array(z.string().uuid()).max(20).default([]).describe('IDs of published internal roles whose allowed permissions are delegated.'),
        scope_type: z.enum([ScopeType.ORGANIZATION, ScopeType.BRANCH, ScopeType.BRANCH_HIERARCHY, ScopeType.TEAM, ScopeType.PROJECT, ScopeType.CUSTOMER]).default(ScopeType.ORGANIZATION).describe("Where the delegated access applies. `ORGANIZATION` (default) means wherever the delegator holds each permission; the other values limit it to one branch (`BRANCH`), a branch and its sub-branches (`BRANCH_HIERARCHY`), a team, a project or a customer company (`CUSTOMER`), which must lie within the delegator's own scope."),
        scope_id: z.string().uuid().optional().describe('ID of the branch, team, project or customer company. Required unless `scope_type` is `ORGANIZATION`.'),
        starts_at: z.coerce.date().meta({ description: 'When the delegation takes effect (ISO 8601). A past or current time starts it immediately.', example: '2027-07-01T00:00:00Z' }),
        ends_at: z.coerce.date().meta({ description: 'When the delegation ends (ISO 8601). Must be in the future, after `starts_at`, and at most one year after the start (or now, if later).', example: '2027-07-15T00:00:00Z' }),
        reason: z.string().trim().min(1, 'Say why (kept in the audit history)').max(500).describe('Why the access is delegated, e.g. "Holiday cover". Kept in the audit history and shown to the delegate.'),
    })
    .strict()
    .refine((v) => v.permission_keys.length + v.role_ids.length > 0, { message: 'Pick at least one permission or role to delegate', path: ['permission_keys'] })
    .refine((v) => v.ends_at > v.starts_at, { message: 'The end must be after the start', path: ['ends_at'] });
export type CreateDelegationInput = z.infer<typeof CreateDelegationSchema>;

export const RevokeDelegationSchema = z.object({ reason: z.string().trim().max(500).optional().describe('Why the delegation is ended early. Kept in the audit history.') }).strict();
export type RevokeDelegationInput = z.infer<typeof RevokeDelegationSchema>;

export const DelegationQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(DelegationStatus).optional().describe('Only delegations in this state, computed from the dates: `SCHEDULED` (not started), `ACTIVE`, `EXPIRED` or `REVOKED`.'),
    /** Only delegations I gave or received. */
    mine: boolish.describe('`true` to return only delegations you gave or received.'),
    membership_id: z.string().uuid().optional().describe('Only delegations given or received by this member (membership ID).'),
});
export type DelegationQuery = z.infer<typeof DelegationQuerySchema>;
