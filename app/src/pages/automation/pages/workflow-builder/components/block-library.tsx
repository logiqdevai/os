import { useMemo, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { ModuleKeyOptions } from "@/config/constants/dropdowns/automation/automation.options";
import type { BlockLibrary, ToolBlockEntry } from "@/features/automation/interfaces/automation.interfaces";
import { iconFor } from "./block-node";

const CATEGORY_LABEL: Record<string, string> = {
    logic: "Logic", flow: "Flow control", data: "Data", ai: "AI", people: "People", communication: "Communication", module: "App actions",
};
const CATEGORY_ORDER = ["logic", "flow", "data", "ai", "people", "communication", "module"];

type ToolKind = "all" | "read" | "write" | "usable";
const KIND_OPTIONS: { value: ToolKind; label: string }[] = [
    { value: "all", label: "All actions" },
    { value: "read", label: "Read only" },
    { value: "write", label: "Changes data" },
    { value: "usable", label: "I can use" },
];

interface Item {
    key: string;
    name: string;
    description: string;
    /** Sub-heading inside a group (record type of an app action), or null. */
    sub: string | null;
    disabled: boolean;
    badge: string | null;
    destructive: boolean;
}

const moduleLabel = (m: string) => getDropdownOptionLabel(ModuleKeyOptions, m) || m;

/** Record type of an MCP tool from its name: crm_deals_create → "Deals", tasks_list → "Tasks". */
function resourceOf(t: ToolBlockEntry): string {
    const parts = t.tool.split("_");
    const word = parts.length >= 3 ? parts[1] : parts[0];
    return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Block palette: built-in blocks by category, and every MCP tool of the app as "All app actions" — filterable by module
 * and kind, grouped by module then record type, groups collapsible. Click adds the block next to the selected one; drag
 * drops it on the canvas.
 */
export function BlockLibraryPanel({ library, onAdd, disabled }: { library: BlockLibrary | undefined; onAdd: (type: string) => void; disabled?: boolean }) {
    const [tab, setTab] = useState<"blocks" | "tools">("blocks");
    const [q, setQ] = useState("");
    const [moduleFilter, setModuleFilter] = useState("all");
    const [kind, setKind] = useState<ToolKind>("all");
    // Groups the user toggled (blocks: collapsed ones; tools: opened ones).
    const [toggled, setToggled] = useState<Set<string>>(new Set());

    const modules = useMemo(() => {
        const counts = new Map<string, number>();
        (library?.tools ?? []).forEach((t) => counts.set(t.module, (counts.get(t.module) ?? 0) + 1));
        return [...counts.entries()].map(([m, n]) => ({ value: m, label: moduleLabel(m), count: n })).sort((a, b) => a.label.localeCompare(b.label));
    }, [library]);

    const needle = q.trim().toLowerCase();
    const groups = useMemo(() => {
        const rows: { group: string; item: Item }[] =
            tab === "blocks"
                ? (library?.blocks ?? []).map((b) => ({
                    group: CATEGORY_LABEL[b.category] ?? b.category,
                    item: {
                        key: b.key, name: b.name, description: b.description, sub: null,
                        disabled: !b.available || !b.module_enabled, badge: !b.available ? "soon" : !b.module_enabled ? "module off" : !b.can_use ? "no access" : null,
                        destructive: b.is_destructive || !!b.is_customer_facing,
                    },
                }))
                : (library?.tools ?? [])
                    .filter((t) => moduleFilter === "all" || t.module === moduleFilter)
                    .filter((t) => kind === "all" || (kind === "read" ? t.read_only : kind === "write" ? !t.read_only : t.can_use))
                    .map((t) => ({
                        group: moduleLabel(t.module),
                        item: {
                            key: t.key, name: t.name, description: t.description, sub: resourceOf(t),
                            disabled: false, badge: t.can_use ? (t.read_only ? "read" : null) : "no access", destructive: t.is_destructive,
                        },
                    }));
        const filtered = needle ? rows.filter(({ item: i }) => `${i.name} ${i.key} ${i.description} ${i.sub ?? ""}`.toLowerCase().includes(needle)) : rows;
        const map = new Map<string, Item[]>();
        filtered.forEach(({ group, item }) => map.set(group, [...(map.get(group) ?? []), item]));
        const order = tab === "blocks" ? CATEGORY_ORDER.map((c) => CATEGORY_LABEL[c]) : [...map.keys()].sort((a, b) => a.localeCompare(b));
        return order
            .filter((g) => map.has(g))
            .map((g) => {
                const items = (map.get(g) as Item[]).slice().sort((a, b) => (a.sub ?? "").localeCompare(b.sub ?? "") || a.name.localeCompare(b.name));
                return { group: g, items };
            });
    }, [library, tab, needle, moduleFilter, kind]);

    // Tools start collapsed (35+ modules) unless the list is narrowed down; blocks start open.
    const narrowed = !!needle || moduleFilter !== "all" || groups.length === 1;
    const isOpen = (g: string) => (tab === "blocks" ? !toggled.has(`b:${g}`) : narrowed || toggled.has(`t:${g}`));
    const toggle = (g: string) => {
        const k = `${tab === "blocks" ? "b" : "t"}:${g}`;
        setToggled((s) => {
            const n = new Set(s);
            if (n.has(k)) n.delete(k);
            else n.add(k);
            return n;
        });
    };
    const total = groups.reduce((n, g) => n + g.items.length, 0);

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="space-y-2 border-b border-border p-3">
                <Tabs value={tab} onValueChange={(v) => setTab(v as "blocks" | "tools")}>
                    <TabsList className="w-full">
                        <TabsTrigger value="blocks" className="flex-1">Blocks</TabsTrigger>
                        <TabsTrigger value="tools" className="flex-1">All app actions</TabsTrigger>
                    </TabsList>
                </Tabs>
                <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tab === "blocks" ? "Search blocks…" : "Search app actions…"} className="h-8 pl-8" aria-label="Search blocks" />
                </div>
                {tab === "tools" && (
                    <>
                        <div className="grid grid-cols-2 gap-2">
                            <Select value={moduleFilter} onValueChange={setModuleFilter}>
                                <SelectTrigger className="h-8 w-full min-w-0" aria-label="Module"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All modules</SelectItem>
                                    {modules.map((m) => <SelectItem key={m.value} value={m.value}>{m.label} ({m.count})</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <Select value={kind} onValueChange={(v) => setKind(v as ToolKind)}>
                                <SelectTrigger className="h-8 w-full min-w-0" aria-label="Kind of action"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {KIND_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <p className="text-xs text-muted-foreground">{total} of {library?.tools.length ?? 0} actions</p>
                    </>
                )}
            </div>
            {/* Plain scroller: Radix ScrollArea's table wrapper lets long text widen rows past the panel. */}
            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
                <div className="space-y-1 p-3">
                    {!groups.length && <p className="text-[13px] text-muted-foreground">{needle ? `Nothing matches “${q}”.` : "No actions match these filters."}</p>}
                    {groups.map(({ group, items }) => {
                        const open = isOpen(group);
                        return (
                            <div key={group}>
                                <button
                                    type="button"
                                    onClick={() => toggle(group)}
                                    aria-expanded={open}
                                    className="flex w-full items-center gap-1.5 rounded-md px-1 py-1.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase hover:text-foreground"
                                >
                                    <ChevronRight className={cn("size-3.5 shrink-0 transition-transform", open && "rotate-90")} />
                                    <span className="min-w-0 flex-1 truncate">{group}</span>
                                    <span className="tabular-nums normal-case">{items.length}</span>
                                </button>
                                {open && (
                                    <div className="mb-2 space-y-0.5">
                                        {items.map((i, idx) => {
                                            const Icon = iconFor(i.key);
                                            const off = disabled || i.disabled;
                                            const showSub = i.sub && i.sub !== items[idx - 1]?.sub;
                                            return (
                                                <div key={i.key}>
                                                    {showSub && <div className="mt-1.5 mb-0.5 pl-6 text-[11px] font-medium text-muted-foreground">{i.sub}</div>}
                                                    <button
                                                        type="button"
                                                        draggable={!off}
                                                        disabled={off}
                                                        onDragStart={(e) => { e.dataTransfer.setData("application/x-workflow-block", i.key); e.dataTransfer.effectAllowed = "move"; }}
                                                        onClick={() => onAdd(i.key)}
                                                        title={i.description}
                                                        className={cn(
                                                            "flex w-full min-w-0 items-start gap-2 rounded-md border border-transparent px-2 py-1.5 text-left transition-colors",
                                                            off ? "cursor-not-allowed opacity-50" : "cursor-grab hover:border-border hover:bg-secondary",
                                                        )}
                                                    >
                                                        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                                                        <span className="min-w-0 flex-1">
                                                            <span className="block truncate text-[13px] text-foreground">{i.name}</span>
                                                            <span className="line-clamp-2 text-xs break-words text-muted-foreground">{i.description}</span>
                                                        </span>
                                                        {i.badge && <Badge variant="neutral" className="shrink-0">{i.badge}</Badge>}
                                                        {i.destructive && <Badge variant="danger" className="shrink-0">!</Badge>}
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
