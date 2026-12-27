import { createHash, createPublicKey, verify } from 'crypto';

/**
 * 12 §56 End-to-end encryption — the few things the server checks. It never decrypts: it validates public keys,
 * computes the safety-code fingerprint and verifies Ed25519 signatures (reports). The browser side lives in
 * app/src/lib/e2ee; both sides must agree on the strings below.
 */
export const E2EE_ALGORITHM = 'AES-256-GCM/v1';

export const toB64 = (bytes: Uint8Array | null | undefined) => (bytes ? Buffer.from(bytes).toString('base64') : null);
export const fromB64 = (value: string) => Buffer.from(value, 'base64');

/** A raw 32-byte public key (X25519 or Ed25519) in base64. */
export const isRawPublicKey = (value: string) => /^[A-Za-z0-9+/]+={0,2}$/.test(value) && fromB64(value).length === 32;

/** Safety code source: SHA-256 over the X25519 and Ed25519 public keys (hex). The app computes the same. */
export const keyFingerprint = (agreementKey: string, signingKey: string) =>
    createHash('sha256').update(Buffer.concat([fromB64(agreementKey), fromB64(signingKey)])).digest('hex');

/** What the sender of an encrypted message signs: the plaintext bound to its conversation and message. */
/** What a safety-code verification mark signs (same string in the browser). */
export const verificationSigningInput = (organizationId: string, subjectUserId: string, subjectKeyId: string, fingerprint: string) =>
    `lq-e2ee-verify|v1|${organizationId}|${subjectUserId}|${subjectKeyId}|${fingerprint}`;
export const messageSigningInput = (channelId: string, clientMessageId: string, body: string) => `lq-e2ee-msg|v1|${channelId}|${clientMessageId}|${body}`;

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

/** Verify an Ed25519 signature (raw 32-byte public key, base64 signature). False on any malformed input. */
export function verifyEd25519(publicKeyB64: string, message: string, signatureB64: string): boolean {
    try {
        const key = createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, fromB64(publicKeyB64)]), format: 'der', type: 'spki' });
        return verify(null, Buffer.from(message, 'utf8'), key, fromB64(signatureB64));
    } catch {
        return false;
    }
}
