import { OrganizationStatus } from 'generated/prisma';
import { CopyCategoryKey } from '../copy/organization-copy.categories';
import { CopyJobView } from '../copy/interfaces/organization-copy.interface';

export interface MyOrganization {
    id: string;
    display_name: string;
    legal_name: string;
    slug: string;
    status: OrganizationStatus;
    logo_url: string | null;
    logo_dark_url: string | null;
    created_at: Date;
    membership_id: string;
    job_title: string | null;
    /** Names of the user's organization-wide roles. */
    roles: string[];
    active_members: number;
    /** The user's default organization (where new sessions open). */
    is_default: boolean;
    /** Holds `organizations.organization.delete` here and has another organization to keep (the last one cannot be removed). */
    can_delete: boolean;
    /** Holds `organizations.organization.copy` here: a new organization can start from this one. */
    can_copy: boolean;
    /** Categories the user may copy from here (01 §149); empty unless `can_copy`. */
    copy_categories: CopyCategoryKey[];
    /** The latest copy into this organization the user started, when it was created from another one. */
    copy: CopyJobView | null;
}
