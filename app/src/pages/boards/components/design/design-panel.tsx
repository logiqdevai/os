import { useEffect, useState } from "react";
import {
    AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround,
    ArrowDown, ArrowRight, Combine, Component, CornerUpLeft, Diamond, Eye, EyeOff, Frame, Group, LayoutGrid, Link2Off, Minus, Rows3, SquareDashed, Unlink, WrapText,
} from "lucide-react";
import { axisSizing, axisSizingUpdates, layoutSizingOptions } from "@open-pencil/scene-graph/layout";
import type { SceneGraph } from "@open-pencil/scene-graph";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
    BoardBlendModeOptions, BoardConstraintOptions, BoardFramePresetOptions, BoardLayoutSizingOptions,
} from "@/config/constants/dropdowns/boards/boards-design.options";
import type { BoardLive } from "@/pages/boards/engine/board-live";
import { common, graphOf, isFrameLike, recordEdit, rgbToHex, selectedNodes, updateNodes, useLiveVersion, type Node, type Rgba } from "./design-utils";
import { ColorField, IconAction, IconGroup, NumberField, Section, TextField } from "./fields";
import { EffectsSection, ExportSection, FillSection, StrokeSection, TextSection } from "./paint-sections";

type Ed = {
    alignNodes(ids: string[], axis: "horizontal" | "vertical", align: "min" | "center" | "max"): void;
    distributeNodes(ids: string[], axis: "horizontal" | "vertical"): void;
    canDistributeNodes(ids: string[]): boolean;
    groupSelected(): string[]; ungroupSelected(): string[]; frameSelection(): string[]; wrapInAutoLayout(): string | null;
    booleanOperationSelected(op: "UNION" | "SUBTRACT" | "INTERSECT" | "EXCLUDE"): string | null; flattenSelected(): string | null;
    createComponentFromSelection(): void; createComponentSetFromComponents(): void; detachInstance(): void; goToMainComponent(): Promise<void>;
    setLayoutMode(id: string, mode: "NONE" | "HORIZONTAL" | "VERTICAL" | "GRID"): void;
    setLayoutPositioning(ids: string[], p: "AUTO" | "ABSOLUTE"): void;
    rotateNodes(ids: string[], deg: number): void; flipNodes(ids: string[], axis: "horizontal" | "vertical"): void;
    setPageColor(c: Rgba): void;
    getInstanceComponentPropertyDefinitions(id: string): { id: string; name: string; type: string; variantOptions?: string[] }[];
    getInstanceComponentPropertyValue(id: string, def: unknown): string;
    setInstanceComponentProperty(id: string, propId: string, value: string): void;
    switchInstanceVariant(id: string, prop: string, value: string): unknown;
    getComponentSetPropertyDefs(id: string): { id: string; name: string; type: string; variantOptions?: string[] }[];
    addVariant(id: string): string | undefined;
    addPropertyDefinition(setId: string, name: string, type?: string, defaultValue?: string): string | undefined;
};

/**
 * Design inspector (21 §7, Figma's right panel): alignment, position and size, frame presets, constraints, auto layout
 * (direction, wrap, gap, padding, alignment, hug / fill / fixed), corner radius, opacity, blend, fills, strokes, effects,
 * text (font family, weight, size, line height, letter spacing, alignment, case, decoration), shared styles, component
 * actions (create component, combine as variants, instance properties, detach, go to main) and export. Every change is
 * one undo step and reaches everyone on the board live. With nothing selected it shows the page settings and styles.
 * @perm read for everyone; changes need EDITOR (fields are disabled read-only)
 */
