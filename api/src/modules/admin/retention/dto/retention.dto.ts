import { z } from 'zod';
import { OrganizationRetentionAction, OrganizationRetentionDataClass } from 'generated/prisma';

/** Actions that make sense per data class (audit events are evidence: they are never deleted, 01 §100). */
export const RETENTION_ACTIONS: Record<OrganizationRetentionDataClass, OrganizationRetentionAction[]> = {
    AUDIT_EVENTS: [OrganizationRetentionAction.ARCHIVE, OrganizationRetentionAction.ANONYMIZE],
    SESSIONS: [OrganizationRetentionAction.DELETE],
    INVITATIONS: [OrganizationRetentionAction.DELETE],
    WEBHOOK_DELIVERIES: [OrganizationRetentionAction.DELETE],
};

/** Minimum period per class, so an admin cannot wipe recent history by mistake. */
export const RETENTION_MIN_DAYS: Record<OrganizationRetentionDataClass, number> = {
    AUDIT_EVENTS: 365,
    SESSIONS: 30,
    INVITATIONS: 30,
    WEBHOOK_DELIVERIES: 7,
};

export const DataClassParamSchema = z.nativeEnum(OrganizationRetentionDataClass);

export const UpdateRetentionPolicySchema = z
    .object({
        /** null = keep indefinitely. */
        retention_days: z.number().int().max(3650).nullable().optional().meta({ description: 'Days to keep records before the action applies, up to 3650. `null` keeps them indefinitely. Must be at least the class minimum (365 for audit events, 30 for sessions and invitations, 7 for webhook deliveries).', example: 730 }),
        action: z.nativeEnum(OrganizationRetentionAction).optional().describe('What happens to records older than the period. `DELETE` for sessions, invitations and webhook deliveries; `ARCHIVE` (keep as is) or `ANONYMIZE` (clear IP address and user agent) for audit events.'),
        legal_hold: z.boolean().optional().describe('`true` suspends purging for this class until it is set back to `false`.'),
        legal_hold_reason: z.string().trim().max(500).nullable().optional().describe('Why the legal hold is needed, up to 500 characters. Required when turning the legal hold on, unless a reason is already stored.'),
    })
    .strict();
export type UpdateRetentionPolicyInput = z.infer<typeof UpdateRetentionPolicySchema>;

export const LegalHoldSchema = z.object({
    enabled: z.boolean().describe('`true` suspends every purge for all data classes; `false` lifts the legal hold everywhere.'),
    reason: z.string().trim().max(500).nullable().optional().describe('Why the legal hold is needed, up to 500 characters. Required when `enabled` is `true`; stored on every policy and in the audit log.'),
}).strict();
