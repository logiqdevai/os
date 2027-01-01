/**
 * Canonical `AuditEvent.event_type` values written by module 01 (docs/features/01-users-organizations-permissions.md §99, §100, §139).
 *
 * Convention (see the AuditEvent comment in prisma/schema.prisma): `<resource>.<past_tense_action>`, snake_case, e.g.
 * `membership.role_assigned`, `user.login`, `sso.configuration_changed`. The column stays a plain string so other
 * modules can append their own types; this file is the single source of truth for module 01's types, and the Admin
 * audit-log filter (app/mockups -> admin/audit) is built from it.
 *
 * Writing an event (always through the audit service, never `prisma.auditEvent.create` directly):
 *   - organization_id: taken from the credential/session, never from the request body.
 *   - actor_type: USER for sessions, SERVICE_ACCOUNT for API keys / automation, SYSTEM for jobs (e.g. invitation expiry),
 *     PLATFORM_ADMIN for Logiqdev staff.
 *   - resource_type / resource_id: the changed row (e.g. `membership` + its id).
 *   - branch_id: set when the change is scoped to a branch (BRANCH / BRANCH_HIERARCHY scope), else null.
 *   - metadata: `{ before, after, reason }` for changes; never secrets (tokens, key hashes, SCIM tokens).
 *
 * `notifyAdmins` mirrors 01 §146 (security notifications): the Notifications module (14) subscribes to these types.
 * `sensitive` types are excluded from the audit log for callers without `organizations.audit.read`.
 */
export interface AuditEventTypeMeta {
    /** Value of AuditEvent.resource_type for this event. */
    resource: string;
    /** Hidden from callers who lack `organizations.audit.read`; shown with a lock in the UI. */
    sensitive: boolean;
    /** Raise a security notification to organization admins (01 §146). */
    notifyAdmins: boolean;
    description: string;
}