export function DesignPanel({ live, canEdit, onOpenVariables }: { live: BoardLive; canEdit: boolean; onOpenVariables: () => void }) {
    useLiveVersion(live);
    const nodes = selectedNodes(live);
    const ed = live.editor as unknown as Ed;
    const ids = nodes.map((n) => n.id);
    if (!nodes.length) return <PageSection live={live} canEdit={canEdit} onOpenVariables={onOpenVariables} />;
    const g = graphOf(live);
    const one = nodes.length === 1 ? nodes[0] : null;
    const set = (changes: Partial<Node> | ((n: Node) => Partial<Node>), label?: string) => updateNodes(live, ids, changes, label);
    const parent = one?.parentId ? g.getNode(one.parentId) : null;
    const inAutoLayout = !!parent && parent.layoutMode !== "NONE" && parent.type !== "CANVAS";
    const frames = nodes.filter(isFrameLike);
    const allText = nodes.every((n) => n.type === "TEXT");

    return (
        <fieldset disabled={!canEdit} className="min-w-0 disabled:opacity-90">
            <SelectionHeader live={live} nodes={nodes} ed={ed} canEdit={canEdit} />
            {nodes.length > 1 && (
                <Section title="Align">
                    <div className="flex flex-wrap gap-0.5">
                        <IconAction label="Align left" onClick={() => ed.alignNodes(ids, "horizontal", "min")}><AlignStartVertical /></IconAction>
                        <IconAction label="Align horizontal centers" onClick={() => ed.alignNodes(ids, "horizontal", "center")}><AlignCenterVertical /></IconAction>
                        <IconAction label="Align right" onClick={() => ed.alignNodes(ids, "horizontal", "max")}><AlignEndVertical /></IconAction>
                        <IconAction label="Align top" onClick={() => ed.alignNodes(ids, "vertical", "min")}><AlignStartHorizontal /></IconAction>
                        <IconAction label="Align vertical centers" onClick={() => ed.alignNodes(ids, "vertical", "center")}><AlignCenterHorizontal /></IconAction>
                        <IconAction label="Align bottom" onClick={() => ed.alignNodes(ids, "vertical", "max")}><AlignEndHorizontal /></IconAction>
                        <IconAction label="Distribute horizontally" disabled={!ed.canDistributeNodes(ids)} onClick={() => ed.distributeNodes(ids, "horizontal")}><AlignHorizontalSpaceAround /></IconAction>
                        <IconAction label="Distribute vertically" disabled={!ed.canDistributeNodes(ids)} onClick={() => ed.distributeNodes(ids, "vertical")}><AlignVerticalSpaceAround /></IconAction>
                    </div>
                </Section>
            )}
            {one && (one.type === "INSTANCE" || one.type === "COMPONENT_SET" || one.type === "COMPONENT") && <ComponentSection live={live} node={one} ed={ed} />}
            <Section title={frames.length === nodes.length && one ? "Frame" : "Layout"}>
                {one && isFrameLike(one) && (
                    <Select value="" onValueChange={(v) => { const p = BoardFramePresetOptions.find((o) => o.id === v); if (p) set({ width: p.width, height: p.height }, "Resize frame"); }}>
                        <SelectTrigger className="h-7 text-xs" aria-label="Frame size preset"><SelectValue placeholder="Size preset…" /></SelectTrigger>
                        <SelectContent>{BoardFramePresetOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label} <span className="text-muted-foreground">{o.width}×{o.height}</span></SelectItem>)}</SelectContent>
                    </Select>
                )}
                <div className="grid grid-cols-2 gap-1.5">
                    <NumberField label="X" value={common(nodes, (n) => n.x)} onCommit={(v) => set({ x: v }, "Move")} />
                    <NumberField label="Y" value={common(nodes, (n) => n.y)} onCommit={(v) => set({ y: v }, "Move")} />
                    <NumberField label="W" value={common(nodes, (n) => n.width)} min={0.01} onCommit={(v) => set({ width: v }, "Resize")} />
                    <NumberField label="H" value={common(nodes, (n) => n.height)} min={0.01} onCommit={(v) => set({ height: v }, "Resize")} />
                    <NumberField label="↻" title="Rotation" suffix="°" value={common(nodes, (n) => n.rotation)} onCommit={(v) => set({ rotation: v }, "Rotate")} />
                    <div className="flex gap-0.5">
                        <IconAction label="Flip horizontal" onClick={() => ed.flipNodes(ids, "horizontal")}><ArrowRight /></IconAction>
                        <IconAction label="Flip vertical" onClick={() => ed.flipNodes(ids, "vertical")}><ArrowDown /></IconAction>
                    </div>
                </div>
                {one && <SizingRow live={live} node={one} inAutoLayout={inAutoLayout} />}
                {one && inAutoLayout && (
                    <label className="flex items-center gap-2 text-xs">
                        <Checkbox checked={one.layoutPositioning === "ABSOLUTE"} onCheckedChange={(v) => ed.setLayoutPositioning(ids, v ? "ABSOLUTE" : "AUTO")} />Ignore auto layout (absolute position)
                    </label>
                )}
                {one && parent && parent.type !== "CANVAS" && (!inAutoLayout || one.layoutPositioning === "ABSOLUTE") && (
                    <div className="grid grid-cols-2 gap-1.5">
                        <ConstraintSelect label="Horizontal constraint" value={one.horizontalConstraint} onChange={(v) => set({ horizontalConstraint: v } as Partial<Node>, "Constraints")} horizontal />
                        <ConstraintSelect label="Vertical constraint" value={one.verticalConstraint} onChange={(v) => set({ verticalConstraint: v } as Partial<Node>, "Constraints")} />
                    </div>
                )}
                {frames.length === nodes.length && (
                    <label className="flex items-center gap-2 text-xs">
                        <Checkbox checked={common(nodes, (n) => n.clipsContent) === true} onCheckedChange={(v) => set({ clipsContent: !!v }, "Clip content")} />Clip content
                    </label>
                )}
            </Section>
            {frames.length === nodes.length && one && <AutoLayoutSection live={live} node={one} ed={ed} />}
            <Section title="Appearance">
                <div className="grid grid-cols-2 gap-1.5">
                    <NumberField label="Opacity" value={common(nodes, (n) => Math.round(n.opacity * 100))} min={0} max={100} suffix="%" decimals={0} onCommit={(v) => set({ opacity: v / 100 }, "Opacity")} />
                    {!allText && <NumberField label="Radius" value={common(nodes, (n) => n.cornerRadius)} min={0} onCommit={(v) => set({ cornerRadius: v, topLeftRadius: v, topRightRadius: v, bottomRightRadius: v, bottomLeftRadius: v, independentCorners: false } as Partial<Node>, "Corner radius")} />}
                </div>
                {!allText && one && (
                    <details className="group text-xs">
                        <summary className="cursor-pointer select-none text-muted-foreground">Individual corners</summary>
                        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                            {(["topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius"] as const).map((k) => (
                                <NumberField key={k} label={k === "topLeftRadius" ? "┌" : k === "topRightRadius" ? "┐" : k === "bottomLeftRadius" ? "└" : "┘"} title={k} value={one[k]} min={0} onCommit={(v) => set({ [k]: v, independentCorners: true } as Partial<Node>, "Corner radius")} />
                            ))}
                        </div>
                    </details>
                )}
                <Select value={String(common(nodes, (n) => n.blendMode) ?? "NORMAL")} onValueChange={(v) => set({ blendMode: v } as Partial<Node>, "Blend mode")}>
                    <SelectTrigger className="h-7 text-xs" aria-label="Blend mode"><SelectValue placeholder="Mixed" /></SelectTrigger>
                    <SelectContent>{BoardBlendModeOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <div className="flex gap-1">
                    <Button variant="outline" size="sm" className="h-7 flex-1 text-xs" onClick={() => set((n) => ({ visible: !n.visible }), "Visibility")}>
                        {common(nodes, (n) => n.visible) === false ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}{common(nodes, (n) => n.visible) === false ? "Show" : "Hide"}
                    </Button>
                </div>
            </Section>
            {(allText || nodes.some((n) => n.type === "TEXT")) && <TextSection live={live} nodes={nodes.filter((n) => n.type === "TEXT")} />}
            <FillSection live={live} nodes={nodes} />
            <StrokeSection live={live} nodes={nodes} />
            <EffectsSection live={live} nodes={nodes} />
            <ExportSection live={live} nodes={nodes} />
        </fieldset>
    );
}

