import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ChevronRight, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { cn } from "@/lib/utils";
import { useApiReferenceNav } from "@/features/api-reference/hooks/use-api-reference";
import type { ApiNavTag } from "@/features/api-reference/interfaces/api-reference.interfaces";
import { MethodBadge } from "./method-badge";
import { matchesEndpoint, queryWords } from "./match-endpoint";
import { Routes } from "@/routes/routes";

const itemClass = ({ isActive }: { isActive: boolean }) =>
    cn("flex items-start gap-2 rounded-md px-2 py-1.5 text-[13px] leading-snug", isActive ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground");

/** A tag in the sidebar: its title, and its endpoints when open (only open tags render their endpoints). */
function TagGroup({ tag, open, onToggle }: { tag: ApiNavTag; open: boolean; onToggle: () => void }) {
    return (
        <li>
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={open}
                className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[13px] text-foreground hover:bg-accent/60"
            >
                <ChevronRight className={cn("size-3.5 flex-none text-muted-foreground transition-transform", open && "rotate-90")} />
                <span className="min-w-0 flex-1 truncate">{tag.title}</span>
                <span className="text-[11px] tabular-nums text-muted-foreground">{tag.operations.length}</span>
            </button>
            {open && (
                <ul className="mb-1 ml-3.5 border-l border-border pl-2">
                    {tag.operations.map((o) => (
                        <li key={o.slug}>
                            <NavLink to={Routes.apiReference.operation(tag.slug, o.slug)} className={itemClass}>
                                <MethodBadge method={o.method} compact className="mt-px" />
                                <span className={cn("min-w-0 flex-1", o.deprecated && "line-through")}>{o.summary}</span>
                            </NavLink>
                        </li>
                    ))}
                </ul>
            )}
        </li>
    );
}

/**
 * Sidebar of the API reference: Introduction, then every section with its tags (collapsible) and endpoints. The tag of
 * the open page starts expanded. The filter box searches summaries and paths across all endpoints.
 */
export function ApiReferenceNav({ onNavigate }: { onNavigate?: () => void }) {
    const nav = useApiReferenceNav();
    // The sidebar sits in the shell (a parent route), which does not see the child route's params: read the URL.
    const pathname = useLocation().pathname;
    const currentTag = pathname.split("/")[2] || undefined;
    const [filter, setFilter] = useState("");
    const [open, setOpen] = useState<Set<string>>(() => new Set(currentTag ? [currentTag] : []));
    useEffect(() => {
        if (currentTag) setOpen((s) => (s.has(currentTag) ? s : new Set(s).add(currentTag)));
    }, [currentTag]);
    // Bring the open endpoint into view in the sidebar (on first load it can sit thousands of pixels down).
    const navRef = useRef<HTMLElement>(null);
    useEffect(() => {
        const el = navRef.current?.querySelector<HTMLElement>('a[aria-current="page"]');
        const box = navRef.current?.getBoundingClientRect();
        const r = el?.getBoundingClientRect();
        if (el && box && r && (r.top < box.top || r.bottom > box.bottom)) el.scrollIntoView({ block: "center" });
    }, [pathname, nav.data, open]);

    const matches = useMemo(() => {
        const words = queryWords(filter);
        if (!words.length || !nav.data) return null;
        const out: { tag: ApiNavTag; slug: string; method: string; summary: string; path: string }[] = [];
        for (const s of nav.data.sections) for (const t of s.tags) for (const o of t.operations) {
            if (matchesEndpoint(words, o, t.name)) out.push({ tag: t, ...o });
        }
        return out;
    }, [filter, nav.data]);

    if (nav.isLoading) return <div className="space-y-2 p-3">{Array.from({ length: 14 }).map((_, i) => <Skeleton key={i} className="h-5 w-full" />)}</div>;
    if (nav.error || !nav.data) return <div className="p-3"><ErrorState error={nav.error} onRetry={() => nav.refetch()} /></div>;

    const toggle = (slug: string) => setOpen((s) => { const n = new Set(s); if (n.has(slug)) n.delete(slug); else n.add(slug); return n; });
    return (
        <div className="flex h-full flex-col" onClick={(e) => (e.target as HTMLElement).closest("a") && onNavigate?.()}>
            <div className="relative px-3 pb-2 pt-3">
                <Search className="pointer-events-none absolute left-5.5 top-1/2 mt-0.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter endpoints" aria-label="Filter endpoints" className="h-8 pl-8 text-[13px]" />
            </div>
            <nav ref={navRef} className="min-h-0 flex-1 overflow-y-auto px-3 pb-8" aria-label="API reference">
                {matches ? (
                    matches.length ? (
                        <ul className="space-y-0.5">
                            {matches.slice(0, 150).map((m) => (
                                <li key={`${m.tag.slug}/${m.slug}`}>
                                    <NavLink to={Routes.apiReference.operation(m.tag.slug, m.slug)} className={itemClass}>
                                        <MethodBadge method={m.method} compact className="mt-px" />
                                        <span className="min-w-0 flex-1">
                                            {m.summary}
                                            <span className="block truncate font-mono text-[11px] text-muted-foreground">{m.path}</span>
                                        </span>
                                    </NavLink>
                                </li>
                            ))}
                            {matches.length > 150 && <li className="px-2 py-2 text-[12px] text-muted-foreground">{matches.length - 150} more — refine the filter</li>}
                        </ul>
                    ) : (
                        <p className="px-2 py-4 text-[13px] text-muted-foreground">No endpoint matches “{filter}”.</p>
                    )
                ) : (
                    <>
                        <NavLink to={Routes.apiReference.root} end className={itemClass}>Introduction</NavLink>
                        {nav.data.sections.map((s) => (
                            <div key={s.slug} className="mt-5">
                                <h2 className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{s.title}</h2>
                                <ul className="space-y-0.5">
                                    {s.tags.map((t) => <TagGroup key={t.slug} tag={t} open={open.has(t.slug)} onToggle={() => toggle(t.slug)} />)}
                                </ul>
                            </div>
                        ))}
                        <p className="mt-6 px-2 text-[11.5px] text-muted-foreground">
                            {nav.data.operation_count} endpoints · <Link to={Routes.apiReference.root} className="hover:text-foreground">v{nav.data.version}</Link>
                        </p>
                    </>
                )}
            </nav>
        </div>
    );
}
