import { useEffect, useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BoardCodeFormatOptions, BoardFrameDevStatusOptions } from "@/config/constants/dropdowns/boards/boards-design.options";
import { useBoardFrameStatuses, useSetFrameStatus } from "@/features/boards/hooks/use-board-collab";
import type { BoardFrameDevStatus } from "@/features/boards/interfaces/board-collab.interfaces";
import type { BoardLive } from "@/pages/boards/engine/board-live";
import { graphOf, isFrameLike, rgbToHex, round, selectedNodes, useLiveVersion, type Node } from "./design-utils";
import { Section } from "./fields";

/** CSS for a layer from its properties (what a developer copies). */
export function cssFor(live: BoardLive, n: Node): string {
    const varName = (path: string) => {
        const id = n.boundVariables?.[path];
        return id ? (live.editor as unknown as { getVariable(id: string): { name: string } | undefined }).getVariable(id)?.name : undefined;
    };
    const color = (c: { r: number; g: number; b: number; a?: number }, opacity = 1, path?: string) => {
        const a = round((c.a ?? 1) * opacity, 2);
        const value = a >= 1 ? rgbToHex(c).toLowerCase() : `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${a})`;
        const v = path ? varName(path) : undefined;
        return v ? `var(--${v.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}, ${value})` : value;
    };
    const lines: string[] = [];
    const add = (k: string, v: string | number | undefined | null) => { if (v !== undefined && v !== null && v !== "") lines.push(`${k}: ${typeof v === "number" ? `${round(v)}px` : v};`); };
    add("width", n.width);
    add("height", n.height);
    if (n.layoutMode && n.layoutMode !== "NONE") {
        if (n.layoutMode === "GRID") {
            add("display", "grid");
            add("grid-template-columns", (n.gridTemplateColumns ?? []).map(() => "1fr").join(" ") || undefined);
            add("gap", `${round(n.gridRowGap)}px ${round(n.gridColumnGap)}px`);
        } else {
            add("display", "flex");
            add("flex-direction", n.layoutMode === "HORIZONTAL" ? "row" : "column");
            if (n.layoutWrap === "WRAP") add("flex-wrap", "wrap");
            add("justify-content", { MIN: "flex-start", CENTER: "center", MAX: "flex-end", SPACE_BETWEEN: "space-between" }[n.primaryAxisAlign]);
            add("align-items", { MIN: "flex-start", CENTER: "center", MAX: "flex-end", STRETCH: "stretch", BASELINE: "baseline" }[n.counterAxisAlign]);
            if (n.primaryAxisAlign !== "SPACE_BETWEEN") add("gap", n.itemSpacing);
        }
        if (n.paddingTop || n.paddingRight || n.paddingBottom || n.paddingLeft) add("padding", `${round(n.paddingTop)}px ${round(n.paddingRight)}px ${round(n.paddingBottom)}px ${round(n.paddingLeft)}px`);
    }
    if (n.type === "TEXT") {
        add("font-family", `"${n.fontFamily}"`);
        add("font-size", n.fontSize);
        add("font-weight", String(n.fontWeight));
        if (n.italic) add("font-style", "italic");
        if (n.lineHeight) add("line-height", n.lineHeight.unit === "PERCENT" ? `${round(n.lineHeight.value)}%` : `${round(n.lineHeight.value)}px`);
        if (n.letterSpacing?.value) add("letter-spacing", n.letterSpacing.unit === "PERCENT" ? `${round(n.letterSpacing.value / 100, 3)}em` : `${round(n.letterSpacing.value)}px`);
        add("text-align", { LEFT: "left", CENTER: "center", RIGHT: "right", JUSTIFIED: "justify" }[n.textAlignHorizontal]);
        const f = n.fills.find((x) => x.visible && x.type === "SOLID");
        if (f) add("color", color(f.color, f.opacity, `fills/${n.fills.indexOf(f)}/color`));
        if (n.textCase === "UPPER") add("text-transform", "uppercase");
        if (n.textDecoration === "UNDERLINE") add("text-decoration", "underline");
    } else {
        const f = n.fills.filter((x) => x.visible);
        const s = f.find((x) => x.type === "SOLID");
        if (s) add("background", color(s.color, s.opacity, `fills/${n.fills.indexOf(s)}/color`));
        const g = f.find((x) => x.type === "GRADIENT_LINEAR" && x.gradientStops?.length);
        if (g) add("background-image", `linear-gradient(180deg, ${g.gradientStops!.map((st) => `${color(st.color)} ${round(st.position * 100)}%`).join(", ")})`);
    }
    const stroke = n.strokes.find((x) => x.visible && x.type === "SOLID");
    if (stroke) add("border", `${round(n.strokeWeight)}px ${n.dashPattern?.length ? "dashed" : "solid"} ${color(stroke.color, stroke.opacity, `strokes/${n.strokes.indexOf(stroke)}/color`)}`);
    if (n.independentCorners) add("border-radius", `${round(n.topLeftRadius)}px ${round(n.topRightRadius)}px ${round(n.bottomRightRadius)}px ${round(n.bottomLeftRadius)}px`);
    else if (n.cornerRadius) add("border-radius", n.cornerRadius);
    const shadows = n.effects.filter((e) => e.visible && (e.type === "DROP_SHADOW" || e.type === "INNER_SHADOW"));
    if (shadows.length) add("box-shadow", shadows.map((e) => `${e.type === "INNER_SHADOW" ? "inset " : ""}${round(e.offset.x)}px ${round(e.offset.y)}px ${round(e.radius)}px ${round(e.spread)}px ${color(e.color)}`).join(", "));
    const blur = n.effects.find((e) => e.visible && e.type === "LAYER_BLUR");
    if (blur) add("filter", `blur(${round(blur.radius / 2)}px)`);
    const bg = n.effects.find((e) => e.visible && e.type === "BACKGROUND_BLUR");
    if (bg) add("backdrop-filter", `blur(${round(bg.radius / 2)}px)`);
    if (n.opacity < 1) add("opacity", String(round(n.opacity)));
    return lines.join("\n");
}

