import { OrganizationStatus } from 'generated/prisma';

export interface OrganizationPurgeJobData {
    organization_id?: string;
}

export interface OrganizationRemoved {
    id: string;
    status: OrganizationStatus;
    deleted_at: Date;
    deletion_scheduled_at: Date;
}
