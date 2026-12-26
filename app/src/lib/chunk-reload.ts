/**
 * Stale-deploy recovery. Route code is split into hashed chunks (`/assets/routes-<hash>.js`) that are loaded on first
 * visit of a section. After a new deploy the old chunks no longer exist, so a tab that was opened before the deploy
 * fails the next lazy import ("Failed to fetch dynamically imported module") — typically noticed after sign out → sign in,
 * because that is a client-side navigation into sections the tab has not loaded yet. A full reload fetches the new
 * `index.html` and fixes it, so we do that automatically (at most once per minute, so a real outage cannot loop).
 */

const RELOAD_KEY = "lq.chunk-reload-at";
const RELOAD_GUARD_MS = 60_000;

const CHUNK_ERROR_PATTERNS = [
    /failed to fetch dynamically imported module/i,
    /error loading dynamically imported module/i,
    /importing a module script failed/i,
    /unable to preload css/i,
    /failed to load module script/i,
];

export function isChunkLoadError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
    return CHUNK_ERROR_PATTERNS.some((re) => re.test(message));
}

/** Reloads the page to pick up the latest deploy. Returns false when a reload already happened within the guard window. */
export function reloadForNewVersion(): boolean {
    try {
        const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
        if (Date.now() - last < RELOAD_GUARD_MS) return false;
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    } catch {
        /* storage unavailable: still reload once */
    }
    window.location.reload();
    return true;
}

/** Vite fires `vite:preloadError` when a lazy chunk (or its CSS) cannot be loaded; recover before React sees the error. */
export function installChunkReloadHandler() {
    window.addEventListener("vite:preloadError", (event) => {
        if (reloadForNewVersion()) event.preventDefault();
    });
}
