/** The user fields the API returns with every person reference. */
export interface UserSummary {
    id: string;
    email: string;
    display_name: string | null;
    first_name: string | null;
    last_name: string | null;
    profile_photo_url: string | null;
}

/** Membership projection returned for owners, authors and assignees. */
export interface MemberRef {
    id: string;
    job_title: string | null;
    user: UserSummary;
}

/** A user where the API leaves out what the caller may not see. */
export interface UserRef {
    id?: string;
    email?: string | null;
    display_name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
}
