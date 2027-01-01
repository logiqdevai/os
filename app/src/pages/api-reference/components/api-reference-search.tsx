import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { useApiReferenceNav } from "@/features/api-reference/hooks/use-api-reference";
import { MethodBadge } from "./method-badge";
import { matchesEndpoint, queryWords } from "./match-endpoint";
import { Routes } from "@/routes/routes";

/** Top-bar search (⌘K / Ctrl K): jump to any endpoint by summary, path or tag. */
export function ApiReferenceSearch({ className }: { className?: string }) {
    const nav = useApiReferenceNav();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState("");

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                setOpen((o) => !o);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    const groups = useMemo(() => {
        const words = queryWords(q);
        if (!nav.data) return [];
        const out: { title: string; items: { key: string; to: string; method: string; summary: string; path: string }[] }[] = [];
        let total = 0;
        for (const s of nav.data.sections) for (const t of s.tags) {
            const items = t.operations
                .filter((o) => matchesEndpoint(words, o, t.name))
                .map((o) => ({ key: `${t.slug}/${o.slug}`, to: Routes.apiReference.operation(t.slug, o.slug), method: o.method, summary: o.summary, path: o.path }));
            if (!items.length || total >= 60) continue;
            const kept = items.slice(0, 60 - total);
            total += kept.length;
            out.push({ title: t.name, items: kept });
        }
        return out;
    }, [q, nav.data]);

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className={cn("flex h-9 w-full items-center gap-2 rounded-lg border border-border bg-background px-3 text-[13px] text-muted-foreground hover:text-foreground", className)}
            >
                <Search className="size-4" />
                <span className="flex-1 text-left">Search endpoints</span>
                <kbd className="hidden rounded border border-border px-1.5 font-mono text-[10.5px] sm:inline">Ctrl K</kbd>
            </button>
            <CommandDialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ(""); }} shouldFilter={false}>
                <CommandInput value={q} onValueChange={setQ} placeholder="Search by name, path or section…" />
                <CommandList className="max-h-[420px]">
                    <CommandEmpty>No endpoint found.</CommandEmpty>
                    {groups.map((g) => (
                        <CommandGroup key={g.title} heading={g.title}>
                            {g.items.map((i) => (
                                <CommandItem key={i.key} value={i.key} onSelect={() => { setOpen(false); setQ(""); navigate(i.to); }} className="gap-2">
                                    <MethodBadge method={i.method} compact />
                                    <span className="min-w-0 flex-1 truncate">{i.summary}</span>
                                    <span className="hidden max-w-[40%] truncate font-mono text-[11px] text-muted-foreground sm:block">{i.path}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    ))}
                </CommandList>
            </CommandDialog>
        </>
    );
}
