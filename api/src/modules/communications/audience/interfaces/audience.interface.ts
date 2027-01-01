import { CommRecipientKind } from 'generated/prisma';

export interface AudienceCandidate {
    kind: CommRecipientKind;
    address: string | null;
    name: string | null;
    contact_id: string | null;
    membership_id: string | null;
    language: string | null;
    /** IANA time zone of the person (send in recipient time zone); null = campaign zone. */
    timezone?: string | null;
    /** Personalization values ({{first_name}} …). */
    context: Record<string, unknown>;
    /** Segment with require_consent contributed this candidate. */
    consent_required?: boolean;
}

export interface ExcludedRecipient {
    address: string | null;
    name: string | null;
    contact_id: string | null;
    reason: 'invalid_address' | 'suppressed' | 'no_consent' | 'excluded_by_audience' | 'duplicate' | 'topic_unsubscribed';
}

export interface ResolvedAudience {
    included: (AudienceCandidate & { address: string })[];
    excluded: ExcludedRecipient[];
    counts: { total: number; included: number; excluded: number; by_reason: Record<string, number> };
}
