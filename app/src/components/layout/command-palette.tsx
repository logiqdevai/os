import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Loader2, Moon, Plus, Search } from "lucide-react";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { usePermissions } from "@/hooks/use-permission";
import { useTheme } from "@/hooks/use-theme";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useGlobalSearch } from "@/features/search/hooks/use-search";
import { appIconFor } from "@/config/apps/app-icon";
import { useVisibleApps } from "@/hooks/use-visible-apps";
import { Routes } from "@/routes/routes";


const matches = (q: string, ...texts: string[]) => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hay = texts.join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
};

/**
 * ⌘K / app-bar search: records in every app the caller can open (titles, names, descriptions, message text, references and
 * ids), grouped per app, plus the pages and "New" actions the caller may open.
 * @api GET /search?q= (permission and scope checked per record type on the server) · @mcp platform_search_find
 */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
    const navigate = useNavigate();
    const { visible, filterNav } = useVisibleApps();
    const p = usePermissions();
    const { toggleTheme } = useTheme();
    const [query, setQuery] = useState("");
    const q = useDebouncedValue(query.trim(), 250);
    const search = useGlobalSearch({ q }, open);
    const hasText = query.trim().length > 0;
    const serverReady = q.length >= 2;

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            // A focused control that already used the shortcut (e.g. Ctrl/⌘+K = link in the rich text editor) wins.
            if (e.defaultPrevented) return;
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                onOpenChange(!open);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, onOpenChange]);

    useEffect(() => {
        if (!open) setQuery("");
    }, [open]);

    const go = (to: string) => {
        onOpenChange(false);
        navigate(to);
    };

    const actions = visible.filter((a) => a.newAction && (!a.newAction.permission || p.can(a.newAction.permission)) && (!hasText || matches(query, a.newAction.label, a.label)));
    const pages = visible
        .map((app) => ({ app, items: filterNav(app).flatMap((s) => s.items).filter((item) => !hasText || matches(query, app.label, item.label)) }))
        .filter((g) => g.items.length > 0);
    const groups = serverReady ? search.data?.groups ?? [] : [];
    const loading = serverReady && search.isFetching;
    const nothing = hasText && !loading && !groups.length && !actions.length && !pages.length;

    return (
        <CommandDialog open={open} onOpenChange={onOpenChange} shouldFilter={false}>
            <CommandInput placeholder="Search records, messages, pages and actions…" value={query} onValueChange={setQuery} />
            <CommandList className="max-h-[min(70vh,560px)]">
                {nothing && <CommandEmpty>No results for “{query.trim()}”.</CommandEmpty>}
                {loading && !groups.length && (
                    <div className="flex items-center gap-2 px-4 py-3 text-[13px] text-muted-foreground" role="status"><Loader2 className="size-4 animate-spin" /> Searching…</div>
                )}
                {groups.map((g) => {
                    const Icon = appIconFor(g.module);
                    return (
                        <CommandGroup key={g.module} heading={g.label}>
                            {g.items.map((it) => (
                                <CommandItem key={`${it.type}:${it.id}`} value={`${it.type}:${it.id}`} onSelect={() => go(it.route)} className="items-start">
                                    <Icon className="mt-0.5 text-muted-foreground" />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <span className="truncate font-medium text-foreground">{it.title}</span>
                                            <span className="flex-none rounded-xs border border-border px-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">{it.type_label}</span>
                                        </div>
                                        {it.subtitle && <div className="truncate text-xs text-muted-foreground">{it.subtitle}</div>}
                                        {it.snippet && <div className="line-clamp-2 text-xs text-body">{it.snippet}</div>}
                                    </div>
                                </CommandItem>
                            ))}
                            {g.has_more && (
                                <CommandItem value={`more:${g.module}`} onSelect={() => go(`${Routes.search.root}?q=${encodeURIComponent(q)}&app=${g.module}`)} className="text-xs text-primary">
                                    <ArrowRight /> More in {g.label}
                                </CommandItem>
                            )}
                        </CommandGroup>
                    );
                })}
                {serverReady && groups.length > 0 && (
                    <CommandGroup>
                        <CommandItem value="all-results" onSelect={() => go(`${Routes.search.root}?q=${encodeURIComponent(q)}`)}>
                            <Search /> See all results for “{q}”
                        </CommandItem>
                    </CommandGroup>
                )}
                {groups.length > 0 && (actions.length > 0 || pages.length > 0) && <CommandSeparator />}
                {actions.length > 0 && (
                    <CommandGroup heading="Create">
                        {actions.map((a) => (
                            <CommandItem key={`new-${a.id}`} value={`new-${a.id}`} onSelect={() => go(a.newAction!.to)}>
                                <Plus /> {a.newAction!.label}
                            </CommandItem>
                        ))}
                    </CommandGroup>
                )}
                {pages.map(({ app, items }) => (
                    <CommandGroup key={app.id} heading={hasText ? `${app.label} pages` : app.label}>
                        {items.map((item) => {
                            const Icon = item.icon ?? Search;
                            return (
                                <CommandItem key={item.to} value={`page:${item.to}`} onSelect={() => go(item.to)}>
                                    <Icon /> {item.label}
                                </CommandItem>
                            );
                        })}
                    </CommandGroup>
                ))}
                {(!hasText || matches(query, "toggle theme dark light")) && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading="Preferences">
                            <CommandItem value="toggle-theme" onSelect={() => { toggleTheme(); onOpenChange(false); }}>
                                <Moon /> Toggle theme
                            </CommandItem>
                        </CommandGroup>
                    </>
                )}
            </CommandList>
        </CommandDialog>
    );
}

export function useCommandPalette() {
    const [open, setOpen] = useState(false);
    return { open, setOpen };
}
