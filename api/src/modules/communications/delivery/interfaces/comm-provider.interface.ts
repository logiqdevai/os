import { CommProviderKind } from 'generated/prisma';
import { OutgoingEmail } from '@/integrations/notifications/email/interfaces/email-delivery.interface';
import { OutgoingSms } from '@/integrations/notifications/twilio/interfaces/twilio-sms.interface';

/** A resolved provider connection. Secrets live in memory for the duration of the call only (01 §157). */
export interface ResolvedProvider {
    connection_id: string;
    connection_name: string;
    provider: CommProviderKind;
    /** Public token of the provider callback URL (/communications/webhooks/<provider>/:token). */
    webhook_token: string | null;
    secrets: Record<string, string>;
    config: Record<string, string>;
}

export type SendEmailInput = OutgoingEmail;

export type SendSmsInput = OutgoingSms;
