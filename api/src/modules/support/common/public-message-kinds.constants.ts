import { SupportMessageKind } from 'generated/prisma';

/** Messages a visitor may ever see. Internal notes and system events never leave the agency API. */
export const PUBLIC_MESSAGE_KINDS: SupportMessageKind[] = ['CUSTOMER', 'AGENT', 'AI_AGENT'];
