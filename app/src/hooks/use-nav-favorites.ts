import { useMemo } from "react";
import type { AppDefinition, AppNavItem } from "@/config/apps/app.types";
import { useSessionData, useUpdatePreferences } from "@/features/session/hooks/use-session";
import { useVisibleApps } from "./use-visible-apps";

export interface NavFavorite {
    item: AppNavItem;
    app: AppDefinition;
}

/**
 * Sidebar favorites (01 §127, `UserPreference.nav_favorites`): ordered paths of context-panel nav items, saved on the
 * server so they follow the person across devices. Only items the caller can open in the active organization are shown;
 * the others stay saved (another organization may offer them) and keep their place after a reorder.
 */
export function useNavFavorites() {
    const session = useSessionData();
    const update = useUpdatePreferences();
    const { visible, filterNav } = useVisibleApps();
    const paths = useMemo(() => session?.preferences?.nav_favorites ?? [], [session?.preferences?.nav_favorites]);

    /** Every nav item the caller can open, by path (first app wins when two apps list the same path). */
    const byPath = useMemo(() => {
        const map = new Map<string, NavFavorite>();
        for (const app of visible) for (const section of filterNav(app)) for (const item of section.items) if (!map.has(item.to)) map.set(item.to, { item, app });
        return map;
    }, [visible, filterNav]);

    const favorites = useMemo(() => paths.map((p) => byPath.get(p)).filter((f): f is NavFavorite => !!f), [paths, byPath]);

    const save = (nav_favorites: string[]) => update.mutate({ nav_favorites });
    const isFavorite = (path: string) => paths.includes(path);
    const toggle = (path: string) => save(isFavorite(path) ? paths.filter((p) => p !== path) : [...paths, path]);
    /** `order` = the shown favorites in their new order; hidden ones keep their slots. */
    const reorder = (order: string[]) => {
        const shown = new Set(order);
        let i = 0;
        save(paths.map((p) => (shown.has(p) ? order[i++] : p)));
    };

    return { favorites, isFavorite, toggle, reorder };
}
