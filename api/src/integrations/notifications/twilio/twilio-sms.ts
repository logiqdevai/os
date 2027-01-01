import { Twilio, validateRequest } from 'twilio';
import { ProviderError } from '../email/email-delivery';
import { OutgoingSms } from './interfaces/twilio-sms.interface';

/** Send one SMS through a Twilio connection. Throws `ProviderError` (permanent when Twilio rejects the request itself). */
export async function sendTwilioSms(secrets: Record<string, string>, config: Record<string, string>, sms: OutgoingSms): Promise<{ provider_message_id: string | null }> {
    if (!secrets.account_sid || !secrets.auth_token) throw new ProviderError('The Twilio connection is missing its account SID or auth token.', true);
    const messagingServiceSid = config.messaging_service_sid || undefined;
    const from = sms.from || config.from_number || undefined;
    if (!messagingServiceSid && !from) throw new ProviderError('No SMS sender: add a sender number or set a messaging service on the Twilio connection.', true);
    try {
        const msg = await new Twilio(secrets.account_sid, secrets.auth_token).messages.create({
            to: sms.to,
            body: sms.body,
            ...(messagingServiceSid ? { messagingServiceSid } : { from }),
            ...(sms.status_callback ? { statusCallback: sms.status_callback } : {}),
        });
        return { provider_message_id: msg.sid };
    } catch (e) {
        const err = e as { message?: string; status?: number };
        throw new ProviderError(`Twilio: ${err.message ?? 'request failed'}`, err.status === 400);
    }
}

/** Check the `X-Twilio-Signature` of a webhook against the connection's auth token. */
export function isValidTwilioSignature(authToken: string, signature: string, url: string, params: Record<string, string>): boolean {
    return validateRequest(authToken, signature, url, params);
}
