import { useMemo, useState, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { CollapsibleGroup } from "@/components/ui/collapsible-group";
import { ModuleKeyOptions } from "@/config/constants/dropdowns/admin/module-key.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";

interface ToolLike {
    name: string;
    title: string;
    description: string;
    module: string;
    sensitive: boolean;
}

/**
 * MCP tools that change data, grouped by module in collapsible cards, filtered by search words and an extra predicate.
 * Shared by the member's tool permissions (assistant panel, Settings → MCP clients, Admin → MCP) and Admin → MCP tool
 * permissions. Laid out like Claude's connector tool settings: each row has its mode toggle on the right; a bulk row on
 * top sets every listed tool (`renderBulk` with all visible tools) and each group header sets its module's tools
 * (`renderBulk` with the group's visible tools). While searching or filtering every group is open and bulk applies to
 * the matching tools only.
 */
export function McpToolGroups<T extends ToolLike>({ tools, search, filter, filtering, renderControl, renderNote, renderBulk, empty }: {
    tools: T[];
    search: string;
    filter?: (t: T) => boolean;
    /** True when `filter` narrows the list (opens every group). */
    filtering?: boolean;
    renderControl: (t: T) => ReactNode;
    renderNote?: (t: T) => ReactNode;
    /** Bulk control for a set of tools; `scope` names it for labels ("all" = top row, else the module label). */
    renderBulk?: (tools: T[], scope: { all: boolean; label: string }) => ReactNode;
    empty: ReactNode;
}) {
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const words = useMemo(() => search.trim().toLowerCase().split(/\s+/).filter(Boolean), [search]);
    const groups = useMemo(() => {
        const map = new Map<string, T[]>();
        for (const t of tools) {
            if (filter && !filter(t)) continue;
            if (!words.every((w) => `${t.name} ${t.title} ${t.description}`.toLowerCase().includes(w))) continue;
            const list = map.get(t.module) ?? [];
            list.push(t);
            map.set(t.module, list);
        }
        return [...map.entries()]
            .map(([module, list]) => ({ module, label: getDropdownOptionLabel(ModuleKeyOptions, module), tools: list }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [tools, words, filter]);
    const narrowed = words.length > 0 || !!filtering;
    const visible = useMemo(() => groups.flatMap((g) => g.tools), [groups]);

    if (!groups.length) return <>{empty}</>;
    return (
        <div className="space-y-2">
            {renderBulk && (
                <div className="flex flex-col gap-2 rounded-lg border border-border bg-card px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
                    <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium text-foreground">{narrowed ? `All ${visible.length} matching actions` : "All actions"}</p>
                        <p className="text-[11.5px] text-muted-foreground">
                            {`Sets every ${narrowed ? "listed " : ""}action at once. Use the control on a module to set only its actions.`}
                        </p>
                    </div>
                    <div className="flex-none">{renderBulk(visible, { all: true, label: "all actions" })}</div>
                </div>
            )}
            {groups.map((g) => (
                <CollapsibleGroup
                    key={g.module}
                    title={g.label}
                    count={g.tools.length}
                    open={narrowed || expanded.has(g.module)}
                    trailing={renderBulk?.(g.tools, { all: false, label: g.label })}
                    onOpenChange={(o) => !narrowed && setExpanded((prev) => {
                        const next = new Set(prev);
                        if (o) next.add(g.module);
                        else next.delete(g.module);
                        return next;
                    })}
                >
                    <div className="divide-y divide-border">
                        {g.tools.map((t) => (
                            <div key={t.name} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:gap-3">
                                <div className="min-w-0 flex-1">
                                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                        <span className="truncate text-[13px] text-foreground" title={t.description}>{t.title}</span>
                                        {t.sensitive && <Badge variant="warning" className="h-4 gap-0.5 px-1 text-[10.5px]"><Lock className="size-2.5" /> Sensitive</Badge>}
                                    </div>
                                    <code className="block truncate text-[11px] text-muted-foreground">{t.name}</code>
                                    {renderNote?.(t)}
                                </div>
                                <div className="flex-none">{renderControl(t)}</div>
                            </div>
                        ))}
                    </div>
                </CollapsibleGroup>
            ))}
        </div>
    );
}

/** The common value of a set of tools, or null when they differ (a bulk toggle shows no choice raised). */
export function commonValue<T, V>(tools: T[], valueOf: (t: T) => V): V | null {
    if (!tools.length) return null;
    const first = valueOf(tools[0]);
    return tools.every((t) => valueOf(t) === first) ? first : null;
}
