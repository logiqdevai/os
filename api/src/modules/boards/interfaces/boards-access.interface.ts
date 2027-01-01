import { Board, BoardRole, MembershipType } from 'generated/prisma';

/** The caller's principals, matched against shares, space members and general access (21 §12). */
export interface BoardPrincipals {
    membership_id: string | null;
    membership_type: MembershipType | null;
    service_account_id: string | null;
    team_ids: string[];
    branch_ids: string[];
    project_ids: string[];
}

/** What the caller may do on one board: board role × organization permission keys (21 §18). */
export interface BoardCapabilities {
    role: BoardRole | null;
    /** Reached only through `boards.boards.manage_all` (break-glass, audited when content is opened). */
    break_glass: boolean;
    can_view: boolean;
    can_edit: boolean;
    can_comment: boolean;
    can_share: boolean;
    can_export: boolean;
    can_duplicate: boolean;
    can_delete: boolean;
    can_manage: boolean;
}

export type BoardWithAccess = { board: Board; caps: BoardCapabilities };
