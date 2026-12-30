import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { ModuleKeyOptions } from "@/config/constants/dropdowns/automation/automation.options";
import type { BlockLibrary } from "@/features/automation/interfaces/automation.interfaces";
import { iconFor } from "./block-node";

const CATEGORY_LABEL: Record<string, string> = {
    logic: "Logic", flow: "Flow control", data: "Data", ai: "AI", people: "People", communication: "Communication", module: "App actions",
};
const CATEGORY_ORDER = ["logic", "flow", "data", "ai", "people", "communication", "module"];

interface Item {
    key: string;
    name: string;
    description: string;
    group: string;
    disabled: boolean;
    badge: string | null;
    destructive: boolean;
}

/**
 * Block palette: built-in blocks by category, and every MCP tool of the app (grouped by module) as "All app actions".
 * Click adds the block next to the selected one; drag drops it on the canvas.
 */
export function BlockLibraryPanel({ library, onAdd, disabled }: { library: BlockLibrary | undefined; onAdd: (type: string) => void; disabled?: boolean }) {
    const [tab, setTab] = useState<"blocks" | "tools">("blocks");
    const [q, setQ] = useState("");

    const groups = useMemo(() => {
        const items: Item[] =
            tab === "blocks"
                ? (library?.blocks ?? []).map((b) => ({
                    key: b.key, name: b.name, description: b.description, group: CATEGORY_LABEL[b.category] ?? b.category,
                    disabled: !b.available || !b.module_enabled, badge: !b.available ? "soon" : !b.module_enabled ? "module off" : !b.can_use ? "no access" : null,
                    destructive: b.is_destructive || !!b.is_customer_facing,
                }))
                : (library?.tools ?? []).map((t) => ({
                    key: t.key, name: t.name, description: t.description, group: getDropdownOptionLabel(ModuleKeyOptions, t.module) || t.module,
                    disabled: false, badge: t.can_use ? (t.read_only ? "read" : null) : "no access", destructive: t.is_destructive,
                }));
        const needle = q.trim().toLowerCase();
        const filtered = needle ? items.filter((i) => `${i.name} ${i.key} ${i.description}`.toLowerCase().includes(needle)) : items;
        const map = new Map<string, Item[]>();
        filtered.forEach((i) => map.set(i.group, [...(map.get(i.group) ?? []), i]));
        const order = tab === "blocks" ? CATEGORY_ORDER.map((c) => CATEGORY_LABEL[c]) : [...map.keys()].sort();
        return order.filter((g) => map.has(g)).map((g) => [g, map.get(g) as Item[]] as const);
    }, [library, tab, q]);

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="space-y-2 border-b border-border p-3">
                <Tabs value={tab} onValueChange={(v) => setTab(v as "blocks" | "tools")}>
                    <TabsList className="w-full">
                        <TabsTrigger value="blocks" className="flex-1">Blocks</TabsTrigger>
                        <TabsTrigger value="tools" className="flex-1">All app actions{library ? ` (${library.tools.length})` : ""}</TabsTrigger>
                    </TabsList>
                </Tabs>
                <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "blocks" ? "Search blocks…" : "Search app actions…"} className="h-8 pl-8" aria-label="Search blocks" />
                </div>
            </div>
            <ScrollArea className="min-h-0 flex-1">
                <div className="space-y-4 p-3">
                    {!groups.length && <p className="text-[13px] text-muted-foreground">Nothing matches “{q}”.</p>}
                    {groups.map(([group, items]) => (
                        <div key={group}>
                            <div className="mb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">{group}</div>
                            <div className="space-y-1">
                                {items.map((i) => {
                                    const Icon = iconFor(i.key);
                                    const off = disabled || i.disabled;
                                    return (
                                        <button
                                            key={i.key}
                                            type="button"
                                            draggable={!off}
                                            disabled={off}
                                            onDragStart={(e) => { e.dataTransfer.setData("application/x-workflow-block", i.key); e.dataTransfer.effectAllowed = "move"; }}
                                            onClick={() => onAdd(i.key)}
                                            title={i.description}
                                            className={cn(
                                                "flex w-full items-start gap-2 rounded-md border border-transparent px-2 py-1.5 text-left transition-colors",
                                                off ? "cursor-not-allowed opacity-50" : "cursor-grab hover:border-border hover:bg-secondary",
                                            )}
                                        >
                                            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-[13px] text-foreground">{i.name}</span>
                                                <span className="line-clamp-2 text-xs text-muted-foreground">{i.description}</span>
                                            </span>
                                            {i.badge && <Badge variant="neutral" className="shrink-0">{i.badge}</Badge>}
                                            {i.destructive && <Badge variant="danger" className="shrink-0">!</Badge>}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            </ScrollArea>
        </div>
    );
}