function SelectionHeader({ live, nodes, ed, canEdit }: { live: BoardLive; nodes: Node[]; ed: Ed; canEdit: boolean }) {
    const one = nodes.length === 1 ? nodes[0] : null;
    const components = nodes.filter((n) => n.type === "COMPONENT");
    const shapes = nodes.filter((n) => ["RECTANGLE", "ELLIPSE", "VECTOR", "STAR", "POLYGON", "BOOLEAN_OPERATION", "LINE", "TEXT"].includes(n.type));
    return (
        <div className="border-b px-3 py-2">
            <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-xs font-semibold">{one ? (one.name || one.type) : `${nodes.length} layers`}</span>
                <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">{one ? one.type.replace(/_/g, " ").toLowerCase() : "mixed"}</span>
            </div>
            {one && canEdit && <TextField label="Layer name" value={one.name} onCommit={(v) => v.trim() && updateNodes(live, [one.id], { name: v.trim() }, "Rename")} className="mt-1.5" />}
            {canEdit && (
                <div className="mt-1.5 flex flex-wrap gap-0.5">
                    <IconAction label="Group (Ctrl+G)" onClick={() => ed.groupSelected()}><Group /></IconAction>
                    {nodes.some((n) => n.type === "GROUP") && <IconAction label="Ungroup (Ctrl+Shift+G)" onClick={() => ed.ungroupSelected()}><Unlink /></IconAction>}
                    <IconAction label="Frame selection (Ctrl+Alt+G)" onClick={() => ed.frameSelection()}><Frame /></IconAction>
                    <IconAction label="Add auto layout (Shift+A)" onClick={() => ed.wrapInAutoLayout()}><Rows3 /></IconAction>
                    {!nodes.some((n) => n.type === "COMPONENT" || n.type === "INSTANCE" || n.type === "COMPONENT_SET") && <IconAction label="Create component (Ctrl+Alt+K)" onClick={() => ed.createComponentFromSelection()}><Component /></IconAction>}
                    {components.length > 1 && components.length === nodes.length && <IconAction label="Combine as variants" onClick={() => ed.createComponentSetFromComponents()}><LayoutGrid /></IconAction>}
                    {shapes.length >= 2 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-7 [&_svg]:size-3.5" aria-label="Boolean operations"><Combine /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                                <DropdownMenuItem onClick={() => ed.booleanOperationSelected("UNION")}>Union</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => ed.booleanOperationSelected("SUBTRACT")}>Subtract</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => ed.booleanOperationSelected("INTERSECT")}>Intersect</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => ed.booleanOperationSelected("EXCLUDE")}>Exclude</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => ed.flattenSelected()}>Flatten</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                    {one?.type === "INSTANCE" && (
                        <>
                            <IconAction label="Go to main component" onClick={() => void ed.goToMainComponent()}><CornerUpLeft /></IconAction>
                            <IconAction label="Detach instance (Ctrl+Alt+B)" onClick={() => ed.detachInstance()}><Link2Off /></IconAction>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

function ComponentSection({ live, node, ed }: { live: BoardLive; node: Node; ed: Ed }) {
    const [newProp, setNewProp] = useState("");
    if (node.type === "INSTANCE") {
        const defs = ed.getInstanceComponentPropertyDefinitions(node.id);
        const main = graphOf(live).getMainComponent(node.id);
        return (
            <Section title="Instance">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Diamond className="size-3.5 text-[color:var(--chart-5)]" />{main?.name ?? "Main component"}</div>
                {defs.length === 0 && <p className="text-xs text-muted-foreground">This component has no properties.</p>}
                {defs.map((d) => {
                    const value = ed.getInstanceComponentPropertyValue(node.id, d);
                    if (d.type === "VARIANT") {
                        return (
                            <div key={d.id} className="grid grid-cols-[5rem_1fr] items-center gap-2 text-xs">
                                <span className="truncate text-muted-foreground">{d.name}</span>
                                <Select value={value} onValueChange={(v) => ed.switchInstanceVariant(node.id, d.name, v)}>
                                    <SelectTrigger className="h-7 text-xs" aria-label={d.name}><SelectValue /></SelectTrigger>
                                    <SelectContent>{(d.variantOptions ?? []).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        );
                    }
                    if (d.type === "BOOLEAN") {
                        return <label key={d.id} className="flex items-center gap-2 text-xs"><Checkbox checked={value === "true"} onCheckedChange={(v) => ed.setInstanceComponentProperty(node.id, d.id, v ? "true" : "false")} />{d.name}</label>;
                    }
                    if (d.type === "TEXT") {
                        return <div key={d.id} className="grid grid-cols-[5rem_1fr] items-center gap-2 text-xs"><span className="truncate text-muted-foreground">{d.name}</span><TextField label={d.name} value={value} onCommit={(v) => ed.setInstanceComponentProperty(node.id, d.id, v)} /></div>;
                    }
                    return null;
                })}
            </Section>
        );
    }
    const setId = node.type === "COMPONENT_SET" ? node.id : node.parentId && graphOf(live).getNode(node.parentId)?.type === "COMPONENT_SET" ? node.parentId : null;
    const defs = setId ? ed.getComponentSetPropertyDefs(setId) : [];
    return (
        <Section title={setId ? "Variants" : "Component"}>
            {setId ? (
                <>
                    {defs.map((d) => <div key={d.id} className="flex items-center justify-between text-xs"><span>{d.name}</span><span className="truncate text-muted-foreground">{(d.variantOptions ?? []).join(", ")}</span></div>)}
                    <div className="flex gap-1">
                        <TextField label="New property" value={newProp} onCommit={setNewProp} placeholder="New property (e.g. State)" />
                        <Button size="sm" variant="outline" className="h-7 text-xs" disabled={!newProp.trim()} onClick={() => { recordEdit(live, "Add property", () => ed.addPropertyDefinition(setId, newProp.trim(), "VARIANT", "Default")); setNewProp(""); }}>Add</Button>
                    </div>
                    <Button size="sm" variant="outline" className="h-7 w-full text-xs" onClick={() => ed.addVariant(node.type === "COMPONENT_SET" ? (node.childIds[0] ?? node.id) : node.id)}><SquareDashed className="size-3.5" />Add variant</Button>
                </>
            ) : (
                <>
                    <p className="text-xs text-muted-foreground">Instances follow this component. Select two or more components and combine them as variants.</p>
                    <TextField label="Component description" value={node.symbolDescription ?? ""} placeholder="Description" onCommit={(v) => updateNodes(live, [node.id], { symbolDescription: v } as Partial<Node>, "Describe component")} />
                </>
            )}
        </Section>
    );
}

function SizingRow({ live, node, inAutoLayout }: { live: BoardLive; node: Node; inAutoLayout: boolean }) {
    const g = live.editor.graph as unknown as SceneGraph;
    const options = layoutSizingOptions(g, node as never) as string[];
    if (!(inAutoLayout || (isFrameLike(node) && node.layoutMode !== "NONE")) || options.length < 2) return null;
    const setAxis = (axis: "HORIZONTAL" | "VERTICAL", v: string) => updateNodes(live, [node.id], axisSizingUpdates(g, node as never, axis, v as never) as Partial<Node>, `Set ${axis === "HORIZONTAL" ? "width" : "height"} sizing`);
    return (
        <div className="grid grid-cols-2 gap-1.5">
            {(["HORIZONTAL", "VERTICAL"] as const).map((axis) => (
                <Select key={axis} value={String(axisSizing(g, node as never, axis))} onValueChange={(v) => setAxis(axis, v)}>
                    <SelectTrigger className="h-7 text-xs" aria-label={axis === "HORIZONTAL" ? "Width sizing" : "Height sizing"}><span className="mr-1 text-muted-foreground">{axis === "HORIZONTAL" ? "W" : "H"}</span><SelectValue /></SelectTrigger>
                    <SelectContent>{BoardLayoutSizingOptions.filter((o) => options.includes(o.id)).map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            ))}
        </div>
    );
}

function ConstraintSelect({ label, value, onChange, horizontal }: { label: string; value: string; onChange: (v: string) => void; horizontal?: boolean }) {
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger className="h-7 text-xs" aria-label={label}><SelectValue /></SelectTrigger>
            <SelectContent>{BoardConstraintOptions.map((o) => <SelectItem key={o.id} value={o.id}>{horizontal ? o.horizontal : o.vertical}</SelectItem>)}</SelectContent>
        </Select>
    );
}

function AutoLayoutSection({ live, node, ed }: { live: BoardLive; node: Node; ed: Ed }) {
    const on = node.layoutMode !== "NONE";
    const set = (c: Partial<Node>, label = "Auto layout") => updateNodes(live, [node.id], c, label);
    const [independent, setIndependent] = useState(node.paddingLeft !== node.paddingRight || node.paddingTop !== node.paddingBottom);
    useEffect(() => setIndependent(node.paddingLeft !== node.paddingRight || node.paddingTop !== node.paddingBottom), [node.id]); // eslint-disable-line react-hooks/exhaustive-deps
    const alignCell = (p: "MIN" | "CENTER" | "MAX", c: "MIN" | "CENTER" | "MAX") => {
        const horizontal = node.layoutMode === "HORIZONTAL";
        const active = (node.primaryAxisAlign === p || node.primaryAxisAlign === "SPACE_BETWEEN") && node.counterAxisAlign === c;
        return (
            <button key={`${p}${c}`} type="button" aria-label={`Align ${horizontal ? `${c} ${p}` : `${p} ${c}`}`} aria-pressed={active} onClick={() => set({ primaryAxisAlign: node.primaryAxisAlign === "SPACE_BETWEEN" ? "SPACE_BETWEEN" : p, counterAxisAlign: c } as Partial<Node>, "Align children")}
                className={cn("flex size-5 items-center justify-center rounded-sm", active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-background")}>
                <span className={cn("block rounded-full bg-current", active ? "size-1.5" : "size-1")} />
            </button>
        );
    };
    const grid: ["MIN" | "CENTER" | "MAX", "MIN" | "CENTER" | "MAX"][] = [];
    for (const row of ["MIN", "CENTER", "MAX"] as const) for (const col of ["MIN", "CENTER", "MAX"] as const) grid.push(node.layoutMode === "HORIZONTAL" ? [col, row] : [row, col]);
    return (
        <Section title="Auto layout" onAdd={on ? undefined : () => ed.setLayoutMode(node.id, "VERTICAL")} addLabel="Add auto layout"
            action={on ? <IconAction label="Remove auto layout" onClick={() => ed.setLayoutMode(node.id, "NONE")}><Minus /></IconAction> : undefined} empty={!on}>
            <div className="flex items-center gap-1.5">
                <IconGroup label="Direction" value={node.layoutMode as "HORIZONTAL" | "VERTICAL" | "GRID"} onChange={(v) => ed.setLayoutMode(node.id, v)} options={[
                    { id: "VERTICAL", icon: <ArrowDown />, label: "Vertical" },
                    { id: "HORIZONTAL", icon: <ArrowRight />, label: "Horizontal" },
                    { id: "GRID", icon: <LayoutGrid />, label: "Grid" },
                ]} />
                {node.layoutMode === "HORIZONTAL" && <IconAction label="Wrap" active={node.layoutWrap === "WRAP"} onClick={() => set({ layoutWrap: node.layoutWrap === "WRAP" ? "NO_WRAP" : "WRAP" } as Partial<Node>, "Wrap")}><WrapText /></IconAction>}
            </div>
            {node.layoutMode === "GRID" ? (
                <div className="grid grid-cols-2 gap-1.5">
                    <NumberField label="Cols" value={node.gridTemplateColumns?.length ?? 0} min={1} max={24} decimals={0} onCommit={(v) => set({ gridTemplateColumns: Array.from({ length: v }, () => ({ sizing: "FR", value: 1 })) } as never, "Grid columns")} />
                    <NumberField label="Rows" value={node.gridTemplateRows?.length ?? 0} min={1} max={24} decimals={0} onCommit={(v) => set({ gridTemplateRows: Array.from({ length: v }, () => ({ sizing: "AUTO", value: 1 })) } as never, "Grid rows")} />
                    <NumberField label="Col gap" value={node.gridColumnGap} min={0} onCommit={(v) => set({ gridColumnGap: v } as Partial<Node>, "Grid gap")} />
                    <NumberField label="Row gap" value={node.gridRowGap} min={0} onCommit={(v) => set({ gridRowGap: v } as Partial<Node>, "Grid gap")} />
                </div>
            ) : (
                <div className="flex items-start gap-2">
                    <div className="grid grid-cols-3 gap-0.5 rounded-md bg-muted/60 p-1" role="group" aria-label="Alignment">{grid.map(([p, c]) => alignCell(p, c))}</div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                        <NumberField label="Gap" value={node.primaryAxisAlign === "SPACE_BETWEEN" ? null : node.itemSpacing} min={0} onCommit={(v) => set({ itemSpacing: v, primaryAxisAlign: node.primaryAxisAlign === "SPACE_BETWEEN" ? "MIN" : node.primaryAxisAlign } as Partial<Node>, "Gap")} />
                        <label className="flex items-center gap-2 text-xs"><Checkbox checked={node.primaryAxisAlign === "SPACE_BETWEEN"} onCheckedChange={(v) => set({ primaryAxisAlign: v ? "SPACE_BETWEEN" : "MIN" } as Partial<Node>, "Gap")} />Auto gap (space between)</label>
                        {node.layoutWrap === "WRAP" && <NumberField label="Row gap" value={node.counterAxisSpacing ?? node.itemSpacing} min={0} onCommit={(v) => set({ counterAxisSpacing: v } as Partial<Node>, "Row gap")} />}
                    </div>
                </div>
            )}
            {independent ? (
                <div className="grid grid-cols-2 gap-1.5">
                    <NumberField label="Top" value={node.paddingTop} min={0} onCommit={(v) => set({ paddingTop: v }, "Padding")} />
                    <NumberField label="Right" value={node.paddingRight} min={0} onCommit={(v) => set({ paddingRight: v }, "Padding")} />
                    <NumberField label="Bottom" value={node.paddingBottom} min={0} onCommit={(v) => set({ paddingBottom: v }, "Padding")} />
                    <NumberField label="Left" value={node.paddingLeft} min={0} onCommit={(v) => set({ paddingLeft: v }, "Padding")} />
                </div>
            ) : (
                <div className="grid grid-cols-2 gap-1.5">
                    <NumberField label="↔ Pad" title="Horizontal padding" value={node.paddingLeft} min={0} onCommit={(v) => set({ paddingLeft: v, paddingRight: v }, "Padding")} />
                    <NumberField label="↕ Pad" title="Vertical padding" value={node.paddingTop} min={0} onCommit={(v) => set({ paddingTop: v, paddingBottom: v }, "Padding")} />
                </div>
            )}
            <div className="flex items-center gap-2">
                <Checkbox id={`pad-${node.id}`} checked={independent} onCheckedChange={(v) => setIndependent(!!v)} />
                <Label htmlFor={`pad-${node.id}`} className="text-xs font-normal">Padding per side</Label>
            </div>
        </Section>
    );
}

/** Nothing selected: page background, local styles and variables (21 §7). */
function PageSection({ live, canEdit, onOpenVariables }: { live: BoardLive; canEdit: boolean; onOpenVariables: () => void }) {
    const ed = live.editor as unknown as Ed;
    const pageColor = (live.editor.state as unknown as { pageColor?: Rgba }).pageColor ?? { r: 0.96, g: 0.96, b: 0.96, a: 1 };
    return (
        <fieldset disabled={!canEdit} className="min-w-0">
            <Section title="Page">
                <ColorField label="Page background" color={pageColor} onChange={(c) => ed.setPageColor(c)} />
                <p className="text-[11px] text-muted-foreground">Background {rgbToHex(pageColor)}. Select a layer to edit it.</p>
            </Section>
            <StylesOverview live={live} />
            <Section title="Variables">
                <p className="text-xs text-muted-foreground">Colors, numbers, strings and booleans in collections with modes (Light / Dark, brands). Bind them to fills, sizes and text.</p>
                <Button variant="outline" size="sm" className="h-7 w-full text-xs" onClick={onOpenVariables}>Open local variables</Button>
            </Section>
        </fieldset>
    );
}

function StylesOverview({ live }: { live: BoardLive }) {
    // Lazily imported list to keep this panel's first render light.
    const [lists, setLists] = useState<{ fill: { id: string; name: string }[]; text: { id: string; name: string }[]; effect: { id: string; name: string }[] } | null>(null);
    useLiveVersion(live);
    useEffect(() => {
        void import("./styles").then((m) => setLists({ fill: m.listStyles(live, "fill"), text: m.listStyles(live, "text"), effect: m.listStyles(live, "effect") }));
    });
    const total = lists ? lists.fill.length + lists.text.length + lists.effect.length : 0;
    return (
        <Section title="Local styles">
            {!lists ? null : total === 0 ? <p className="text-xs text-muted-foreground">No styles yet. Select a layer and use “Create style” in its Fill, Text or Effects section.</p> : (
                <div className="space-y-2 text-xs">
                    {(["fill", "text", "effect"] as const).filter((k) => lists[k].length).map((k) => (
                        <div key={k}>
                            <div className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">{k === "fill" ? "Color" : k === "text" ? "Text" : "Effect"} styles</div>
                            {lists[k].map((s) => <div key={s.id} className="truncate py-0.5">{s.name || "Untitled style"}</div>)}
                        </div>
                    ))}
                </div>
            )}
        </Section>
    );
}
