import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGuideSearch } from "@/features/guide/hooks/use-guide";

/**
 * Guide search box with instant results (GET /guide/articles?q=). Enter opens the first result.
 * @states typing (<2 chars: nothing) · loading · results · no results
 */
export function GuideSearch({ large, className, autoFocus }: { large?: boolean; className?: string; autoFocus?: boolean }) {
    const [q, setQ] = useState("");
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const navigate = useNavigate();
    const box = useRef<HTMLDivElement>(null);
    const search = useGuideSearch(q);
    const results = q.trim().length > 1 ? search.data?.results ?? [] : [];

    useEffect(() => {
        const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
    }, []);
    useEffect(() => setActive(0), [q]);

    const go = (path: string) => {
        setOpen(false);
        setQ("");
        navigate(path);
    };

    return (
        <div ref={box} className={cn("relative w-full", className)}>
            <label className={cn("flex items-center gap-2 rounded-full border border-border bg-card px-4 text-ash transition-colors focus-within:border-border-strong", large ? "h-14 text-[15px]" : "h-10 text-[13px]")}>
                <Search className={large ? "size-5" : "size-4"} />
                <input
                    value={q}
                    autoFocus={autoFocus}
                    onChange={(e) => { setQ(e.target.value); setOpen(true); }}
                    onFocus={() => setOpen(true)}
                    onKeyDown={(e) => {
                        if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
                        if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                        if (e.key === "Enter" && results[active]) go(results[active].path);
                        if (e.key === "Escape") setOpen(false);
                    }}
                    placeholder="Search the Guide, e.g. “invoice a lead”"
                    aria-label="Search the Guide"
                    className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-ash"
                />
            </label>
            {open && q.trim().length > 1 && (
                <div className="absolute inset-x-0 top-full z-30 mt-2 max-h-[60vh] overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-left shadow-lg">
                    {search.isLoading ? (
                        <p className="px-3 py-2 text-[13px] text-muted-foreground">Searching…</p>
                    ) : results.length === 0 ? (
                        <p className="px-3 py-2 text-[13px] text-muted-foreground">No articles match “{q}”. Try other words.</p>
                    ) : (
                        results.map((r, i) => (
                            <Link
                                key={r.slug}
                                to={r.path}
                                onClick={() => { setOpen(false); setQ(""); }}
                                onMouseEnter={() => setActive(i)}
                                className={cn("block rounded-lg px-3 py-2", i === active && "bg-secondary")}
                            >
                                <span className="block text-[14px] font-medium text-foreground">{r.title}</span>
                                <span className="line-clamp-2 block text-[12.5px] text-muted-foreground">{r.snippet ?? r.summary}</span>
                            </Link>
                        ))
                    )}
                </div>
            )}
        </div>
    );
}
