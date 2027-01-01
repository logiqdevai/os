import { Fragment, useEffect, useRef, useState, type FocusEvent } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { GripVertical, Pin, Settings, Shield } from "lucide-react";
import { cn } from "@/lib/utils";
import { useDragReorder } from "@/hooks/use-drag-reorder";
import { useSessionData } from "@/features/session/hooks/use-session";
import { useActiveApp, useVisibleApps } from "@/hooks/use-visible-apps";
import { useAppFavorites } from "@/hooks/use-app-favorites";
import { useAppHref } from "@/hooks/use-last-app-path";
import { UserMenu } from "./user-menu";
import { BrandMark } from "./brand-mark";
import { useAppBadges } from "@/hooks/use-app-badges";
import { CountBadge } from "@/components/ui/count-badge";
import { Routes } from "@/routes/routes";

/** Width of the rail at rest and when it is expanded on hover. */
const RAIL_W = "w-[72px]";
const RAIL_EXPANDED_W = "w-[248px]";

/**
 * One app of the rail: the 36px icon tile (always in the same place) and, when the rail is expanded, the app's name next
 * to it. The whole row is the link, so the name is clickable too.
 */
function RailButton({ to, label, active, expanded, badge = 0, labelClassName, children }: { to: string; label: string; active?: boolean; expanded: boolean; badge?: number; labelClassName?: string; children: React.ReactNode }) {
    const name = badge > 0 ? `${label} (${badge} unread)` : label;
    return (
        <NavLink
            to={to}
            aria-label={name}
            title={expanded ? undefined : name}
            className={cn(
                "group/rail flex h-9 w-full flex-none items-center gap-3 rounded-[10px] text-rail-foreground outline-none transition-colors focus-visible:ring-1 focus-visible:ring-white/50",
                expanded && "hover:bg-rail-hover hover:text-white",
                active && expanded && "text-white"
            )}
        >
            <span
                className={cn(
                    "relative grid size-9 flex-none place-items-center rounded-[10px] transition-colors group-hover/rail:text-white [&_svg]:size-[18px] [&_svg]:stroke-[1.6]",
                    !expanded && "group-hover/rail:bg-rail-hover",
                    active &&
                        "bg-[var(--brand)] text-primary-foreground shadow-[0_0_0_4px_color-mix(in_oklab,var(--brand)_22%,transparent)] group-hover/rail:bg-[var(--brand)] group-hover/rail:text-primary-foreground before:absolute before:-left-[18px] before:top-[7px] before:bottom-[8px] before:w-[3px] before:rounded-r before:bg-white"
                )}
            >
                {children}
                <CountBadge count={badge} ringClassName="ring-rail" className="-right-1.5 -top-1.5" />
            </span>
            <span className={cn("truncate pr-3 text-sm font-medium transition-opacity duration-150", expanded ? "opacity-100" : "opacity-0", labelClassName)}>{label}</span>
        </NavLink>
    );
}

/** Pin at the end of an app's row in the expanded rail: adds the app to (or removes it from) Favorites. */
function RailPinButton({ label, pinned, onToggle }: { label: string; pinned: boolean; onToggle: () => void }) {
    const name = pinned ? `Remove ${label} from favorite apps` : `Add ${label} to favorite apps`;
    return (
        <button
            type="button"
            onClick={onToggle}
            aria-label={name}
            aria-pressed={pinned}
            title={pinned ? "Remove from favorite apps" : "Add to favorite apps"}
            className="absolute right-1 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-rail-foreground opacity-0 transition-opacity hover:bg-white/10 hover:text-white focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/50 group-hover/app:opacity-100 pointer-coarse:opacity-100"
        >
            <Pin className={cn("size-3.5", pinned && "fill-current text-warning")} />
        </button>
    );
}

function RailSeparator({ expanded }: { expanded: boolean }) {
    return <div aria-hidden className={cn("my-1.5 h-px flex-none bg-white/10 transition-all", expanded ? "mx-1.5 w-auto" : "ml-1.5 w-6")} />;
}

/**
 * Main app rail (mockups core/shell.css `.rail`). Hidden below md; the mobile sheet replaces it.
 * At rest it is a 72px column of icons; hovering it (or moving keyboard focus into it) expands it over the page with
 * each app's name next to its icon, so people can tell the apps apart. The page never changes width.
 * The person's favorite apps (pinned from the rail or an app's panel title) sit in their own group on top; drag to reorder them.
 */
