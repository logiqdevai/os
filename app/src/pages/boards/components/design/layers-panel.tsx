import { useMemo, useState } from "react";
import {
    ChevronDown, ChevronRight, Circle, Component, Diamond, Eye, EyeOff, Frame, Group, Hash, Image as ImageIcon, LayoutGrid, Lock, Minus, PenTool, Search, Square, Star, StickyNote, Type, Unlock, Workflow, X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { BoardLive } from "@/pages/boards/engine/board-live";
import { graphOf, useLiveVersion, type Node } from "./design-utils";

const ICONS: Record<string, typeof Square> = {
    FRAME: Frame, SECTION: LayoutGrid, GROUP: Group, COMPONENT: Component, COMPONENT_SET: Component, INSTANCE: Diamond, RECTANGLE: Square, ELLIPSE: Circle,
    LINE: Minus, VECTOR: PenTool, BOOLEAN_OPERATION: PenTool, STAR: Star, POLYGON: Star, TEXT: Type, STICKY: StickyNote, CONNECTOR: Workflow, SHAPE_WITH_TEXT: Square,
};

type Drop = { id: string; where: "before" | "after" | "inside" } | null;

/**
 * Layers panel (21 §7 "Layers and inspector"): the tree of the page on show, with select (Shift/Ctrl adds), rename
 * (double-click), hide, lock, search and drag to reorder or move into a frame. Every change is one undo step.
 * @perm read for everyone on the board; changes need the EDITOR role (the engine refuses them read-only)
 */
export function LayersPanel({ live, canEdit }: { live: BoardLive; canEdit: boolean }) {
    useLiveVersion(live);
    const g = graphOf(live);
    const pageId = (live.editor.state as unknown as { currentPageId: string }).currentPageId;
    const selected = new Set(live.selectedIds());
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    const [renaming, setRenaming] = useState<string | null>(null);
    const [q, setQ] = useState("");
    const [drag, setDrag] = useState<string | null>(null);
    const [drop, setDrop] = useState<Drop>(null);
    const ed = live.editor as unknown as {
        renameNode(id: string, name: string): void; toggleNodeVisibility(id: string): void; toggleNodeLock(id: string): void;
        reorderChildWithUndo(id: string, parent: string, index: number): void;
    };

    // Search shows matching layers flat with their path.
    const matches = useMemo(() => {
        const term = q.trim().toLowerCase();
        if (!term) return null;
        const out: { node: Node; path: string }[] = [];
        const walk = (id: string, path: string[]) => {
            for (const n of g.getChildren(id)) {
                if (n.internalOnly) continue;
                if (n.name.toLowerCase().includes(term) || (n.type === "TEXT" && n.text?.toLowerCase().includes(term))) out.push({ node: n, path: path.join(" / ") });
                walk(n.id, [...path, n.name]);
            }
        };
        walk(pageId, []);
        return out.slice(0, 200);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q, pageId, live.editor.graph, selected.size]);

    const click = (n: Node, e: React.MouseEvent) => live.select([n.id], e.shiftKey || e.metaKey || e.ctrlKey);
    const doDrop = (target: Node) => {
        if (!drag || !drop || drag === target.id) return;
        if (drop.where === "inside") ed.reorderChildWithUndo(drag, target.id, 0);
        else {
            const parent = target.parentId ?? pageId;
            // Layers list top-most first; the scene keeps children bottom-most first.
            const kids = g.getNode(parent)?.childIds ?? [];
            const idx = kids.indexOf(target.id);
            ed.reorderChildWithUndo(drag, parent, drop.where === "before" ? idx + 1 : idx);
        }
        setDrag(null);
        setDrop(null);
    };

    const row = (n: Node, depth: number) => {
        const Icon = ICONS[n.type] ?? Hash;
        const kids = n.childIds.filter((id) => !g.getNode(id)?.internalOnly);
        const hasKids = kids.length > 0 && n.type !== "INSTANCE" && n.type !== "STICKY" && n.type !== "SHAPE_WITH_TEXT";
        const open = hasKids && !collapsed.has(n.id);
        const isSel = selected.has(n.id);
        const component = n.type === "COMPONENT" || n.type === "COMPONENT_SET" || n.type === "INSTANCE";
        return (
            <div key={n.id}>
                <div
                    role="treeitem" aria-selected={isSel} aria-expanded={hasKids ? open : undefined} aria-level={depth + 1}
                    draggable={canEdit && renaming !== n.id}
                    onDragStart={(e) => { setDrag(n.id); e.dataTransfer.effectAllowed = "move"; }}
                    onDragEnd={() => { setDrag(null); setDrop(null); }}
                    onDragOver={(e) => {
                        if (!drag || drag === n.id) return;
                        e.preventDefault();
                        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                        const y = (e.clientY - r.top) / r.height;
                        setDrop({ id: n.id, where: hasKids || n.type === "FRAME" || n.type === "SECTION" ? (y < 0.25 ? "before" : y > 0.75 ? "after" : "inside") : y < 0.5 ? "before" : "after" });
                    }}
                    onDrop={(e) => { e.preventDefault(); doDrop(n); }}
                    onClick={(e) => click(n, e)}
                    onDoubleClick={() => canEdit && setRenaming(n.id)}
                    className={cn(
                        "group relative flex h-7 cursor-default items-center gap-1 pr-1 text-xs",
                        isSel ? "bg-primary/15 text-foreground" : "hover:bg-accent",
                        !n.visible && "text-muted-foreground",
                        drop?.id === n.id && drop.where === "inside" && "ring-1 ring-inset ring-primary",
                    )}
                    style={{ paddingLeft: 4 + depth * 12 }}
                >
                    {drop?.id === n.id && drop.where !== "inside" && <span className={cn("pointer-events-none absolute inset-x-0 h-0.5 bg-primary", drop.where === "before" ? "top-0" : "bottom-0")} />}
                    <button type="button" className={cn("flex size-4 shrink-0 items-center justify-center text-muted-foreground", !hasKids && "invisible")} aria-label={open ? "Collapse" : "Expand"}
                        onClick={(e) => { e.stopPropagation(); setCollapsed((s) => { const c = new Set(s); if (c.has(n.id)) c.delete(n.id); else c.add(n.id); return c; }); }}>
                        {open ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                    </button>
                    <Icon className={cn("size-3.5 shrink-0", component ? "text-[color:var(--chart-5)]" : "text-muted-foreground")} />
                    {renaming === n.id ? (
                        <input autoFocus defaultValue={n.name} className="h-5 min-w-0 flex-1 rounded border bg-background px-1 outline-none" aria-label="Layer name"
                            onClick={(e) => e.stopPropagation()}
                            onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== n.name) ed.renameNode(n.id, v); setRenaming(null); }}
                            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming(null); e.stopPropagation(); }} />
                    ) : <span className={cn("min-w-0 flex-1 truncate", component && "text-[color:var(--chart-5)]")}>{n.name || n.type.toLowerCase()}</span>}
                    {canEdit && (
                        <span className={cn("flex shrink-0 items-center gap-0.5", !(n.locked || !n.visible) && "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100")}>
                            <button type="button" className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground" aria-label={n.locked ? "Unlock" : "Lock"} onClick={(e) => { e.stopPropagation(); ed.toggleNodeLock(n.id); }}>
                                {n.locked ? <Lock className="size-3" /> : <Unlock className="size-3" />}
                            </button>
                            <button type="button" className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground" aria-label={n.visible ? "Hide" : "Show"} onClick={(e) => { e.stopPropagation(); ed.toggleNodeVisibility(n.id); }}>
                                {n.visible ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
                            </button>
                        </span>
                    )}
                </div>
                {open && [...kids].reverse().map((id) => { const c = g.getNode(id); return c ? row(c, depth + 1) : null; })}
            </div>
        );
    };

    const top = (g.getNode(pageId)?.childIds ?? []).map((id) => g.getNode(id)).filter((n): n is Node => !!n && !n.internalOnly).reverse();
    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="border-b p-2">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find layers" className="h-7 pl-7 pr-7 text-xs" aria-label="Find layers" />
                    {q && <button type="button" className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground" onClick={() => setQ("")} aria-label="Clear search"><X className="size-3.5" /></button>}
                </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto py-1" role="tree" aria-label="Layers">
                {matches ? (
                    matches.length === 0 ? <p className="p-3 text-xs text-muted-foreground">No layers match.</p> : matches.map(({ node, path }) => {
                        const Icon = ICONS[node.type] ?? (node.type === "TEXT" ? Type : ImageIcon);
                        return (
                            <button key={node.id} type="button" onClick={(e) => { click(node, e); live.selectNode(node.id); }} className={cn("flex w-full items-center gap-1.5 px-2 py-1 text-left text-xs hover:bg-accent", selected.has(node.id) && "bg-primary/15")}>
                                <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                                <span className="min-w-0 flex-1"><span className="block truncate">{node.name}</span>{path && <span className="block truncate text-[10px] text-muted-foreground">{path}</span>}</span>
                            </button>
                        );
                    })
                ) : top.length === 0 ? <p className="p-3 text-xs text-muted-foreground">This page is empty.</p> : top.map((n) => row(n, 0))}
            </div>
        </div>
    );
}
