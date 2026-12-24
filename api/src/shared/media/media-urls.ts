/**
 * Public image URLs (profile photos, organization logos) are never stored. The database keeps only the storage key, and the
 * URL is built from it here with the API_URL of the server that is answering. A value written by a local API can therefore
 * never send `http://localhost…` to the live app.
 *
 * Key → URL:
 * - `users/{user_id}/photo/{photo_id}.{ext}`                          → `{API_URL}/auth/photos/{user_id}/{photo_id}`
 * - `organizations/{org_id}/branding/{light|dark}/{logo_id}.{ext}`    → `{API_URL}/organization/logos/{org_id}/{variant}/{logo_id}`
 *
 * Responses select the key columns (`User.profile_photo_key`, `Organization.logo_key`, `Organization.logo_dark_key`).
 * `withMediaUrls` / `mediaJsonReplacer` swap each key for its URL (`profile_photo_url`, `logo_url`, `logo_dark_url`) on the
 * way out: HTTP JSON (main.ts), MCP tool results and realtime pushes. Code that builds its own shape calls the helpers below.
 */

export const PROFILE_PHOTO_KEY_RE = /^users\/([0-9a-f-]{36})\/photo\/([0-9a-f-]{36})\.(png|jpg|gif|webp)$/;
export const ORGANIZATION_LOGO_KEY_RE = /^organizations\/([0-9a-f-]{36})\/branding\/(light|dark)\/([0-9a-f-]{36})\.(png|jpg|webp)$/;

/** Response key ← stored key. */
const KEY_FIELDS: Record<string, { url: string; toUrl: (key: string | null | undefined) => string | null }> = {
    profile_photo_key: { url: 'profile_photo_url', toUrl: (k) => profilePhotoUrl(k) },
    logo_key: { url: 'logo_url', toUrl: (k) => organizationLogoUrl(k) },
    logo_dark_key: { url: 'logo_dark_url', toUrl: (k) => organizationLogoUrl(k) },
};

export function apiBaseUrl() {
    return (process.env.API_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

export function profilePhotoUrl(key: string | null | undefined): string | null {
    const m = key?.match(PROFILE_PHOTO_KEY_RE);
    return m ? `${apiBaseUrl()}/auth/photos/${m[1]}/${m[2]}` : null;
}

export function organizationLogoUrl(key: string | null | undefined): string | null {
    const m = key?.match(ORGANIZATION_LOGO_KEY_RE);
    return m ? `${apiBaseUrl()}/organization/logos/${m[1]}/${m[2]}/${m[3]}` : null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

/** One object: each stored key field becomes its URL field (keys themselves are never sent). */
function swapKeys(value: Record<string, unknown>): Record<string, unknown> {
    let out: Record<string, unknown> | null = null;
    for (const field in KEY_FIELDS) {
        if (!(field in value)) continue;
        out ??= { ...value };
        out[KEY_FIELDS[field].url] = KEY_FIELDS[field].toUrl(value[field] as string | null);
        delete out[field];
    }
    return out ?? value;
}

/** JSON.stringify replacer (used by Express for every JSON response). Stringify recurses into the returned object. */
export function mediaJsonReplacer(_key: string, value: unknown) {
    return isPlainObject(value) ? swapKeys(value) : value;
}

/** Deep copy with every stored key swapped for its URL, for payloads that are not sent through JSON.stringify (socket.io, MCP structured content). */
export function withMediaUrls<T>(value: T): T {
    if (Array.isArray(value)) return value.map(withMediaUrls) as T;
    if (!isPlainObject(value)) return value;
    const swapped = swapKeys(value);
    const out: Record<string, unknown> = {};
    for (const k in swapped) out[k] = withMediaUrls(swapped[k]);
    return out as T;
}
