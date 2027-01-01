import { useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { Braces, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { isLoggedIn, useAuthStore } from "@/stores/auth";
import { ApiReferenceNav } from "./api-reference-nav";
import { ApiReferenceSearch } from "./api-reference-search";
import { Routes } from "@/routes/routes";

/**
 * Public API reference shell (no login): top bar (home, search, Guide, theme, open app / sign in), the endpoint sidebar
 * (a drawer on small screens) and the routed page.
 */
export default function ApiReferenceShell() {
    const auth = useAuthStore();
    const signedIn = isLoggedIn(auth);
    const [drawer, setDrawer] = useState(false);
    return (
        <TooltipProvider delayDuration={300}>
            <div className="min-h-svh bg-background text-foreground">
                <header className="sticky top-0 z-30 border-b border-border bg-[var(--shell-bar)]/95 backdrop-blur">
                    <div className="flex h-14 w-full items-center gap-3 px-4 md:px-6">
                        <Sheet open={drawer} onOpenChange={setDrawer}>
                            <SheetTrigger asChild>
                                <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open the endpoint list"><Menu /></Button>
                            </SheetTrigger>
                            <SheetContent side="left" className="w-[300px] p-0">
                                <SheetTitle className="sr-only">API reference</SheetTitle>
                                <ApiReferenceNav onNavigate={() => setDrawer(false)} />
                            </SheetContent>
                        </Sheet>
                        <Link to={Routes.apiReference.root} className="flex flex-none items-center gap-2 font-semibold">
                            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><Braces className="size-4" /></span>
                            <span className="hidden sm:inline">Logiqdev OS API</span>
                        </Link>
                        <ApiReferenceSearch className="mx-auto max-w-md" />
                        <Link to={Routes.guide.root} className="hidden text-[13px] text-muted-foreground hover:text-foreground md:inline">Guide</Link>
                        <ThemeToggle />
                        <Button asChild size="sm" variant={signedIn ? "default" : "outline"} className="flex-none rounded-full">
                            <Link to={signedIn ? "/" : Routes.auth.signIn}>{signedIn ? "Open app" : "Sign in"}</Link>
                        </Button>
                    </div>
                </header>
                <div className="flex">
                    <aside className="sticky top-14 hidden h-[calc(100svh-3.5rem)] w-[280px] flex-none border-r border-border lg:block">
                        <ApiReferenceNav />
                    </aside>
                    <div className="min-w-0 flex-1">
                        <Outlet />
                    </div>
                </div>
            </div>
        </TooltipProvider>
    );
}
