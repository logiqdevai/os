import { Resend } from 'resend';
import { ProviderError } from '../email/email-delivery';
import { ResendWebhookHeaders } from './interfaces/resend-domains.interface';

/** Create a sending domain at Resend; returns provider id, DNS records and status. */
export async function createResendDomain(apiKey: string, domain: string) {
    const { data, error } = await new Resend(apiKey).domains.create({ name: domain });
    if (error) throw new ProviderError(`Resend: ${error.message}`, true);
    return { provider_domain_id: data.id, status: data.status, records: data.records ?? [] };
}

/** Ask Resend to check the DNS records again and return the current status. */
export async function verifyResendDomain(apiKey: string, providerDomainId: string) {
    const client = new Resend(apiKey);
    await client.domains.verify(providerDomainId);
    const { data, error } = await client.domains.get(providerDomainId);
    if (error) throw new ProviderError(`Resend: ${error.message}`, true);
    return { status: data.status, records: data.records ?? [] };
}

/** Check the signature of a Resend webhook; throws when it is not valid. Needs no API key, only the webhook secret. */
export function verifyResendWebhook(secret: string, payload: string, headers: ResendWebhookHeaders) {
    return new Resend('re_webhook_verify').webhooks.verify({ payload, headers, webhookSecret: secret });
}
