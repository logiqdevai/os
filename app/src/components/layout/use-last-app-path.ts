import { useEffect, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { appForPath } from "@/config/apps";
import type { AppDefinition } from "@/config/apps/app.types";
import { useSessionData } from "@/features/session/hooks/use-session";

/**
 * Last page opened in each app, so opening an app again from the rail (or the mobile app grid) returns to where the
 * person left it: `/messages/c/<id>` instead of `/messages`. Kept per organization (ids differ between them) in
 * localStorage, so it is shared by every tab and kept for the next visit.
 */
const KEY_PREFIX = "lq.last-app-path.";
type Paths = Record<string, string>;

let orgId: string | null = null;
let paths: Paths = {};
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

function load(id: string | null) {
    if (id === orgId) return;
    orgId = id;
    paths = {};
    if (!id) return;
    try {
        paths = JSON.parse(localStorage.getItem(KEY_PREFIX + id) ?? "{}") as Paths;
    } catch {
        /* ignore */
    }
}

function remember(appId: string, path: string) {
    if (!orgId || paths[appId] === path) return;
    paths = { ...paths, [appId]: path };
    try {
        localStorage.setItem(KEY_PREFIX + orgId, JSON.stringify(paths));
    } catch {
        /* ignore */
    }
    emit();
}

const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
};

// Another tab opened a page: pick up its paths so this tab's rail links follow.
if (typeof window !== "undefined") {
    window.addEventListener("storage", (e) => {
        if (!orgId || e.key !== KEY_PREFIX + orgId) return;
        try {
            paths = JSON.parse(e.newValue ?? "{}") as Paths;
        } catch {
            paths = {};
        }
        emit();
    });
}
const snapshot = () => paths;

/** Records the current location as its app's last page. Mount once, in the shell. */
export function useTrackLastAppPath() {
    const location = useLocation();
    const id = useSessionData()?.active_organization?.id ?? null;
    if (id !== orgId) load(id);
    useEffect(() => {
        const app = appForPath(location.pathname);
        if (app) remember(app.id, location.pathname + location.search + location.hash);
    }, [location.pathname, location.search, location.hash, id]);
}

/**
 * Where an app's link should go: the app's last page, or its base path when there is none or when the person is
 * already in that app (clicking the current app again takes them back to its start page).
 */
export function useAppHref() {
    const stored = useSyncExternalStore(subscribe, snapshot);
    const { pathname } = useLocation();
    const current = appForPath(pathname);
    return (app: AppDefinition) => {
        if (current?.id === app.id) return app.basePath;
        const last = stored[app.id];
        // Only a path that still belongs to this app (routes may have moved since it was saved).
        return last && appForPath(last.split(/[?#]/)[0])?.id === app.id ? last : app.basePath;
    };
}
