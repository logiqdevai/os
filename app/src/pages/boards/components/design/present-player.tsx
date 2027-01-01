import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Loader2, NotebookText, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { BoardLive } from "@/pages/boards/engine/board-live";
import { graphOf, type Node } from "./design-utils";
import { interactionsOf, screensOf, speakerNotes, type Interaction } from "./prototype";

type Hotspot = { node: Node; x: number; y: number; w: number; h: number; interactions: Interaction[] };

/**
 * Full-screen player (21 §7): "prototype" runs the interactions (click / hover / press / delay / key → navigate,
 * overlays, back, link) with dissolve, move, push and slide transitions; "slides" steps through the page's frames in
 * reading order with speaker notes (N). Frames are drawn by this tab's engine, so the player shows exactly the canvas.
 * Keys: ← → / Space step (slides), Esc closes, R restarts.
 */
export function PresentPlayer({ live, pageId, mode, startId, onClose }: { live: BoardLive; pageId: string; mode: "prototype" | "slides"; startId?: string; onClose: () => void }) {
    const screens = screensOf(live, pageId);
    const first = screens.find((s) => s.id === startId) ?? screens[0];
    const [current, setCurrent] = useState<string | undefined>(first?.id);
    const [history, setHistory] = useState<string[]>([]);
    const [overlays, setOverlays] = useState<string[]>([]);
    const [images, setImages] = useState<Record<string, string>>({});
    const [notes, setNotes] = useState(false);
    const [flash, setFlash] = useState(false);
    const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
    const transitionRef = useRef<Interaction["transition"] | null>(null);
    const imgRef = useRef<HTMLDivElement>(null);
    const prevRef = useRef<string | undefined>(undefined);
    const urls = useRef<string[]>([]);

    useEffect(() => {
        const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
        window.addEventListener("resize", on);
        return () => { window.removeEventListener("resize", on); urls.current.forEach((u) => URL.revokeObjectURL(u)); };
    }, []);

    // Render frames on demand (current, overlays and the next likely ones).
    const ensure = useCallback(async (id: string | undefined) => {
        if (!id || images[id]) return;
        const n = graphOf(live).getNode(id);
        if (!n) return;
        const { exportNode } = await import("./export-node");
        const scale = Math.min(3, Math.max(1, (Math.min(size.w / n.width, size.h / n.height) || 1) * (window.devicePixelRatio || 1)));
        const blob = await exportNode(live, id, "PNG", scale).catch(() => null);
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        setImages((m) => ({ ...m, [id]: url }));
    }, [images, live, size.w, size.h]);

    useEffect(() => { void ensure(current); overlays.forEach((o) => void ensure(o)); }, [current, overlays, ensure]);
    useEffect(() => {
        // Preload the destinations of this screen and, for slides, the neighbours.
        if (!current) return;
        const idx = screens.findIndex((s) => s.id === current);
        if (mode === "slides") { void ensure(screens[idx + 1]?.id); void ensure(screens[idx - 1]?.id); }
        else for (const h of hotspotsOf(live, current)) for (const it of h.interactions) void ensure(it.action.destination_id ?? undefined);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [current, images]);

    const frame = current ? graphOf(live).getNode(current) : undefined;
    const fit = frame ? Math.min((size.w - 32) / frame.width, (size.h - (notes ? 180 : 32) - 48) / frame.height, mode === "slides" ? Infinity : 1.5) : 1;

    const go = useCallback((id: string | null | undefined, transition: Interaction["transition"] | null, push = true) => {
        if (!id || id === current) return;
        transitionRef.current = transition;
        prevRef.current = current;
        if (push && current) setHistory((h) => [...h, current]);
        setOverlays([]);
        setCurrent(id);
    }, [current]);

    const run = useCallback((it: Interaction) => {
        const dest = it.action.destination_id ?? undefined;
        switch (it.action.type) {
            case "NAVIGATE": case "SCROLL_TO": go(dest, it.transition); break;
            case "BACK": {
                const prev = history.at(-1);
                if (prev) { setHistory((h) => h.slice(0, -1)); go(prev, it.transition, false); }
                break;
            }
            case "OPEN_OVERLAY": if (dest) setOverlays((o) => [...o, dest]); break;
            case "SWAP_OVERLAY": if (dest) setOverlays((o) => [...o.slice(0, -1), dest]); break;
            case "CLOSE_OVERLAY": setOverlays((o) => o.slice(0, -1)); break;
            case "OPEN_URL": if (it.action.url && /^https?:\/\//i.test(it.action.url)) window.open(it.action.url, "_blank", "noopener,noreferrer"); break;
        }
    }, [go, history]);

    // Slide / step navigation and key triggers.
    const step = useCallback((d: 1 | -1) => {
        const idx = screens.findIndex((s) => s.id === current);
        const next = screens[idx + d];
        if (next) go(next.id, { type: "INSTANT", duration_ms: 0, easing: "linear" }, mode === "prototype");
    }, [screens, current, go, mode]);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") { if (overlays.length) setOverlays((o) => o.slice(0, -1)); else onClose(); return; }
            if (mode === "prototype" && current) {
                const keyed = [current, ...overlays].flatMap((sid) => hotspotsOf(live, sid)).flatMap((h) => h.interactions).find((it) => it.trigger.type === "ON_KEY" && it.trigger.key && it.trigger.key.toLowerCase() === e.key.toLowerCase());
                if (keyed) { e.preventDefault(); run(keyed); return; }
            }
            if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") { e.preventDefault(); step(1); }
            else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); step(-1); }
            else if (e.key.toLowerCase() === "n" && mode === "slides") setNotes((v) => !v);
            else if (e.key.toLowerCase() === "r") { setHistory([]); setOverlays([]); go(first?.id, null, false); }
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, [overlays, current, mode, live, run, step, onClose, go, first?.id]);

    // After-delay triggers of the current screen (and open overlays).
    useEffect(() => {
        if (mode !== "prototype" || !current) return;
        const timers = [current, ...overlays].flatMap((sid) => hotspotsOf(live, sid)).flatMap((h) => h.interactions).filter((it) => it.trigger.type === "AFTER_DELAY").map((it) => setTimeout(() => run(it), it.trigger.delay_ms ?? 800));
        return () => timers.forEach(clearTimeout);
    }, [current, overlays, mode, live, run]);

    // Transition of the screen that just appeared.
    useLayoutEffect(() => {
        const el = imgRef.current;
        const t = transitionRef.current;
        if (!el || !t || t.type === "INSTANT" || !images[current ?? ""]) return;
        const d = t.direction ?? "LEFT";
        const off = d === "LEFT" ? "translateX(100%)" : d === "RIGHT" ? "translateX(-100%)" : d === "UP" ? "translateY(100%)" : "translateY(-100%)";
        const frames = t.type === "DISSOLVE" || t.type === "SMART_ANIMATE" ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: off, opacity: t.type === "MOVE_IN" ? 1 : 1 }, { transform: "translate(0,0)", opacity: 1 }];
        el.animate(frames, { duration: t.duration_ms, easing: t.easing });
        transitionRef.current = null;
    }, [current, images]);

    const hotspots = mode === "prototype" && current ? hotspotsOf(live, current) : [];
    const idx = screens.findIndex((s) => s.id === current);

    return createPortal(
        <div className="fixed inset-0 z-[70] flex flex-col bg-background text-foreground" role="dialog" aria-modal aria-label={mode === "slides" ? "Slides" : "Prototype"}>
            <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{frame?.name ?? "Nothing to present"}</span>
                {screens.length > 1 && <span className="text-xs tabular-nums text-muted-foreground">{idx + 1} / {screens.length}</span>}
                <Button variant="ghost" size="icon" className="size-8" aria-label="Previous" disabled={idx <= 0} onClick={() => step(-1)}><ChevronLeft className="size-4" /></Button>
                <Button variant="ghost" size="icon" className="size-8" aria-label="Next" disabled={idx >= screens.length - 1} onClick={() => step(1)}><ChevronRight className="size-4" /></Button>
                {mode === "prototype" && <Button variant="ghost" size="icon" className="size-8" aria-label="Restart (R)" onClick={() => { setHistory([]); setOverlays([]); go(first?.id, null, false); }}><RotateCcw className="size-4" /></Button>}
                {mode === "slides" && <Button variant={notes ? "secondary" : "ghost"} size="icon" className="size-8" aria-label="Speaker notes (N)" aria-pressed={notes} onClick={() => setNotes((v) => !v)}><NotebookText className="size-4" /></Button>}
                <Button variant="ghost" size="icon" className="size-8" aria-label="Close (Esc)" onClick={onClose}><X className="size-4" /></Button>
            </div>
            <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-muted/40 p-4" onClick={() => { if (mode === "prototype") { setFlash(true); setTimeout(() => setFlash(false), 500); } else step(1); }}>
                {!frame ? <p className="text-sm text-muted-foreground">Add frames to this page to present them.</p> : !images[frame.id] ? <Loader2 className="size-6 animate-spin text-muted-foreground" /> : (
                    <div ref={imgRef} key={frame.id} className="relative shadow-xl" style={{ width: frame.width * fit, height: frame.height * fit }}>
                        <img src={images[frame.id]} alt={frame.name} className="size-full select-none" draggable={false} />
                        {hotspots.map((h) => <HotspotButton key={h.node.id} h={h} scale={fit} flash={flash} onRun={run} />)}
                    </div>
                )}
                {overlays.map((oid) => {
                    const o = graphOf(live).getNode(oid);
                    if (!o) return null;
                    const ofit = Math.min(fit, (size.w - 64) / o.width, (size.h - 96) / o.height);
                    return (
                        <div key={oid} className="absolute inset-0 flex items-center justify-center bg-foreground/30" onClick={(e) => { e.stopPropagation(); setOverlays((l) => l.slice(0, -1)); }}>
                            <div className="relative shadow-2xl" style={{ width: o.width * ofit, height: o.height * ofit }} onClick={(e) => e.stopPropagation()}>
                                {images[oid] ? <img src={images[oid]} alt={o.name} className="size-full" draggable={false} /> : <Loader2 className="m-auto size-5 animate-spin" />}
                                {hotspotsOf(live, oid).map((h) => <HotspotButton key={h.node.id} h={h} scale={ofit} flash={flash} onRun={run} />)}
                            </div>
                        </div>
                    );
                })}
            </div>
            {mode === "slides" && notes && (
                <div className="h-40 shrink-0 overflow-y-auto border-t bg-background p-3 text-sm">
                    <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Speaker notes</div>
                    <p className={cn("whitespace-pre-wrap", !frame || !speakerNotes(frame) ? "text-muted-foreground" : "")}>{frame && speakerNotes(frame) ? speakerNotes(frame) : "No notes for this slide."}</p>
                </div>
            )}
        </div>,
        document.body,
    );
}

