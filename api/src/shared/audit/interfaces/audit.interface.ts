import { AuditOutcome } from 'generated/prisma';

export interface AuditRecordInput {
    resource_type?: string | null;
    resource_id?: string | null;
    branch_id?: string | null;
    metadata?: Record<string, unknown> | null;
    outcome?: AuditOutcome;
}
