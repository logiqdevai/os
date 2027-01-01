import { useEffect, useMemo, useState } from "react";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, ArrowDownToLine, ArrowUpToLine, Braces, Download, Eye, EyeOff, Italic, Loader2, Minus, MoveVertical, Palette, Strikethrough, Underline, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
    BoardEffectTypeOptions, BoardExportFormatOptions, BoardExportScaleOptions, BoardFillTypeOptions, BoardFontWeightOptions, BoardStrokeAlignOptions, BoardTextAutoResizeOptions, BoardTextCaseOptions,
} from "@/config/constants/dropdowns/boards/boards-design.options";
import type { BoardLive } from "@/pages/boards/engine/board-live";
import { common, cssRgba, recordEdit, updateNodes, type Node, type Rgba } from "./design-utils";
import { ColorField, IconAction, IconGroup, NumberField, Section } from "./fields";
import { applyStyle, createStyleFrom, detachStyle, listStyles, styleNode, styleRef, type StyleKind } from "./styles";

type Fill = Node["fills"][number];
type Stroke = Node["strokes"][number];
type Effect = Node["effects"][number];
type Variable = { id: string; name: string; resolvedType: string; collectionId: string };
type VarEd = {
    getVariablesByType(t: "COLOR" | "FLOAT" | "STRING" | "BOOLEAN"): Variable[];
    resolveColorVariable(id: string): Rgba | undefined;
    bindVariable(id: string, path: string, variableId: string): void;
    unbindVariable(id: string, path: string): void;
    loadFontsForNodes(ids: string[]): Promise<unknown>;
};

const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };
const solid = (color: Rgba = { r: 0.85, g: 0.85, b: 0.85, a: 1 }): Fill => ({ type: "SOLID", color, opacity: 1, visible: true } as Fill);
const stopsFor = (c: Rgba) => [{ color: c, position: 0 }, { color: { ...c, a: 0 }, position: 1 }];
/** Linear top→bottom gradient transform (the engine's 2×3 matrix shape). */
const GRADIENT_TRANSFORM = { m00: 0, m01: 1, m02: 0, m10: -1, m11: 0, m12: 1 };

/** Style picker (apply a local style, create one from the layer, detach). */
function StylePicker({ live, kind, nodes }: { live: BoardLive; kind: StyleKind; nodes: Node[] }) {
    const styles = listStyles(live, kind);
    const current = common(nodes, (n) => styleRef(n, kind) ?? null);
    const [name, setName] = useState("");
    const ids = nodes.map((n) => n.id);
    const currentName = typeof current === "string" ? styles.find((s) => s.id === current)?.name ?? "Style" : null;
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant={currentName ? "secondary" : "ghost"} size="sm" className="h-6 max-w-[9rem] gap-1 px-1.5 text-[11px]" aria-label={`${kind} styles`}>
                    <Palette className="size-3.5 shrink-0" /><span className="truncate">{currentName ?? "Styles"}</span>
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-0" align="end">
                <Command>
                    <CommandInput placeholder="Find a style" className="h-8 text-xs" />
                    <CommandList className="max-h-56">
                        <CommandEmpty className="py-3 text-center text-xs">No styles yet.</CommandEmpty>
                        <CommandGroup heading={kind === "fill" ? "Color styles" : kind === "text" ? "Text styles" : "Effect styles"}>
                            {styles.map((s) => {
                                const sn = styleNode(live, s.id);
                                return (
                                    <CommandItem key={s.id} value={`${s.name} ${s.id}`} onSelect={() => applyStyle(live, kind, s.id, ids)} className="gap-2 text-xs">
                                        {kind === "fill" && sn?.fills?.[0] && <span className="size-4 shrink-0 rounded border" style={{ backgroundColor: cssRgba(sn.fills[0].color, sn.fills[0].opacity) }} />}
                                        {kind === "text" && sn && <span className="shrink-0 text-[10px] text-muted-foreground">{sn.fontSize}</span>}
                                        <span className="truncate">{s.name || "Untitled"}</span>
                                    </CommandItem>
                                );
                            })}
                        </CommandGroup>
                    </CommandList>
                </Command>
                <div className="space-y-1.5 border-t p-2">
                    <div className="flex gap-1">
                        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New style name (e.g. Brand/Primary)" className="h-7 text-xs" aria-label="New style name" />
                        <Button size="sm" className="h-7 text-xs" disabled={!name.trim() || !nodes[0]} onClick={() => { createStyleFrom(live, kind, nodes[0], name.trim(), ids); setName(""); }}>Create</Button>
                    </div>
                    {currentName && <Button variant="ghost" size="sm" className="h-7 w-full text-xs" onClick={() => detachStyle(live, kind, ids)}><Unlink className="size-3.5" />Detach style</Button>}
                </div>
            </PopoverContent>
        </Popover>
    );
}

