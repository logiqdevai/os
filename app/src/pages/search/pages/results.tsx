import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, SearchX } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useGlobalSearch } from "@/features/search/hooks/use-search";
import type { ModuleKey } from "@/config/apps/app.types";
import { cn } from "@/lib/utils";
import { appIconFor } from "@/features/search/app-icon";

/**
 * /search?q=&app= — global search results grouped per app, with an app filter. Opened from "See all results" in the
 * app-bar search (⌘K).
 * @perm any member; each record type needs its read key and is limited to the caller's scope (server)
 * @api GET /search?q=&modules=&limit= · @mcp platform_search_find
 * @states type at least 2 characters · loading · error · no results · results per app
 */
export default function SearchResultsPage() {
    const [sp, setSp] = useSearchParams();
    const urlQ = sp.get("q") ?? "";
    const app = (sp.get("app") as ModuleKey | null) ?? null;
    const [text, setText] = useState(urlQ);
    const q = useDebouncedValue(text.trim(), 300);
    useEffect(() => setText(urlQ), [urlQ]);
    useEffect(() => {
        if (q === urlQ) return;
        setSp((prev) => { const n = new URLSearchParams(prev); if (q) n.set("q", q); else n.delete("q"); return n; }, { replace: true });
    }, [q, urlQ, setSp]);

    // All apps (for the filter counts) and the chosen app with more results per type.
    const all = useGlobalSearch({ q, limit: 10 });
    const one = useGlobalSearch({ q, modules: app ? [app] : undefined, limit: 50 }, !!app);
    const result = app ? one : all;
    const groups = result.data?.groups ?? [];
    const setApp = (m: ModuleKey | null) => setSp((prev) => { const n = new URLSearchParams(prev); if (m) n.set("app", m); else n.delete("app"); return n; }, { replace: true });

    return (
        <Page>
            <PageHeader title="Search" description="Records, messages and documents in every app you can open." documentTitle={q ? `Search: ${q}` : "Search"} />
            <div className="relative mb-4 max-w-2xl">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input autoFocus className="h-11 pl-9" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by title, description, message text, reference (WEB-12) or id…" aria-label="Search" />
            </div>

            {q.length >= 2 && (all.data?.groups.length ?? 0) > 0 && (
                <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Filter by app">
                    <Button size="sm" variant={app ? "outline" : "default"} className="h-8 rounded-full" onClick={() => setApp(null)} role="tab" aria-selected={!app}>
                        All <Badge variant="neutral" className="ml-1">{all.data?.total}{all.data?.groups.some((g) => g.has_more) ? "+" : ""}</Badge>
                    </Button>
                    {all.data!.groups.map((g) => {
                        const Icon = appIconFor(g.module);
                        return (
                            <Button key={g.module} size="sm" variant={app === g.module ? "default" : "outline"} className="h-8 rounded-full" onClick={() => setApp(g.module)} role="tab" aria-selected={app === g.module}>
                                <Icon /> {g.label} <Badge variant="neutral" className="ml-1">{g.items.length}{g.has_more ? "+" : ""}</Badge>
                            </Button>
                        );
                    })}
                </div>
            )}

            {q.length < 2 ? (
                <EmptyState icon={Search} title="Search everything" description="Type at least 2 characters. Search finds titles, names, descriptions, message text, references like WEB-12 or TCK-104, and record ids." card />
            ) : result.isPending ? (
                <ListSkeleton rows={6} />
            ) : result.error ? (
                <ErrorState error={result.error} onRetry={() => result.refetch()} />
            ) : !groups.length ? (
                <EmptyState icon={SearchX} title={`No results for “${q}”`} description={app ? "Try all apps, or another word." : "Try another word, a reference or an id. Only records you are allowed to see are searched."} card />
            ) : (
                <div className={cn("space-y-6", result.isFetching && "opacity-70 transition-opacity")}>
                    {groups.map((g) => {
                        const Icon = appIconFor(g.module);
                        return (
                            <section key={g.module} aria-labelledby={`search-${g.module}`}>
                                <div className="mb-2 flex items-center gap-2">
                                    <Icon className="size-4 text-muted-foreground" />
                                    <h2 id={`search-${g.module}`} className="text-[15px] font-semibold text-foreground">{g.label}</h2>
                                    <span className="text-xs text-muted-foreground">{g.items.length}{g.has_more ? "+" : ""}</span>
                                    {!app && g.has_more && <button type="button" className="ml-auto text-xs text-primary hover:underline" onClick={() => setApp(g.module)}>Show more in {g.label}</button>}
                                </div>
                                <ul className="divide-y divide-border-soft rounded-lg border border-border bg-card">
                                    {g.items.map((it) => (
                                        <li key={`${it.type}:${it.id}`}>
                                            <Link to={it.route} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="truncate font-medium text-foreground">{it.title}</span>
                                                        <Badge variant="neutral">{it.type_label}</Badge>
                                                        {it.exact && <Badge variant="info">Exact match</Badge>}
                                                    </div>
                                                    {it.subtitle && <p className="mt-0.5 truncate text-xs text-muted-foreground">{it.subtitle}</p>}
                                                    {it.snippet && <p className="mt-1 line-clamp-2 text-[13px] text-body">{it.snippet}</p>}
                                                </div>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        );
                    })}
                </div>
            )}
        </Page>
    );
}