export function Rail() {
    const { visible } = useVisibleApps();
    const active = useActiveApp();
    const session = useSessionData();
    const location = useLocation();
    const admin = visible.find((a) => a.id === "admin");
    const apps = visible.filter((a) => !a.hidden && a.id !== "notifications");
    const favorites = useAppFavorites();
    const appHref = useAppHref();
    const badges = useAppBadges();
    const favs = favorites.favorites.filter((a) => a.id !== "notifications");
    const drag = useDragReorder({ ids: favs.map((a) => a.id), onReorder: favorites.reorder });

    const [expanded, setExpanded] = useState(false);
    const timer = useRef<number | undefined>(undefined);
    // The account menu opens in a portal outside the rail: while it is open, leaving the rail (pointer or focus moving
    // into the menu) must not collapse it, or the menu jumps with the rail and the rail flickers open and shut.
    const menuOpen = useRef(false);
    const hovered = useRef(false);
    const schedule = (open: boolean) => {
        window.clearTimeout(timer.current);
        if (!open && menuOpen.current) return;
        timer.current = window.setTimeout(() => setExpanded(open), open ? 120 : 200);
    };
    const onMenuOpenChange = (open: boolean) => {
        menuOpen.current = open;
        if (open) {
            window.clearTimeout(timer.current);
            setExpanded(true);
        } else if (!hovered.current) {
            schedule(false);
        }
    };
    useEffect(() => () => window.clearTimeout(timer.current), []);
    // Opening an app collapses the rail again.
    useEffect(() => {
        window.clearTimeout(timer.current);
        setExpanded(false);
    }, [location.pathname]);
    useEffect(() => {
        if (!expanded) return;
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setExpanded(false);
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [expanded]);
    const onBlur = (e: FocusEvent<HTMLDivElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) schedule(false);
    };

    const org = session?.active_organization;

    return (
        <nav aria-label="Apps" className={cn("relative hidden h-full flex-none md:block", RAIL_W)}>
            <div
                onMouseEnter={() => {
                    hovered.current = true;
                    schedule(true);
                }}
                onMouseLeave={() => {
                    hovered.current = false;
                    schedule(false);
                }}
                // Only keyboard focus expands it: the focus the menu hands back to its trigger after a click must not.
                onFocus={(e) => {
                    if (e.target.matches(":focus-visible")) schedule(true);
                }}
                onBlur={onBlur}
                className={cn(
                    "absolute inset-y-0 left-0 z-50 flex flex-col overflow-hidden bg-rail px-[18px] pb-3 pt-3.5 transition-[width,box-shadow] duration-200 ease-out",
                    expanded ? cn(RAIL_EXPANDED_W, "shadow-2xl") : RAIL_W
                )}
            >
                <Link to={Routes.home.root} className="mb-4 flex h-9 flex-none items-center gap-3 rounded-[10px] outline-none focus-visible:ring-1 focus-visible:ring-white/50" aria-label="Home">
                    <span className="grid size-9 flex-none place-items-center">
                        <BrandMark onDark className="size-6 rounded-md text-[11px]" />
                    </span>
                    <span className={cn("truncate pr-3 text-sm font-semibold text-white transition-opacity duration-150", expanded ? "opacity-100" : "opacity-0")}>{org?.display_name}</span>
                </Link>
                <div className="-mx-[18px] flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overflow-x-hidden px-[18px] py-1.5 scrollbar-none">
                    {favs.length > 0 && (
                        <>
                            <div role="group" aria-label="Favorite apps" className="flex flex-col gap-2.5">
                                {favs.map((app) => (
                                    <div
                                        key={app.id}
                                        {...drag.itemProps(app.id)}
                                        className={cn("group/app relative rounded-[10px]", drag.overId === app.id && drag.draggingId !== app.id && "ring-1 ring-white/60", drag.draggingId === app.id && "opacity-50")}
                                    >
                                        <RailButton to={appHref(app)} label={app.label} active={active?.id === app.id} expanded={expanded} badge={badges[app.id]} labelClassName="pr-16">
                                            <app.icon />
                                        </RailButton>
                                        {/* The sign that favorites can be reordered; dragging it drags the row. */}
                                        {expanded && favs.length > 1 && (
                                            <span
                                                aria-hidden
                                                title="Drag to reorder"
                                                className="absolute right-8 top-1/2 grid size-6 -translate-y-1/2 cursor-grab place-items-center rounded-md text-rail-foreground opacity-50 transition-opacity hover:bg-white/10 hover:text-white hover:opacity-100 active:cursor-grabbing group-hover/app:opacity-100"
                                            >
                                                <GripVertical className="size-3.5" />
                                            </span>
                                        )}
                                        {expanded && <RailPinButton label={app.label} pinned onToggle={() => favorites.toggle(app.id)} />}
                                    </div>
                                ))}
                            </div>
                            <RailSeparator expanded={expanded} />
                        </>
                    )}
                    {apps.map((app) => (
                        <Fragment key={app.id}>
                            {app.separatorBefore && <RailSeparator expanded={expanded} />}
                            <div className="group/app relative">
                                <RailButton to={appHref(app)} label={app.label} active={active?.id === app.id && !favorites.isFavorite(app.id)} expanded={expanded} badge={badges[app.id]} labelClassName="pr-9">
                                    <app.icon />
                                </RailButton>
                                {expanded && <RailPinButton label={app.label} pinned={favorites.isFavorite(app.id)} onToggle={() => favorites.toggle(app.id)} />}
                            </div>
                        </Fragment>
                    ))}
                </div>
                <div className="mt-2 flex flex-none flex-col gap-1.5 border-t border-white/10 pt-3">
                    {admin ? (
                        <RailButton to={appHref(admin)} label="Admin" active={active?.id === "admin"} expanded={expanded}>
                            <Shield />
                        </RailButton>
                    ) : (
                        <RailButton to={Routes.settings.profile} label="Settings" expanded={expanded}>
                            <Settings />
                        </RailButton>
                    )}
                    <div className="mt-1">
                        <UserMenu rail expanded={expanded} onOpenChange={onMenuOpenChange} />
                    </div>
                </div>
            </div>
        </nav>
    );
}
