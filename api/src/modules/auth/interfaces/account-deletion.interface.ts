import { AccountDeletionReason } from 'generated/prisma';

/** What happens to one organization when the account is deleted. */
export type AccountDeletionOutcome = 'removed' | 'left' | 'blocked';

export interface AccountDeletionOrganization {
    id: string;
    display_name: string;
    /** `removed`: you are its only member, it is removed with its data and files. `left`: you leave it, its data stays. `blocked`: you are its only owner and others remain. */
    outcome: AccountDeletionOutcome;
    /** Other active members (0 when it is removed). */
    other_members: number;
}

export interface AccountDeletionPreview {
    email: string;
    /** The account has a password: deleting asks for it. Accounts that only sign in with SSO confirm with their email. */
    requires_password: boolean;
    organizations: AccountDeletionOrganization[];
    /** True when no organization blocks the deletion. */
    can_delete: boolean;
}

export interface DeleteAccountInput {
    reasons: AccountDeletionReason[];
    other_reason?: string | null;
    password?: string | null;
    confirm_email: string;
}

export interface AccountDeleted {
    deleted: true;
    organizations_removed: number;
    organizations_left: number;
}
