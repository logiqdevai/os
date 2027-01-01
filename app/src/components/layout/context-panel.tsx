import { NavLink } from "react-router-dom";
import { GripVertical, PanelLeftClose, PanelLeftOpen, Star } from "lucide-react";
import type { AppDefinition, AppNavItem } from "@/config/apps/app.types";
import { Button } from "@/components/ui/button";
import { useDragReorder } from "@/hooks/use-drag-reorder";
import { cn } from "@/lib/utils";
import { useVisibleApps } from "@/hooks/use-visible-apps";
import { useNavFavorites } from "@/hooks/use-nav-favorites";
import { useAppFavorites } from "@/hooks/use-app-favorites";

const SECTION_LABEL = "px-3 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-ash";

/** One nav row: the link plus a star (shown on hover / focus) that adds it to or removes it from Favorites. */
function NavItemRow({ item, favorite, onToggleFavorite, onNavigate, hint, dragging }: {
    item: AppNavItem;
    favorite: boolean;
    onToggleFavorite: () => void;
    onNavigate?: () => void;
    /** Muted suffix, e.g. the app of a favorite from another app. */
    hint?: string;
    dragging?: boolean;
}) {
    const starLabel = favorite ? `Remove ${item.label} from favorites` : `Add ${item.label} to favorites`;
    return (
        <div className={cn("group/nav relative", dragging && "opacity-50")}>
            <NavLink
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                draggable={false}
                className={({ isActive }) =>
                    cn(
                        "relative flex h-9 items-center gap-2.5 rounded-lg pl-3 pr-9 text-sm text-body transition-colors hover:bg-border-soft hover:text-foreground [&_svg]:size-4 [&_svg]:flex-none",
                        isActive &&
                            "bg-[color-mix(in_oklab,var(--brand)_12%,transparent)] font-medium text-foreground overflow-hidden before:absolute before:left-0 before:inset-y-0 before:w-[3px] before:bg-[var(--brand)]"
                    )
                }
            >
                {({ isActive }) => (
                    <>
                        {item.icon && <item.icon className={isActive ? "text-[var(--brand)]" : "text-muted-foreground"} />}
                        <span className="truncate">{item.label}</span>
                        {hint && <span className="ml-auto truncate pl-1 text-xs font-normal text-ash">{hint}</span>}
                    </>
                )}
            </NavLink>
            <button
                type="button"
                onClick={onToggleFavorite}
                aria-label={starLabel}
                aria-pressed={favorite}
                title={starLabel}
                className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-ash opacity-0 transition-opacity hover:bg-border-soft hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring group-hover/nav:opacity-100 pointer-coarse:opacity-100 [&_svg]:size-3.5"
            >
                <Star className={cn(favorite && "fill-current text-warning")} />
            </button>
        </div>
    );
}

/** Favorites on top of the panel (every app), in the person's order; drag (or Alt+↑/↓) to reorder. */
function NavFavorites({ app, onNavigate }: { app: AppDefinition; onNavigate?: () => void }) {
    const { favorites, toggle, reorder } = useNavFavorites();
    const ids = favorites.map((f) => f.item.to);
    const drag = useDragReorder({ ids, onReorder: reorder });
    if (favorites.length === 0) return null;
    return (
        <div className="space-y-1" aria-label="Favorites" role="group">
            <div className={SECTION_LABEL}>Favorites</div>
            {favorites.map((f) => (
                <div
                    key={f.item.to}
                    {...drag.itemProps(f.item.to)}
                    className={cn("group/fav relative cursor-grab rounded-lg active:cursor-grabbing", drag.overId === f.item.to && drag.draggingId !== f.item.to && "ring-1 ring-[var(--brand)]")}
                >
                    <GripVertical aria-hidden className="pointer-events-none absolute -left-2.5 top-1/2 size-3 -translate-y-1/2 text-ash opacity-0 group-hover/fav:opacity-100" />
                    <NavItemRow
                        item={f.item}
                        favorite
                        onToggleFavorite={() => toggle(f.item.to)}
                        onNavigate={onNavigate}
                        hint={f.app.id !== app.id ? f.app.label : undefined}
                        dragging={drag.draggingId === f.item.to}
                    />
                </div>
            ))}
        </div>
    );
}

/** Contextual navigation of the active app (mockups `.ctx`), with the person's favorites on top. */
export function ContextPanelNav({ app, onNavigate }: { app: AppDefinition; onNavigate?: () => void }) {
    const { filterNav } = useVisibleApps();
    const { isFavorite, toggle } = useNavFavorites();
    const sections = filterNav(app);
    const Extra = app.navExtra;
    return (
        <div className="space-y-5">
            <NavFavorites app={app} onNavigate={onNavigate} />
            {sections.map((section, i) => (
                <div key={section.label ?? i} className="space-y-1">
                    {section.label && <div className={SECTION_LABEL}>{section.label}</div>}
                    {section.items.map((item) => (
                        <NavItemRow key={item.to} item={item} favorite={isFavorite(item.to)} onToggleFavorite={() => toggle(item.to)} onNavigate={onNavigate} />
                    ))}
                </div>
            ))}
            {Extra && <Extra onNavigate={onNavigate} />}
        </div>
    );
}

/** Star next to an app's name: adds the app to (or removes it from) the Favorites group of the main rail. */
export function AppFavoriteButton({ app }: { app: AppDefinition }) {
    const { isFavorite, toggle } = useAppFavorites();
    const on = isFavorite(app.id);
    return (
        <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => toggle(app.id)}
            aria-pressed={on}
            aria-label={on ? `Remove ${app.label} from favorite apps` : `Add ${app.label} to favorite apps`}
            title={on ? "Remove from favorite apps" : "Add to favorite apps"}
            className="text-ash hover:text-foreground"
        >
            <Star className={cn(on && "fill-current text-warning")} />
        </Button>
    );
}

/**
 * Desktop context panel. `overlay` = the hover preview shown while the panel is collapsed: it floats over the page
 * (no backdrop, the content keeps its width) and its header button pins the panel open again.
 */
export function ContextPanel({ app, onCollapse, overlay, onPin }: { app: AppDefinition; onCollapse: () => void; overlay?: boolean; onPin?: () => void }) {
    return (
        <aside
            aria-label={`${app.label} navigation`}
            className={cn(
                "hidden h-full w-[256px] flex-none flex-col overflow-hidden border-r border-border bg-[var(--shell-sidebar)] lg:flex",
                overlay && "absolute inset-y-0 left-full z-40 shadow-xl animate-in fade-in-0 slide-in-from-left-2 duration-150"
            )}
        >
            <div className="flex h-16 flex-none items-center gap-1 pl-5 pr-3">
                <b className="min-w-0 truncate text-base font-semibold text-foreground">{app.label}</b>
                <AppFavoriteButton app={app} />
                <div className="flex-1" />
                {overlay ? (
                    <Button variant="ghost" size="icon-sm" onClick={onPin} aria-label="Keep panel open">
                        <PanelLeftOpen />
                    </Button>
                ) : (
                    <Button variant="ghost" size="icon-sm" onClick={onCollapse} aria-label="Collapse panel">
                        <PanelLeftClose />
                    </Button>
                )}
            </div>
            <div className="flex-1 overflow-y-auto px-3.5 pb-4 pt-1">
                <ContextPanelNav app={app} />
            </div>
        </aside>
    );
}
