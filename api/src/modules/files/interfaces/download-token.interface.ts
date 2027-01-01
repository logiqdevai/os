/**
 * Short-lived signed download tokens (17 §8: signed, expiring URLs; no public storage URLs).
 * A token is `base64url(payload).base64url(hmac)`; the HMAC key is derived from JWT_SECRET with its own label.
 * Used for `<a href>` / `<img src>` links where the browser cannot send the bearer header.
 */
export interface DownloadTokenPayload {
    /** DocumentVersion id. */
    v: string;
    /** Organization id. */
    o: string;
    /** inline (preview) or attachment (download). */
    d: 'inline' | 'attachment';
    /** Expiry, epoch seconds. */
    e: number;
    /** Share id when issued through a share link (download counting). */
    s?: string;
    /** Watermark text to stamp on the served copy (customer-facing record downloads, 17 §8). Signed, so it can't be changed. */
    w?: string;
}