/** Color variables to bind a paint to (21 §7 variables); shown inside the color picker. */
function VariablePicker({ live, nodeIds, path }: { live: BoardLive; nodeIds: string[]; path: string }) {
    const ed = live.editor as unknown as VarEd;
    const vars = ed.getVariablesByType("COLOR");
    if (!vars.length) return <p className="text-[11px] text-muted-foreground">No color variables yet (open Local variables with nothing selected).</p>;
    return (
        <div className="max-h-40 space-y-0.5 overflow-y-auto">
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Variables</div>
            {vars.map((v) => {
                const c = ed.resolveColorVariable(v.id);
                return (
                    <button key={v.id} type="button" className="flex w-full items-center gap-2 rounded px-1 py-1 text-left text-xs hover:bg-accent" onClick={() => recordEdit(live, "Bind variable", () => nodeIds.forEach((id) => ed.bindVariable(id, path, v.id)))}>
                        <span className="size-4 shrink-0 rounded border" style={{ backgroundColor: c ? cssRgba(c) : undefined }} />{v.name}
                    </button>
                );
            })}
        </div>
    );
}

function boundName(live: BoardLive, n: Node, path: string) {
    const id = n.boundVariables?.[path];
    if (!id) return null;
    return (live.editor as unknown as { getVariable(id: string): Variable | undefined }).getVariable(id)?.name ?? "Variable";
}

