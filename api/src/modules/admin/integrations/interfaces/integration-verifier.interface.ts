export interface VerifyResult {
    ok: boolean;
    /** `null` = this provider cannot be verified automatically; the connection stays PENDING. */
    verified: boolean | null;
    error?: string;
    capabilities?: Record<string, unknown>;
}