/**
 * Inspect mode (21 §7 "Developer handoff"): measurements, colors with variable names, typography and generated code
 * (CSS, Tailwind, React JSX, HTML from OpenPencil's emitters); frame dev status (Draft → In review → Ready for dev →
 * Done; "Changed after ready" is set automatically when a ready frame changes) kept on the server for tasks and lists.
 * @perm read: board VIEWER · code: boards.boards.export + can_export · status: EDITOR
 * @api GET /boards/:id/frames · PUT /boards/:id/frames/:nodeId/status
 * @mcp boards_frame_status_set · boards_code_get
 */
export function InspectPanel({ live, boardId, canEdit, canExport }: { live: BoardLive; boardId: string; canEdit: boolean; canExport: boolean }) {
    useLiveVersion(live);
    const nodes = selectedNodes(live);
    const one = nodes.length === 1 ? nodes[0] : null;
    const [format, setFormat] = useState<"css" | "tailwind" | "jsx" | "html">("css");
    const [code, setCode] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const statuses = useBoardFrameStatuses(boardId);
    const setStatus = useSetFrameStatus();
    const topFrame = one ? topLevelFrame(live, one) : null;
    const status = topFrame ? statuses.data?.find((s) => s.node_id === topFrame.id) : undefined;
    const fingerprint = one?.id ?? "";

    useEffect(() => {
        if (!one || !canExport) { setCode(null); return; }
        if (format === "css") { setCode(cssFor(live, one)); return; }
        let stale = false;
        setCode(null);
        void import("./export-node").then(({ exportCode }) => exportCode(live, one.id, format === "tailwind" ? "tailwind-jsx" : format === "jsx" ? "jsx" : "html"))
            .then((c) => { if (!stale) setCode(c); })
            .catch((e: Error) => { if (!stale) setCode(`/* ${e.message} */`); });
        return () => { stale = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fingerprint, format, canExport, one && JSON.stringify([one.width, one.height, one.fills, one.fontSize, one.layoutMode, one.itemSpacing])]);

    if (!one) {
        return (
            <div className="space-y-2 p-3 text-xs text-muted-foreground">
                <p>Select a layer to see its measurements, colors, typography and code.</p>
                {(statuses.data?.length ?? 0) > 0 && (
                    <div className="space-y-1 pt-2">
                        <div className="text-[11px] font-medium uppercase tracking-wide">Frames with a status</div>
                        {statuses.data!.map((s) => (
                            <button key={s.node_id} type="button" className="flex w-full items-center justify-between gap-2 rounded px-1 py-1 text-left text-foreground hover:bg-accent" onClick={() => live.select([s.node_id])}>
                                <span className="truncate">{s.name ?? s.node_id}</span>
                                <StatusChip status={s.status} />
                            </button>
                        ))}
                    </div>
                )}
            </div>
        );
    }
    const parent = one.parentId ? graphOf(live).getNode(one.parentId) : null;
    const rows: [string, string][] = [
        ["Type", one.type.replace(/_/g, " ").toLowerCase()],
        ["Size", `${round(one.width)} × ${round(one.height)}`],
        ["Position", `${round(one.x)}, ${round(one.y)}${parent && parent.type !== "CANVAS" ? ` in ${parent.name}` : ""}`],
    ];
    if (one.rotation) rows.push(["Rotation", `${round(one.rotation)}°`]);
    if (one.type === "TEXT") rows.push(["Font", `${one.fontFamily} ${one.fontWeight} · ${round(one.fontSize)}px${one.lineHeight ? ` / ${round(one.lineHeight.value)}${one.lineHeight.unit === "PERCENT" ? "%" : "px"}` : ""}`]);
    if (one.layoutMode !== "NONE") rows.push(["Auto layout", `${one.layoutMode.toLowerCase()} · gap ${round(one.itemSpacing)} · padding ${round(one.paddingTop)} ${round(one.paddingRight)} ${round(one.paddingBottom)} ${round(one.paddingLeft)}`]);
    if (one.cornerRadius) rows.push(["Radius", `${round(one.cornerRadius)}px`]);
    const colors = [...one.fills.map((f, i) => ({ f, path: `fills/${i}/color`, kind: "Fill" })), ...one.strokes.map((f, i) => ({ f, path: `strokes/${i}/color`, kind: "Stroke" }))].filter((x) => x.f.visible && x.f.type === "SOLID");

    return (
        <div className="min-w-0">
            {topFrame && (
                <Section title="Dev status">
                    <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-xs">{topFrame.name}</span>
                        {canEdit ? (
                            <Select value={status?.status ?? "DRAFT"} onValueChange={(v) => setStatus.mutate({ id: boardId, node_id: topFrame.id, status: v as Exclude<BoardFrameDevStatus, "CHANGED_AFTER_READY">, name: topFrame.name, page_key: (live.editor.state as unknown as { currentPageId: string }).currentPageId })}>
                                <SelectTrigger className="h-7 w-40 text-xs" aria-label="Frame status"><SelectValue /></SelectTrigger>
                                <SelectContent>{BoardFrameDevStatusOptions.filter((o) => o.id !== "CHANGED_AFTER_READY" || status?.status === "CHANGED_AFTER_READY").map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                            </Select>
                        ) : <StatusChip status={status?.status ?? "DRAFT"} />}
                    </div>
                    {status?.status === "CHANGED_AFTER_READY" && <p className="text-[11px] text-[color:var(--chart-4)]">This frame changed after it was marked ready for dev.</p>}
                    {status?.task && <p className="text-[11px] text-muted-foreground">Task: {status.task.title}</p>}
                </Section>
            )}
            <Section title="Properties">
                <dl className="grid grid-cols-[5.5rem_1fr] gap-x-2 gap-y-1 text-xs">
                    {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}
                </dl>
            </Section>
            {colors.length > 0 && (
                <Section title="Colors">
                    {colors.map(({ f, path, kind }) => {
                        const v = one.boundVariables?.[path] ? (live.editor as unknown as { getVariable(id: string): { name: string } | undefined }).getVariable(one.boundVariables[path])?.name : null;
                        return (
                            <div key={path} className="flex items-center gap-2 text-xs">
                                <span className="size-4 shrink-0 rounded border" style={{ backgroundColor: rgbToHex(f.color), opacity: f.opacity }} />
                                <span className="font-mono">{rgbToHex(f.color)}</span>
                                {f.opacity < 1 && <span className="text-muted-foreground">{Math.round(f.opacity * 100)}%</span>}
                                <span className="ml-auto truncate text-muted-foreground">{v ?? kind}</span>
                            </div>
                        );
                    })}
                </Section>
            )}
            {canExport ? (
                <Section title="Code">
                    <Tabs value={format} onValueChange={(v) => setFormat(v as typeof format)}>
                        <TabsList className="h-7 w-full">{BoardCodeFormatOptions.map((o) => <TabsTrigger key={o.id} value={o.id} className="h-6 flex-1 px-1 text-[11px]">{o.label}</TabsTrigger>)}</TabsList>
                    </Tabs>
                    <div className="relative">
                        <pre className="max-h-80 overflow-auto rounded-md bg-muted p-2 pr-8 font-mono text-[11px] leading-relaxed">{code ?? <Loader2 className="size-4 animate-spin text-muted-foreground" />}</pre>
                        {code && (
                            <Button variant="ghost" size="icon" className="absolute right-1 top-1 size-6" aria-label="Copy code" onClick={async () => { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1200); }}>
                                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                            </Button>
                        )}
                    </div>
                </Section>
            ) : <p className="p-3 text-xs text-muted-foreground">Your role on this board does not allow copying code or exporting.</p>}
        </div>
    );
}

function topLevelFrame(live: BoardLive, n: Node): Node | null {
    const g = graphOf(live);
    let cur: Node | undefined = n;
    let found: Node | null = null;
    while (cur && cur.type !== "CANVAS") {
        if (isFrameLike(cur) || cur.type === "SECTION") found = cur;
        cur = cur.parentId ? g.getNode(cur.parentId) : undefined;
    }
    return found;
}

export function StatusChip({ status }: { status: BoardFrameDevStatus }) {
    const label = BoardFrameDevStatusOptions.find((o) => o.id === status)?.label ?? status;
    const tone = status === "READY_FOR_DEV" ? "bg-[color:var(--chart-2)]/15 text-[color:var(--chart-2)]" : status === "DONE" ? "bg-muted text-muted-foreground" : status === "CHANGED_AFTER_READY" ? "bg-[color:var(--chart-4)]/15 text-[color:var(--chart-4)]" : status === "IN_REVIEW" ? "bg-[color:var(--chart-1)]/15 text-[color:var(--chart-1)]" : "bg-muted text-muted-foreground";
    return <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${tone}`}>{label}</span>;
}
