import { AudienceCandidate } from '../../audience/interfaces/audience.interface';

export interface SendRow {
    kind: AudienceCandidate['kind'];
    address: string;
    name: string | null;
    contact_id: string | null;
    membership_id: string | null;
    language: string | null;
    timezone?: string | null;
    context: Record<string, unknown>;
}

export interface VariantContent {
    id: string;
    subject: string | null;
    preheader: string | null;
    body_html: string | null;
    body_text: string | null;
}

/** Campaign throttling (send_rate_per_hour): message i of a batch is due at from + i * gap. */
export interface Pace {
    from: number;
    gap: number;
    index: number;
}
