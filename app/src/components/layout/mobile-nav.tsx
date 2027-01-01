import { NavLink } from "react-router-dom";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { AppDefinition } from "@/config/apps/app.types";
import { cn } from "@/lib/utils";
import { AppFavoriteButton, ContextPanelNav } from "./context-panel";
import { useVisibleApps } from "@/hooks/use-visible-apps";
import { useAppHref } from "@/hooks/use-last-app-path";
import { BrandMark } from "./brand-mark";
import { useAppBadges } from "@/hooks/use-app-badges";
import { CountBadge } from "@/components/ui/count-badge";

/**
 * Navigation sheet for tablets and phones: the app grid (phones, where the rail is hidden)
 * plus the active app's contextual navigation.
 */
export function MobileNav({ open, onOpenChange, app }: { open: boolean; onOpenChange: (open: boolean) => void; app: AppDefinition | null }) {
    const { visible } = useVisibleApps();
    const close = () => onOpenChange(false);
    const appHref = useAppHref();
    const badges = useAppBadges();
    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent side="left" className="flex w-[300px] max-w-[85vw] flex-col gap-0 bg-sidebar p-0">
                <SheetHeader className="flex-row items-center gap-2 space-y-0 border-b border-border px-4 py-3">
                    <BrandMark className="size-7" />
                    <SheetTitle className="text-[15px]">{app?.label ?? "Logiqdev OS"}</SheetTitle>
                    <SheetDescription className="sr-only">Navigation</SheetDescription>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto">
                    <div className="grid grid-cols-4 gap-1 border-b border-border p-3 md:hidden">
                        {visible.map((a) => (
                            <NavLink
                                key={a.id}
                                to={appHref(a)}
                                onClick={close}
                                aria-label={badges[a.id] ? `${a.label} (${badges[a.id]} unread)` : undefined}
                                className={cn(
                                    "flex flex-col items-center gap-1 rounded-md px-1 py-2 text-[11px] text-muted-foreground hover:bg-border-soft hover:text-foreground [&_svg]:size-[18px]",
                                    app?.id === a.id && "bg-sidebar-accent text-sidebar-accent-foreground"
                                )}
                            >
                                <span className="relative">
                                    <a.icon />
                                    <CountBadge count={badges[a.id] ?? 0} ringClassName="ring-sidebar" className="-right-2.5 -top-2" />
                                </span>
                                <span className="w-full truncate text-center">{a.label}</span>
                            </NavLink>
                        ))}
                    </div>
                    {app && (
                        <div className="p-3">
                            {!app.ownSidebar && app.nav.length > 0 && (
                                <div className="mb-2 flex items-center gap-1 px-3">
                                    <b className="min-w-0 truncate text-base font-semibold text-foreground">{app.label}</b>
                                    <AppFavoriteButton app={app} />
                                </div>
                            )}
                            <ContextPanelNav app={app} onNavigate={close} />
                        </div>
                    )}
                </div>
            </SheetContent>
        </Sheet>
    );
}
