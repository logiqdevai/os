import { WikiPermissionLevel } from 'generated/prisma';

export type DocsLevel = 'NONE' | WikiPermissionLevel;

/** The caller's principals used to match space members and page grants (15 §2, §8). */
export interface DocsPrincipals {
    membership_id: string | null;
    team_ids: string[];
    branch_ids: string[];
    role_ids: string[];
}
