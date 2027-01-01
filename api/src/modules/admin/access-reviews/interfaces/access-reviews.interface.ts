import { ScopeType } from 'generated/prisma';
import { RequestedChanges } from '../dto/access-review.dto';

/** Shape of AccessReviewItem.access_snapshot (frozen on Start; `requested_changes` is added by a MODIFIED decision). */
export interface AccessSnapshot {
    status: string;
    job_title: string | null;
    roles: { assignment_id: string; role_id: string; role_name: string; scope_type: ScopeType; scope_id: string | null; valid_until: string | null }[];
    grants: { grant_id: string; key: string; effect: string; scope_type: ScopeType; scope_id: string | null }[];
    module_overrides: { module: string; enabled: boolean }[];
    branches: { branch_id: string; name: string; is_primary: boolean }[];
    teams: { team_id: string; name: string }[];
    modules: string[];
    permission_count: number;
    mfa_enabled: boolean;
    last_active_at: string | null;
    requested_changes?: RequestedChanges;
}
