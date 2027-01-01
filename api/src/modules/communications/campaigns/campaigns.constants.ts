import { CampaignStatus } from 'generated/prisma';

export const EDITABLE_CAMPAIGN_STATUSES: CampaignStatus[] = [CampaignStatus.DRAFT, CampaignStatus.PENDING_APPROVAL, CampaignStatus.APPROVED];