function HotspotButton({ h, scale, flash, onRun }: { h: Hotspot; scale: number; flash: boolean; onRun: (it: Interaction) => void }) {
    const click = h.interactions.find((i) => i.trigger.type === "ON_CLICK");
    const hover = h.interactions.find((i) => i.trigger.type === "ON_HOVER");
    const press = h.interactions.find((i) => i.trigger.type === "ON_PRESS");
    if (!click && !hover && !press) return null;
    return (
        <button type="button" aria-label={h.node.name}
            className={cn("absolute rounded-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary", flash ? "bg-primary/25 ring-2 ring-primary/60" : "bg-transparent", click ? "cursor-pointer" : "cursor-default")}
            style={{ left: h.x * scale, top: h.y * scale, width: h.w * scale, height: h.h * scale }}
            onClick={(e) => { e.stopPropagation(); if (click) onRun(click); }}
            onMouseEnter={() => hover && onRun(hover)}
            onPointerDown={() => press && onRun(press)} />
    );
}

/** Layers of a screen with interactions, positioned relative to the screen. */
function hotspotsOf(live: BoardLive, screenId: string): Hotspot[] {
    const g = graphOf(live);
    const screen = g.getNode(screenId);
    const sb = live.nodeBounds(screenId);
    if (!screen || !sb) return [];
    const out: Hotspot[] = [];
    const walk = (n: Node) => {
        const its = interactionsOf(n);
        if (its.length) {
            const b = live.nodeBounds(n.id);
            if (b) out.push({ node: n, x: b.x - sb.x, y: b.y - sb.y, w: b.width, h: b.height, interactions: its });
        }
        for (const c of n.childIds ?? []) { const child = g.getNode(c); if (child?.visible) walk(child); }
    };
    walk(screen);
    // Deepest layers last so they sit on top of their parents.
    return out;
}
