import { Link, Outlet } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { isLoggedIn, useAuthStore } from "@/stores/auth";
import { GuideSearch } from "./guide-search";
import { apiUrl } from "@/lib/api-url";
import { Routes } from "@/routes/routes";

/** Public Guide shell: top bar (Guide home, search, theme, open app / sign in) and the routed page. No login needed. */
export default function GuideShell() {
    const auth = useAuthStore();
    const signedIn = isLoggedIn(auth);
    return (
        <TooltipProvider delayDuration={300}>
            <div className="min-h-svh bg-background text-foreground">
                <header className="sticky top-0 z-20 border-b border-border bg-[var(--shell-bar)]/95 backdrop-blur">
                    <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 md:px-6">
                        <Link to={Routes.guide.root} className="flex flex-none items-center gap-2 font-semibold">
                            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><BookOpen className="size-4" /></span>
                            <span className="hidden sm:inline">Logiqdev OS Guide</span>
                        </Link>
                        <GuideSearch className="mx-auto max-w-md" />
                        <ThemeToggle />
                        <Button asChild size="sm" variant={signedIn ? "default" : "outline"} className="flex-none rounded-full">
                            <Link to={signedIn ? "/" : Routes.auth.signIn}>{signedIn ? "Open app" : "Sign in"}</Link>
                        </Button>
                    </div>
                </header>
                <Outlet />
                <footer className="border-t border-border">
                    <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-6 text-[12.5px] text-muted-foreground md:px-6">
                        <span>Logiqdev OS Guide</span>
                        <span className="flex-1" />
                        {/* For AI agents: the whole Guide as one Markdown file, an index, and an Agent Skill. */}
                        <a className="hover:text-foreground" href={Routes.guide.llms} target="_blank" rel="noreferrer">llms.txt</a>
                        <a className="hover:text-foreground" href={Routes.guide.llmsFull} target="_blank" rel="noreferrer">llms-full.txt</a>
                        <a className="hover:text-foreground" href={apiUrl("/guide/skill.md")} target="_blank" rel="noreferrer">Agent skill</a>
                    </div>
                </footer>
            </div>
        </TooltipProvider>
    );
}
