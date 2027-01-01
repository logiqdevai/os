export type MfaRequirementReason = 'ALL' | 'ADMIN' | 'SENSITIVE' | 'PORTAL';

export interface MfaRequirement {
    required: boolean;
    reason: MfaRequirementReason | null;
}
