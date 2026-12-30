import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { isLoggedIn, useAuthStore } from "@/stores/auth";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./components/brand-logo";
import { ReplacementCard } from "./components/replacement-card";
import { ALL_REPLACED_APPS, ALL_REPLACEMENTS, REPLACEMENT_GROUPS } from "./utils/replacements.data";

/** Keeps the page out of search engines: it is reachable only by its link. */
function useNoIndex() {
    useEffect(() => {
        const meta = document.createElement("meta");
        meta.name = "robots";
        meta.content = "noindex, nofollow";
        document.head.appendChild(meta);
        return () => meta.remove();
    }, []);
}

/**
 * /replacements — hidden public page (not in any navigation, noindex): the market apps Logiqdev OS replaces, grouped
 * by area, with our module for each. No login, no API. Data: ./utils/replacements.data.ts
 * (source: docs/Market_Alternatives_Pricing.md).
 * @states static
 */
export default function ReplacementsPage() {
    usePageMetadata({ title: "One workspace instead of 52 apps" });
    useNoIndex();
    const signedIn = isLoggedIn(useAuthStore());
    const liveCount = ALL_REPLACEMENTS.filter((r) => !r.comingSoon).length;

    return (
        <div className="min-h-svh bg-background text-foreground">
            <header className="sticky top-0 z-20 border-b border-border bg-[var(--shell-bar)]/90 backdrop-blur">
                <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 md:px-6">
                    <span className="flex items-center gap-2.5 font-semibold">
                        <img src="/favicon.svg" alt="" className="size-8" />
                        Logiqdev OS
                    </span>
                    <span className="flex-1" />
                    <ThemeToggle />
                    <Button asChild size="sm" variant={signedIn ? "default" : "outline"} className="rounded-full">
                        <Link to={signedIn ? "/" : "/auth/sign-in"}>{signedIn ? "Open app" : "Sign in"}</Link>
                    </Button>
                </div>
            </header>

            <main>
                {/* Hero */}
                <section className="relative overflow-hidden border-b border-border">
                    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,var(--accent),transparent_65%)]" />
                    <div className="relative mx-auto w-full max-w-6xl px-4 pb-14 pt-14 text-center md:px-6 md:pt-20">
                        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-[12.5px] font-medium text-muted-foreground shadow-sm">
                            <span className="size-1.5 rounded-full bg-success" />
                            {ALL_REPLACED_APPS.length} apps · {ALL_REPLACEMENTS.length} categories · 1 workspace
                        </span>
                        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-semibold tracking-tight md:text-6xl">
                            Everything your agency runs on. <span className="text-muted-foreground">In one place.</span>
                        </h1>
                        <p className="mx-auto mt-5 max-w-2xl text-[16px] leading-relaxed text-muted-foreground">
                            Chat, projects, sales, contracts, invoices, people, support, docs, files and design. One login, one set of
                            permissions, one place for your data, with AI that can see all of it.
                        </p>

                        {/* Logo cloud: every app we replace */}
                        <ul className="mx-auto mt-12 grid max-w-4xl grid-cols-6 gap-2.5 sm:grid-cols-9 md:grid-cols-13">
                            {ALL_REPLACED_APPS.map((app) => (
                                <li key={app.name} title={app.name} className="flex justify-center">
                                    <BrandLogo app={app} className="transition hover:-translate-y-1 hover:scale-110 hover:shadow-md" />
                                </li>
                            ))}
                        </ul>

                        <div className="mt-8 flex flex-col items-center gap-3">
                            <ArrowDown className="size-5 text-muted-foreground" />
                            <span className="flex items-center gap-3 rounded-2xl border border-border bg-card px-5 py-3 shadow-lg">
                                <img src="/favicon.svg" alt="Logiqdev OS logo" className="size-10" />
                                <span className="text-left">
                                    <span className="block text-[17px] font-semibold tracking-tight">Logiqdev OS</span>
                                    <span className="block text-[12.5px] text-muted-foreground">{liveCount} live today · {ALL_REPLACEMENTS.length - liveCount} coming soon</span>
                                </span>
                            </span>
                        </div>
                    </div>
                </section>

                {/* Groups */}
                <div className="mx-auto w-full max-w-6xl space-y-16 px-4 py-16 md:px-6">
                    {REPLACEMENT_GROUPS.map((group) => (
                        <section key={group.key} aria-labelledby={`group-${group.key}`}>
                            <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
                                <div>
                                    <h2 id={`group-${group.key}`} className="text-2xl font-semibold tracking-tight">{group.title}</h2>
                                    <p className="mt-1 text-[14.5px] text-muted-foreground">{group.blurb}</p>
                                </div>
                                <span className="text-[13px] text-muted-foreground">
                                    {group.items.length * 2} apps replaced
                                </span>
                            </div>
                            {/* Even-sized groups (2, 4) stay in two columns so no card is left alone on a row. */}
                            <div className={cn("grid gap-4 sm:grid-cols-2", group.items.length % 2 !== 0 || group.items.length === 6 ? "lg:grid-cols-3" : "")}>
                                {group.items.map((item) => <ReplacementCard key={item.key} item={item} />)}
                            </div>
                        </section>
                    ))}
                </div>

                {/* Why one workspace */}
                <section className="border-t border-border bg-card">
                    <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 md:grid-cols-[1.1fr_1fr] md:px-6">
                        <div>
                            <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">Why one workspace beats {ALL_REPLACED_APPS.length} tabs</h2>
                            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
                                Every app you add is another login, another bill, another copy of your client list and another place
                                where information gets lost. Logiqdev OS keeps it together, so a deal becomes a project, a project
                                becomes an invoice, and nothing has to be typed twice.
                            </p>
                        </div>
                        <ul className="grid gap-3 text-[14.5px]">
                            {[
                                "One login and one set of roles and permissions",
                                "Your clients, projects and money in the same records",
                                "AI assistant and MCP tools that work across every module",
                                "Client portal that shows exactly what you choose",
                                "Light and dark themes everywhere",
                            ].map((point) => (
                                <li key={point} className="flex items-start gap-3 rounded-xl border border-border bg-background p-3.5">
                                    <span className="grid size-6 flex-none place-items-center rounded-full bg-success-soft text-success"><Check className="size-3.5" /></span>
                                    {point}
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>
            </main>

            <footer className="border-t border-border">
                <div className="mx-auto w-full max-w-6xl px-4 py-6 text-[12px] leading-relaxed text-muted-foreground md:px-6">
                    Product names and logos are trademarks of their owners. They are shown only to name the kinds of apps
                    Logiqdev OS replaces, and do not mean any partnership or endorsement.
                </div>
            </footer>
        </div>
    );
}
