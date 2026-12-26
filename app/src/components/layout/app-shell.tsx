import { useEffect, useRef, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSaveBrowserTimezone, useSession } from "@/features/session/hooks/use-session";
import { isLoggedIn, useAuthStore } from "@/stores/auth";
import { ErrorState, NoAccessState, PageSkeleton } from "@/components/ui/states";
import { getApiErrorStatus } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import { Rail } from "./rail";
import { ContextPanel } from "./context-panel";
import { AppBar } from "./app-bar";
import { MobileNav } from "./mobile-nav";
import { CommandPalette } from "./command-palette";
import { useActiveApp, useVisibleApps } from "./use-visible-apps";
import { NoOrganization } from "./no-organization";
import { useNotificationCounts } from "@/features/notifications/hooks/use-notifications";
import { useNotificationsRealtime } from "@/features/notifications/hooks/use-notifications-realtime";
import { RealtimeProvider } from "@/components/providers/realtime-provider";

const PANEL_KEY = "lq.panel-collapsed";

/**
 * Production shell (mockups core/shell.css): 60px rail | 236px context panel | main (app bar + routed content).
 * Below lg the panel moves into a sheet; below md the rail does too.
 */
export default function AppShell() {
    const auth = useAuthStore();
    const location = useLocation();
    const session = useSession();
    useSaveBrowserTimezone(session.data);
    const unread = useNotificationCounts(!!session.data?.active_organization).data?.unseen;
    const app = useActiveApp();
    const { canOpen, loaded } = useVisibleApps();
    const [collapsed, setCollapsed] = useState(() => {
        try {
            return localStorage.getItem(PANEL_KEY) === "1";
        } catch {
            return false;
        }
    });
    const [mobileOpen, setMobileOpen] = useState(false);
    // Collapsed panel peek: hovering the rail (or the collapsed panel's edge) floats the panel over the page.
    const [peek, setPeek] = useState(false);
    const peekTimer = useRef<number | undefined>(undefined);
    const schedulePeek = (open: boolean) => {
        window.clearTimeout(peekTimer.current);
        peekTimer.current = window.setTimeout(() => setPeek(open), open ? 150 : 250);
    };
    useEffect(() => () => window.clearTimeout(peekTimer.current), []);
    const [searchOpen, setSearchOpen] = useState(false);

    useEffect(() => {
        try {
            localStorage.setItem(PANEL_KEY, collapsed ? "1" : "0");
        } catch {
            /* ignore */
        }
    }, [collapsed]);

    useEffect(() => {
        setMobileOpen(false);
        setPeek(false);
    }, [location.pathname]);

    if (!isLoggedIn(auth)) {
        return <Navigate to={`/auth/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
    }

    if (session.isLoading) {
        return (
            <div className="flex h-full">
                <div className="hidden w-[72px] bg-rail md:block" />
                <div className="flex-1">
                    <PageSkeleton />
                </div>
            </div>
        );
    }

    if (session.error) {
        if (getApiErrorStatus(session.error) === 403) return <NoOrganization />;
        return <ErrorState error={session.error} onRetry={() => session.refetch()} className="h-full" />;
    }

    // 01 §74: the organization requires MFA and this person has not set it up — nothing else until they do.
    if (session.data?.mfa?.enrollment_required) {
        return <Navigate to={`/mfa-setup?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
    }

    if (session.data && !session.data.active_organization) {
        // Customer portal users (01 §79) have no agency membership: send them to their own shell.
        if (session.data.customer_memberships.some((m) => m.status === "ACTIVE")) return <Navigate to="/portal" replace />;
        return <NoOrganization />;
    }

    const hasPanel = !!app && !app.ownSidebar && app.nav.length > 0;
    const showPanel = hasPanel && !collapsed;
    const canPeek = hasPanel && collapsed;
    const allowed = !app || !loaded || canOpen(app);

    return (
        <RealtimeProvider>
        <NotificationsRealtime />
        <TooltipProvider delayDuration={300}>
            {/* `relative` on the shell and on <main> makes them the containing block of absolutely positioned helpers
                (sr-only labels, Radix hidden inputs): otherwise those are placed against <body> and a long page makes the whole
                document scroll past the shell, leaving a blank area under it. */}
            <div className="relative flex h-dvh overflow-hidden bg-background">
                <div
                    className="relative flex h-full flex-none"
                    onMouseEnter={canPeek ? () => schedulePeek(true) : undefined}
                    onMouseLeave={canPeek ? () => schedulePeek(false) : undefined}
                >
                    <Rail />
                    {canPeek && <div aria-hidden className="absolute inset-y-0 left-full z-30 hidden w-2 lg:block" />}
                    {canPeek && peek && (
                        <ContextPanel
                            app={app}
                            overlay
                            onCollapse={() => setPeek(false)}
                            onPin={() => {
                                setPeek(false);
                                setCollapsed(false);
                            }}
                        />
                    )}
                </div>
                {showPanel && <ContextPanel app={app} onCollapse={() => setCollapsed(true)} />}
                <div className="flex min-w-0 flex-1 flex-col">
                    <AppBar
                        app={app}
                        panelCollapsed={!showPanel}
                        onExpandPanel={() => setCollapsed(false)}
                        onOpenMobileNav={() => setMobileOpen(true)}
                        onOpenSearch={() => setSearchOpen(true)}
                        unread={unread}
                    />
                    <main
                        className={cn(
                            "relative min-h-0 flex-1 bg-[color:var(--shell-content)] bg-[image:radial-gradient(44rem_24rem_at_100%_0%,color-mix(in_oklab,var(--brand)_10%,transparent),transparent)]",
                            app?.fill ? "overflow-hidden" : "overflow-y-auto"
                        )}
                    >
                        {allowed ? <Outlet /> : <NoAccessState />}
                    </main>
                </div>
                <MobileNav open={mobileOpen} onOpenChange={setMobileOpen} app={app} />
                <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
            </div>
        </TooltipProvider>
        </RealtimeProvider>
    );
}

/** Keeps the notification badge and inbox live (needs the RealtimeProvider above it). */
function NotificationsRealtime() {
    useNotificationsRealtime();
    return null;
}
