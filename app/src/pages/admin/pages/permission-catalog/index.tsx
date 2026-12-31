import { useMemo } from "react";
import { List, Lock } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { TableToolbar } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { CollapsibleGroup } from "@/components/ui/collapsible-group";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useListParams } from "@/hooks/use-list-params";
import { useCatalog } from "@/features/admin/permissions/hooks/use-permissions-admin";
import type { CatalogPermission } from "@/features/admin/permissions/interfaces/permissions.interfaces";
import { getModuleKeyDescription, ModuleKeyFilterOptions, ModuleKeyOptions } from "@/config/constants/dropdowns/admin/module-key.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";

const FLAG_FILTERS = [
    { id: "all", label: "All keys" },
    { id: "sensitive", label: "Sensitive only" },
    { id: "held", label: "Ones you hold" },
    { id: "not_held", label: "Ones you don't hold" },
] as const;

/** "expense_claims" → "Expense claims". */
const humanize = (s: string) => {
    const t = s.replace(/[_.]/g, " ");
    return t.charAt(0).toUpperCase() + t.slice(1);
};

interface ResourceGroup { resource: string; perms: CatalogPermission[] }
interface ModuleGroup { module: string; resources: ResourceGroup[]; total: number; sensitive: number }

/**
 * Permission catalog — /admin/permissions?module=&flag=&q=  (read-only; keys are defined in code)
 * Grouped by module, then by resource; each key row shows its action, description, flags, how many roles use it and whether you hold it.
 * The whole catalog loads once (GET /permissions returns up to 2000 keys) and filters on the client.
 * @perm VIEW users.permissions.read
 * @api GET /permissions
 */
export default function PermissionCatalogPage() {
    const { search, setSearch, filters, setFilter } = useListParams();
    const catalog = useCatalog();
    const module = filters.module ?? "all";
    const flag = filters.flag ?? "all";
    const q = search.trim().toLowerCase();

    const groups = useMemo<ModuleGroup[]>(() => {
        const byModule = new Map<string, Map<string, CatalogPermission[]>>();
        for (const p of catalog.data?.data ?? []) {
            if (module !== "all" && p.module !== module) continue;
            if (flag === "sensitive" && !p.is_sensitive) continue;
            if (flag === "held" && !p.held) continue;
            if (flag === "not_held" && p.held) continue;
            if (q && !p.key.toLowerCase().includes(q) && !(p.description ?? "").toLowerCase().includes(q)) continue;
            const resources = byModule.get(p.module) ?? new Map<string, CatalogPermission[]>();
            const list = resources.get(p.resource) ?? [];
            list.push(p);
            resources.set(p.resource, list);
            byModule.set(p.module, resources);
        }
        const label = (m: string) => getDropdownOptionLabel(ModuleKeyOptions, m);
        return [...byModule.entries()]
            .map(([mod, resources]) => {
                const rs = [...resources.entries()].map(([resource, perms]) => ({ resource, perms: perms.sort((a, b) => a.key.localeCompare(b.key)) })).sort((a, b) => a.resource.localeCompare(b.resource));
                const all = rs.flatMap((r) => r.perms);
                return { module: mod, resources: rs, total: all.length, sensitive: all.filter((p) => p.is_sensitive).length };
            })
            .sort((a, b) => label(a.module).localeCompare(label(b.module)));
    }, [catalog.data, module, flag, q]);

    const total = groups.reduce((n, g) => n + g.total, 0);
    const narrowed = !!q || module !== "all" || flag !== "all";

    return (
        <Page>
            <PageHeader title="Permission catalog" description="Every permission the product checks, grouped by app and by what it acts on. Roles combine these; organizations cannot add new keys." />
            <TableToolbar search={search} onSearch={setSearch} placeholder="Search keys or descriptions…">
                <Select value={module} onValueChange={(v) => setFilter("module", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-48" aria-label="Filter by module"><SelectValue /></SelectTrigger>
                    <SelectContent>{ModuleKeyFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={flag} onValueChange={(v) => setFilter("flag", v)}>
                    <SelectTrigger className="h-8 w-full sm:w-44" aria-label="Filter keys"><SelectValue /></SelectTrigger>
                    <SelectContent>{FLAG_FILTERS.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </TableToolbar>
            {catalog.isPending ? (
                <ListSkeleton rows={10} />
            ) : catalog.error ? (
                <ErrorState error={catalog.error} onRetry={() => catalog.refetch()} />
            ) : groups.length === 0 ? (
                <EmptyState card icon={List} title="No permission matches" description="Try another module, filter or search term." />
            ) : (
                <div className="space-y-3">
                    <p className="text-xs text-muted-foreground tabular">{total} permissions in {groups.length} {groups.length === 1 ? "app" : "apps"}</p>
                    {groups.map((g) => (
                        <CollapsibleGroup
                            key={`${g.module}-${narrowed}`}
                            defaultOpen={narrowed}
                            title={getDropdownOptionLabel(ModuleKeyOptions, g.module)}
                            count={g.total}
                            meta={
                                <>
                                    {g.sensitive > 0 && <Badge variant="warning" className="h-4 px-1 text-[10.5px]">{g.sensitive} sensitive</Badge>}
                                    <span className="truncate text-xs text-muted-foreground">{getModuleKeyDescription(g.module)}</span>
                                </>
                            }
                        >
                            {g.resources.map((r) => (
                                <div key={r.resource}>
                                    <div className="flex items-center gap-2 bg-muted/50 px-3 py-1.5">
                                        <span className="text-xs font-medium text-foreground">{humanize(r.resource)}</span>
                                        <span className="text-xs text-muted-foreground tabular">{r.perms.length}</span>
                                    </div>
                                    <div className="divide-y divide-border-soft">
                                        {r.perms.map((p) => (
                                            <div key={p.key} className="flex items-start gap-3 px-3 py-2 sm:pl-6">
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="text-[13px] font-medium text-foreground">{humanize(p.action)}</span>
                                                        <code className="truncate text-[11.5px] text-muted-foreground">{p.key}</code>
                                                        {p.is_sensitive && <Badge variant="warning" className="h-4 gap-0.5 px-1 text-[10.5px]"><Lock className="size-2.5" />Sensitive</Badge>}
                                                        {p.is_field_level && <Badge variant="violet" className="h-4 px-1 text-[10.5px]">Field-level</Badge>}
                                                    </div>
                                                    {p.description && <div className="text-xs text-muted-foreground">{p.description}</div>}
                                                </div>
                                                <div className="hidden flex-none text-right text-xs text-muted-foreground tabular sm:block">
                                                    {p.roles_using} {p.roles_using === 1 ? "role" : "roles"}
                                                </div>
                                                <div className="w-14 flex-none text-right" title={p.held ? "You hold this permission" : "You don't hold this permission"}>
                                                    {p.held ? <Badge variant="success">Held</Badge> : <span className="text-xs text-ash">—</span>}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </CollapsibleGroup>
                    ))}
                </div>
            )}
        </Page>
    );
}
