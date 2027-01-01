import { SupportChannelType, TicketPriority, TicketType } from 'generated/prisma';

export interface PolicyMatchInput {
    sla_policy_id?: string | null;
    category_id?: string | null;
    inbox_id?: string | null;
    priority: TicketPriority;
    channel_type?: SupportChannelType | null;
    company_id?: string | null;
    type?: TicketType | null;
}
