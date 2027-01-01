export interface SsoAccessChanges {
    groups_matched: string[];
    roles_added: string[];
    roles_revoked: string[];
    teams_added: number;
    branches_added: number;
    modules_opened: number;
}
