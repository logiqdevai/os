import { useMemo } from "react";
import type { AppDefinition } from "@/config/apps/app.types";
import { useSessionData, useUpdatePreferences } from "@/features/session/hooks/use-session";
import { useVisibleApps } from "./use-visible-apps";

/**
 * Favorite apps of the main rail (01 §127, `UserPreference.app_favorites`): ordered app ids saved on the server so they
 * follow the person across devices. The rail shows them in a Favorites group on top; its own app order never changes.
 * Apps the active organization does not offer stay saved (another organization may) and keep their slot on reorder.
 */
export function useAppFavorites() {
    const session = useSessionData();
    const update = useUpdatePreferences();
    const { visible } = useVisibleApps();
    const ids = useMemo(() => session?.preferences?.app_favorites ?? [], [session?.preferences?.app_favorites]);

    const favorites = useMemo(() => {
        const byId = new Map(visible.filter((a) => !a.hidden).map((a) => [a.id, a]));
        return ids.map((id) => byId.get(id)).filter((a): a is AppDefinition => !!a);
    }, [ids, visible]);

    const save = (app_favorites: string[]) => update.mutate({ app_favorites });
    const isFavorite = (id: string) => ids.includes(id);
    const toggle = (id: string) => save(isFavorite(id) ? ids.filter((x) => x !== id) : [...ids, id]);
    /** `order` = the shown favorites in their new order; hidden ones keep their slots. */
    const reorder = (order: string[]) => {
        const shown = new Set(order);
        let i = 0;
        save(ids.map((x) => (shown.has(x) ? order[i++] : x)));
    };

    return { favorites, isFavorite, toggle, reorder };
}
