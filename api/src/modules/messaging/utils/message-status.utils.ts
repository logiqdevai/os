import { MessageDeliveryStatus } from 'generated/prisma';

/** 12 §11 — not sent yet (scheduled, being delivered, or delivery failed): only the author sees these. */
export const UNSENT_STATUSES: MessageDeliveryStatus[] = ['SCHEDULED', 'SENDING', 'FAILED'];
