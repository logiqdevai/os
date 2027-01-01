/** Attributes a SCIM create / replace / patch may change on a member. Anything else (addresses, phones, extensions) is ignored. */
export interface UserChanges {
    user_name?: string | null;
    active?: boolean;
    first_name?: string | null;
    last_name?: string | null;
    display_name?: string | null;
    job_title?: string | null;
    external_id?: string | null;
}

export interface FilterClause {
    /** Lower-cased attribute path, e.g. `username`, `externalid`, `emails[type eq "work"].value`, `displayname`. */
    attr: string;
    value: string | boolean | null;
}

export interface PatchOperation {
    op: 'add' | 'replace' | 'remove';
    path: string | null;
    value: unknown;
}