function PaintRow({ live, nodes, list, index, paint, onChange, onRemove }: { live: BoardLive; nodes: Node[]; list: "fills" | "strokes"; index: number; paint: Fill; onChange: (p: Fill) => void; onRemove: () => void }) {
    const path = `${list}/${index}/color`;
    const bound = nodes.length === 1 ? boundName(live, nodes[0], path) : null;
    const isGradient = paint.type.startsWith("GRADIENT");
    return (
        <div className="space-y-1">
            <div className="flex items-center gap-1">
                {bound ? (
                    <div className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md bg-muted/60 px-1.5 text-xs">
                        <Braces className="size-3.5 shrink-0 text-[color:var(--chart-5)]" /><span className="truncate">{bound}</span>
                        <button type="button" className="ml-auto text-muted-foreground hover:text-foreground" aria-label="Detach variable" onClick={() => recordEdit(live, "Detach variable", () => nodes.forEach((n) => (live.editor as unknown as VarEd).unbindVariable(n.id, path)))}><Unlink className="size-3.5" /></button>
                    </div>
                ) : paint.type === "SOLID" || isGradient ? (
                    <ColorField color={isGradient ? (paint.gradientStops?.[0]?.color ?? paint.color) : paint.color} opacity={paint.opacity} label={list === "fills" ? "Fill" : "Stroke"}
                        onChange={(c) => onChange(isGradient ? { ...paint, gradientStops: [{ color: c, position: 0 }, ...(paint.gradientStops ?? stopsFor(c)).slice(1)] } : { ...paint, color: c })}
                        onOpacity={(o) => onChange({ ...paint, opacity: o })}
                        extra={
                            <>
                                <Select value={paint.type} onValueChange={(t) => onChange(t === "SOLID" ? { ...paint, type: "SOLID" as Fill["type"] } : { ...paint, type: t as Fill["type"], gradientStops: paint.gradientStops ?? stopsFor(paint.color), gradientTransform: paint.gradientTransform ?? (GRADIENT_TRANSFORM as never) })}>
                                    <SelectTrigger className="h-7 text-xs" aria-label="Paint type"><SelectValue /></SelectTrigger>
                                    <SelectContent>{BoardFillTypeOptions.filter((o) => o.id !== "IMAGE").map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                                </Select>
                                {isGradient && (
                                    <ColorField label="Gradient end" color={paint.gradientStops?.at(-1)?.color ?? BLACK} onChange={(c) => onChange({ ...paint, gradientStops: [...(paint.gradientStops ?? stopsFor(c)).slice(0, -1), { color: c, position: 1 }] })} />
                                )}
                                <VariablePicker live={live} nodeIds={nodes.map((n) => n.id)} path={path} />
                            </>
                        }
                    />
                ) : (
                    <div className="flex h-7 flex-1 items-center rounded-md bg-muted/60 px-2 text-xs text-muted-foreground">{BoardFillTypeOptions.find((o) => o.id === paint.type)?.label ?? paint.type}</div>
                )}
                <IconAction label={paint.visible ? "Hide" : "Show"} onClick={() => onChange({ ...paint, visible: !paint.visible })}>{paint.visible ? <Eye /> : <EyeOff />}</IconAction>
                <IconAction label="Remove" onClick={onRemove}><Minus /></IconAction>
            </div>
        </div>
    );
}

export function FillSection({ live, nodes }: { live: BoardLive; nodes: Node[] }) {
    const fills = common(nodes, (n) => n.fills);
    const ids = nodes.map((n) => n.id);
    const setFills = (next: Fill[], label = "Change fill") => updateNodes(live, ids, { fills: next, fillStyleId: null } as Partial<Node>, label);
    const list = fills === "mixed" || !fills ? null : fills;
    return (
        <Section title="Fill" onAdd={() => setFills([...(list ?? []), solid()], "Add fill")} action={<StylePicker live={live} kind="fill" nodes={nodes} />}>
            {fills === "mixed" ? <p className="text-xs text-muted-foreground">Mixed fills. <button type="button" className="underline" onClick={() => setFills([solid()])}>Replace all</button></p> : list?.length ? (
                [...list].map((p, i) => ({ p, i })).reverse().map(({ p, i }) => (
                    <PaintRow key={i} live={live} nodes={nodes} list="fills" index={i} paint={p} onChange={(np) => setFills(list.map((x, j) => (j === i ? np : x)))} onRemove={() => setFills(list.filter((_, j) => j !== i), "Remove fill")} />
                ))
            ) : <p className="text-xs text-muted-foreground">No fill.</p>}
        </Section>
    );
}

export function StrokeSection({ live, nodes }: { live: BoardLive; nodes: Node[] }) {
    const strokes = common(nodes, (n) => n.strokes);
    const ids = nodes.map((n) => n.id);
    const setStrokes = (next: Stroke[], label = "Change stroke") => updateNodes(live, ids, { strokes: next, strokeStyleId: null } as Partial<Node>, label);
    const list = strokes === "mixed" || !strokes ? null : strokes;
    const one = nodes[0];
    return (
        <Section title="Stroke" onAdd={() => setStrokes([...(list ?? []), { ...solid(BLACK), weight: 1, align: "INSIDE" } as Stroke], "Add stroke")}>
            {strokes === "mixed" ? <p className="text-xs text-muted-foreground">Mixed strokes.</p> : list?.length ? (
                <>
                    {list.map((s, i) => (
                        <PaintRow key={i} live={live} nodes={nodes} list="strokes" index={i} paint={s} onChange={(np) => setStrokes(list.map((x, j) => (j === i ? { ...x, ...np } as Stroke : x)))} onRemove={() => setStrokes(list.filter((_, j) => j !== i), "Remove stroke")} />
                    ))}
                    <div className="grid grid-cols-2 gap-1.5">
                        <NumberField label="Weight" value={common(nodes, (n) => n.strokeWeight)} min={0} onCommit={(v) => updateNodes(live, ids, (n) => ({ strokeWeight: v, strokes: n.strokes.map((s) => ({ ...s, weight: v })) }) as Partial<Node>, "Stroke weight")} />
                        <Select value={String(common(nodes, (n) => n.strokeAlign) ?? "INSIDE")} onValueChange={(v) => updateNodes(live, ids, (n) => ({ strokeAlign: v, strokes: n.strokes.map((s) => ({ ...s, align: v })) }) as never, "Stroke position")}>
                            <SelectTrigger className="h-7 text-xs" aria-label="Stroke position"><SelectValue /></SelectTrigger>
                            <SelectContent>{BoardStrokeAlignOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                    <label className="flex items-center gap-2 text-xs">
                        <input type="checkbox" className="accent-[color:var(--primary)]" checked={(one?.dashPattern?.length ?? 0) > 0} onChange={(e) => updateNodes(live, ids, { dashPattern: e.target.checked ? [6, 4] : [] } as Partial<Node>, "Dashed stroke")} />Dashed
                    </label>
                </>
            ) : <p className="text-xs text-muted-foreground">No stroke.</p>}
        </Section>
    );
}

export function EffectsSection({ live, nodes }: { live: BoardLive; nodes: Node[] }) {
    const effects = common(nodes, (n) => n.effects);
    const ids = nodes.map((n) => n.id);
    const list = effects === "mixed" || !effects ? null : effects;
    const setEffects = (next: Effect[], label = "Change effect") => updateNodes(live, ids, { effects: next, effectStyleId: null } as Partial<Node>, label);
    const add = () => setEffects([...(list ?? []), { type: "DROP_SHADOW", color: { r: 0, g: 0, b: 0, a: 0.25 }, offset: { x: 0, y: 4 }, radius: 12, spread: 0, visible: true, blendMode: "NORMAL", showShadowBehindNode: false } as Effect], "Add effect");
    return (
        <Section title="Effects" onAdd={add} action={<StylePicker live={live} kind="effect" nodes={nodes} />}>
            {effects === "mixed" ? <p className="text-xs text-muted-foreground">Mixed effects.</p> : list?.length ? list.map((e, i) => {
                const upd = (c: Partial<Effect>) => setEffects(list.map((x, j) => (j === i ? { ...x, ...c } : x)));
                const shadow = e.type === "DROP_SHADOW" || e.type === "INNER_SHADOW";
                return (
                    <div key={i} className="space-y-1.5 rounded-md border p-1.5">
                        <div className="flex items-center gap-1">
                            <Select value={e.type} onValueChange={(t) => upd({ type: t as Effect["type"] })}>
                                <SelectTrigger className="h-7 flex-1 text-xs" aria-label="Effect type"><SelectValue /></SelectTrigger>
                                <SelectContent>{BoardEffectTypeOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                            </Select>
                            <IconAction label={e.visible ? "Hide" : "Show"} onClick={() => upd({ visible: !e.visible })}>{e.visible ? <Eye /> : <EyeOff />}</IconAction>
                            <IconAction label="Remove" onClick={() => setEffects(list.filter((_, j) => j !== i), "Remove effect")}><Minus /></IconAction>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                            {shadow && <NumberField label="X" value={e.offset.x} onCommit={(v) => upd({ offset: { ...e.offset, x: v } })} />}
                            {shadow && <NumberField label="Y" value={e.offset.y} onCommit={(v) => upd({ offset: { ...e.offset, y: v } })} />}
                            <NumberField label="Blur" value={e.radius} min={0} onCommit={(v) => upd({ radius: v })} />
                            {shadow && <NumberField label="Spread" value={e.spread} onCommit={(v) => upd({ spread: v })} />}
                        </div>
                        {shadow && <ColorField label="Shadow color" color={e.color} opacity={e.color.a} onChange={(c) => upd({ color: { ...c, a: e.color.a } })} onOpacity={(o) => upd({ color: { ...e.color, a: o } })} />}
                    </div>
                );
            }) : <p className="text-xs text-muted-foreground">No effects.</p>}
        </Section>
    );
}

let familiesCache: Promise<string[]> | null = null;
function loadFamilies() {
    familiesCache ??= import("@open-pencil/core/text").then((m) => (m as unknown as { fontManager: { listFamilies(): Promise<string[]> } }).fontManager.listFamilies()).catch(() => ["Inter", "Roboto", "Open Sans", "Lato", "Montserrat", "Poppins"]);
    return familiesCache;
}

function FontFamilyPicker({ value, onChange }: { value: string | "mixed" | undefined; onChange: (family: string) => void }) {
    const [open, setOpen] = useState(false);
    const [families, setFamilies] = useState<string[] | null>(null);
    useEffect(() => { if (open && !families) void loadFamilies().then((f) => setFamilies([...new Set(f)].sort((a, b) => a.localeCompare(b)))); }, [open, families]);
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-7 w-full justify-between px-2 text-xs font-normal" aria-label="Font family">
                    <span className="truncate">{value === "mixed" ? "Mixed" : value ?? "Font"}</span>
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64 p-0" align="start">
                <Command>
                    <CommandInput placeholder="Search fonts (Google Fonts)" className="h-8 text-xs" />
                    <CommandList className="max-h-72">
                        {!families ? <div className="flex items-center justify-center p-4"><Loader2 className="size-4 animate-spin text-muted-foreground" /></div> : (
                            <>
                                <CommandEmpty className="py-3 text-center text-xs">No font found.</CommandEmpty>
                                <CommandGroup>
                                    {families.slice(0, 1500).map((f) => <CommandItem key={f} value={f} onSelect={() => { onChange(f); setOpen(false); }} className={cn("text-xs", f === value && "font-semibold")}>{f}</CommandItem>)}
                                </CommandGroup>
                            </>
                        )}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
}

export function TextSection({ live, nodes }: { live: BoardLive; nodes: Node[] }) {
    const ids = nodes.map((n) => n.id);
    const ed = live.editor as unknown as VarEd;
    if (!nodes.length) return null;
    const set = (c: Partial<Node>, label = "Change text") => updateNodes(live, ids, { ...c, textStyleId: null } as Partial<Node>, label);
    const setFont = async (c: Partial<Node>, label: string) => { set(c, label); await ed.loadFontsForNodes(ids).catch(() => undefined); live.editor.requestRender(); };
    const lh = common(nodes, (n) => n.lineHeight);
    const ls = common(nodes, (n) => n.letterSpacing);
    return (
        <Section title="Text" action={<StylePicker live={live} kind="text" nodes={nodes} />}>
            <FontFamilyPicker value={common(nodes, (n) => n.fontFamily)} onChange={(f) => void setFont({ fontFamily: f, fontStyle: null } as Partial<Node>, "Font family")} />
            <div className="grid grid-cols-2 gap-1.5">
                <Select value={String(common(nodes, (n) => n.fontWeight) ?? "")} onValueChange={(v) => void setFont({ fontWeight: Number(v), fontStyle: null } as Partial<Node>, "Font weight")}>
                    <SelectTrigger className="h-7 text-xs" aria-label="Font weight"><SelectValue placeholder="Mixed" /></SelectTrigger>
                    <SelectContent>{BoardFontWeightOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <NumberField label="Size" value={common(nodes, (n) => n.fontSize)} min={1} max={2000} onCommit={(v) => set({ fontSize: v }, "Font size")} />
                <NumberField label="Line" title="Line height (empty = auto)" suffix={lh !== "mixed" && lh?.unit === "PERCENT" ? "%" : "px"} value={lh === "mixed" ? "mixed" : lh?.value ?? null}
                    onCommit={(v) => set({ lineHeight: { value: v, unit: lh !== "mixed" && lh?.unit === "PERCENT" ? "PERCENT" : "PIXELS" } } as Partial<Node>, "Line height")} />
                <NumberField label="Letter" title="Letter spacing" suffix={ls !== "mixed" && ls?.unit === "PERCENT" ? "%" : "px"} value={ls === "mixed" ? "mixed" : ls?.value ?? 0}
                    onCommit={(v) => set({ letterSpacing: { value: v, unit: ls !== "mixed" && ls?.unit === "PERCENT" ? "PERCENT" : "PIXELS" } } as Partial<Node>, "Letter spacing")} />
            </div>
            <div className="flex flex-wrap items-center gap-1">
                <IconGroup label="Horizontal align" value={common(nodes, (n) => n.textAlignHorizontal) as "LEFT" | "CENTER" | "RIGHT" | "JUSTIFIED"} onChange={(v) => set({ textAlignHorizontal: v }, "Align text")} options={[
                    { id: "LEFT", icon: <AlignLeft />, label: "Left" }, { id: "CENTER", icon: <AlignCenter />, label: "Center" }, { id: "RIGHT", icon: <AlignRight />, label: "Right" }, { id: "JUSTIFIED", icon: <AlignJustify />, label: "Justify" },
                ]} />
                <IconGroup label="Vertical align" value={common(nodes, (n) => n.textAlignVertical) as "TOP" | "CENTER" | "BOTTOM"} onChange={(v) => set({ textAlignVertical: v } as Partial<Node>, "Align text")} options={[
                    { id: "TOP", icon: <ArrowUpToLine />, label: "Top" }, { id: "CENTER", icon: <MoveVertical />, label: "Middle" }, { id: "BOTTOM", icon: <ArrowDownToLine />, label: "Bottom" },
                ]} />
            </div>
            <div className="flex flex-wrap items-center gap-1">
                <IconAction label="Italic" active={common(nodes, (n) => n.italic) === true} onClick={() => void setFont({ italic: common(nodes, (n) => n.italic) !== true, fontStyle: null } as Partial<Node>, "Italic")}><Italic /></IconAction>
                <IconAction label="Underline" active={common(nodes, (n) => n.textDecoration) === "UNDERLINE"} onClick={() => set({ textDecoration: common(nodes, (n) => n.textDecoration) === "UNDERLINE" ? "NONE" : "UNDERLINE" } as Partial<Node>, "Underline")}><Underline /></IconAction>
                <IconAction label="Strikethrough" active={common(nodes, (n) => n.textDecoration) === "STRIKETHROUGH"} onClick={() => set({ textDecoration: common(nodes, (n) => n.textDecoration) === "STRIKETHROUGH" ? "NONE" : "STRIKETHROUGH" } as Partial<Node>, "Strikethrough")}><Strikethrough /></IconAction>
                <Select value={String(common(nodes, (n) => n.textCase) ?? "ORIGINAL")} onValueChange={(v) => set({ textCase: v } as Partial<Node>, "Text case")}>
                    <SelectTrigger className="h-7 w-28 text-xs" aria-label="Text case"><SelectValue placeholder="Mixed" /></SelectTrigger>
                    <SelectContent>{BoardTextCaseOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={String(common(nodes, (n) => n.textAutoResize) ?? "NONE")} onValueChange={(v) => set({ textAutoResize: v } as Partial<Node>, "Resize text")}>
                    <SelectTrigger className="h-7 w-28 text-xs" aria-label="Text resizing"><SelectValue placeholder="Mixed" /></SelectTrigger>
                    <SelectContent>{BoardTextAutoResizeOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
            </div>
        </Section>
    );
}

/**
 * Export settings (21 §7): PNG / JPG / WebP at 0.5×–4×, SVG or PDF of the selected layer, rendered by this tab's engine
 * (pixel-exact with the canvas). Downloading is gated by the board's export capability.
 * @perm boards.boards.export + can_export (viewers only when "Viewers can export")
 */
export function ExportSection({ live, nodes, canExport = true }: { live: BoardLive; nodes: Node[]; canExport?: boolean }) {
    const { toast } = useToast();
    const [format, setFormat] = useState<"PNG" | "JPG" | "WEBP" | "SVG" | "PDF">("PNG");
    const [scale, setScale] = useState("2");
    const [busy, setBusy] = useState(false);
    const one = nodes.length === 1 ? nodes[0] : null;
    const name = useMemo(() => (one?.name || "export").replace(/[\\/:*?"<>|]+/g, "-"), [one?.name]);
    if (!canExport) return null;
    const run = async () => {
        if (!one) return;
        setBusy(true);
        try {
            const { exportNode } = await import("./export-node");
            const blob = await exportNode(live, one.id, format, Number(scale));
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${name}.${format.toLowerCase()}`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
        } catch (e) {
            toast({ title: "Could not export", description: (e as Error).message, variant: "destructive" });
        } finally {
            setBusy(false);
        }
    };
    return (
        <Section title="Export" defaultOpen={false}>
            {!one ? <p className="text-xs text-muted-foreground">Select one layer to export it.</p> : (
                <>
                    <div className="grid grid-cols-2 gap-1.5">
                        <Select value={format} onValueChange={(v) => setFormat(v as typeof format)}>
                            <SelectTrigger className="h-7 text-xs" aria-label="Export format"><SelectValue /></SelectTrigger>
                            <SelectContent>{BoardExportFormatOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                        <Select value={scale} onValueChange={setScale} disabled={format === "SVG" || format === "PDF"}>
                            <SelectTrigger className="h-7 text-xs" aria-label="Export scale"><SelectValue /></SelectTrigger>
                            <SelectContent>{BoardExportScaleOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                    <Button variant="outline" size="sm" className="h-7 w-full text-xs" onClick={() => void run()} disabled={busy}>{busy ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}Export {one.name}</Button>
                </>
            )}
        </Section>
    );
}
