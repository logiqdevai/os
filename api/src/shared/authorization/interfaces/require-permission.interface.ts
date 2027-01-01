export interface PermissionRequirement {
    mode: 'all' | 'any' | 'member';
    keys: string[];
}
