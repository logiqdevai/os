import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

type Point = { x: number; y: number };
type Stroke = Point[];

/** Texts of the pad. Public pages pass them in the document's language (API `signing-labels.ts`); staff screens use the defaults. */
export interface SignaturePadLabels {
    pad_label: string;
    pad_hint: string;
    pad_done: string;
    pad_undo: string;
    pad_clear: string;
}
export interface SignatureFieldLabels extends SignaturePadLabels {
    sign_type: string;
    sign_draw: string;
    full_name: string;
}
const DEFAULT_LABELS: SignatureFieldLabels = {
    pad_label: "Draw your signature", pad_hint: "Sign with your finger, a pen or the mouse", pad_done: "Signature captured", pad_undo: "Undo", pad_clear: "Clear",
    sign_type: "Type", sign_draw: "Draw", full_name: "Full name",
};

/** Exported image: transparent PNG, dark ink, so it prints on the white PDF page whatever theme the signer used. */
const EXPORT_INK = "#111827";
const EXPORT_WIDTH = 600;
const EXPORT_HEIGHT = 200;

function drawStrokes(ctx: CanvasRenderingContext2D, strokes: Stroke[], scale: number) {
    for (const stroke of strokes) {
        if (!stroke.length) continue;
        ctx.beginPath();
        ctx.moveTo(stroke[0].x * scale, stroke[0].y * scale);
        if (stroke.length === 1) ctx.lineTo(stroke[0].x * scale + 0.1, stroke[0].y * scale + 0.1); // a dot
        for (let i = 1; i < stroke.length - 1; i++) {
            // Smooth the line through the midpoints.
            const mid = { x: (stroke[i].x + stroke[i + 1].x) / 2, y: (stroke[i].y + stroke[i + 1].y) / 2 };
            ctx.quadraticCurveTo(stroke[i].x * scale, stroke[i].y * scale, mid.x * scale, mid.y * scale);
        }
        if (stroke.length > 1) ctx.lineTo(stroke[stroke.length - 1].x * scale, stroke[stroke.length - 1].y * scale);
        ctx.stroke();
    }
}

/** Strokes (in a 600×200 space) as a PNG data URL with dark ink; null when empty. */
function exportPng(strokes: Stroke[]): string | null {
    if (!strokes.some((s) => s.length)) return null;
    const c = document.createElement("canvas");
    c.width = EXPORT_WIDTH;
    c.height = EXPORT_HEIGHT;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = EXPORT_INK;
    drawStrokes(ctx, strokes, 1);
    return c.toDataURL("image/png");
}

/**
 * Handwritten signature on a canvas: mouse, pen or finger (pointer events, no page scroll while drawing), Undo (last
 * stroke) and Clear. On screen the ink uses the text color so it reads in light and dark; `onChange` gets a PNG data URL
 * with dark ink on a transparent background (or null when empty), ready to store with the signature record.
 */
export function SignaturePad({ onChange, labels = DEFAULT_LABELS, className }: { onChange: (dataUrl: string | null) => void; labels?: SignaturePadLabels; className?: string }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const strokes = useRef<Stroke[]>([]);
    const drawing = useRef(false);
    const [count, setCount] = useState(0);

    /** Redraw everything at the canvas's current size (after resize, undo or clear). Points are stored in 600×200 space. */
    const redraw = useCallback(() => {
        const c = canvas.current;
        const ctx = c?.getContext("2d");
        if (!c || !ctx) return;
        const ratio = window.devicePixelRatio || 1;
        const w = c.offsetWidth;
        const h = c.offsetHeight;
        if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) {
            c.width = Math.round(w * ratio);
            c.height = Math.round(h * ratio);
        }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, w, h);
        ctx.lineWidth = 2.25;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = getComputedStyle(c).color;
        drawStrokes(ctx, strokes.current, w / EXPORT_WIDTH);
    }, []);

    useEffect(() => {
        const c = canvas.current;
        if (!c) return;
        redraw();
        const observer = new ResizeObserver(redraw);
        observer.observe(c);
        // The ink follows the theme: redraw when the root class (light / dark) changes.
        const theme = new MutationObserver(redraw);
        theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
        return () => { observer.disconnect(); theme.disconnect(); };
    }, [redraw]);

    const point = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
        const r = e.currentTarget.getBoundingClientRect();
        const scale = EXPORT_WIDTH / r.width;
        return { x: (e.clientX - r.left) * scale, y: (e.clientY - r.top) * scale };
    };
    const emit = () => {
        setCount(strokes.current.length);
        onChange(exportPng(strokes.current));
    };
    const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drawing.current = true;
        strokes.current = [...strokes.current, [point(e)]];
        redraw();
    };
    const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!drawing.current) return;
        const last = strokes.current[strokes.current.length - 1];
        // Coalesced events keep fast strokes smooth on touch screens and pens.
        const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
        const r = e.currentTarget.getBoundingClientRect();
        const scale = EXPORT_WIDTH / r.width;
        for (const ev of events) last.push({ x: (ev.clientX - r.left) * scale, y: (ev.clientY - r.top) * scale });
        redraw();
    };
    const end = () => {
        if (!drawing.current) return;
        drawing.current = false;
        emit();
    };
    const undo = () => {
        strokes.current = strokes.current.slice(0, -1);
        redraw();
        emit();
    };
    const clear = () => {
        strokes.current = [];
        redraw();
        emit();
    };

    return (
        <div className={cn("space-y-1.5", className)}>
            <div className="relative">
                <canvas
                    ref={canvas}
                    role="img"
                    aria-label={labels.pad_label}
                    className="block aspect-[3/1] w-full cursor-crosshair touch-none select-none rounded-md border border-dashed border-border-strong bg-background text-foreground"
                    onPointerDown={start}
                    onPointerMove={move}
                    onPointerUp={end}
                    onPointerCancel={end}
                />
                {/* Signing line */}
                <div aria-hidden className="pointer-events-none absolute inset-x-6 bottom-[22%] border-b border-border" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span aria-live="polite">{count ? labels.pad_done : labels.pad_hint}</span>
                <div className="flex gap-1">
                    <Button type="button" size="sm" variant="ghost" onClick={undo} disabled={!count}><Undo2 /> {labels.pad_undo}</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={clear} disabled={!count}><Eraser /> {labels.pad_clear}</Button>
                </div>
            </div>
        </div>
    );
}

export type SignatureMethod = "TYPED" | "DRAWN";

/**
 * Signature input of public signing flows (contract signing, proposal acceptance): Draw on the pad or Type the name
 * (shown in a script style as a preview). `typedName` is controlled by the caller; `nameInput: false` hides the name
 * field when the form already asks for the full name.
 */
export function SignatureField({
    method, onMethodChange, typedName, onTypedNameChange, onDrawnChange, labels = DEFAULT_LABELS, nameInput = true, nameInputId = "signature-typed-name",
}: {
    method: SignatureMethod;
    onMethodChange: (m: SignatureMethod) => void;
    typedName: string;
    onTypedNameChange?: (name: string) => void;
    onDrawnChange: (dataUrl: string | null) => void;
    labels?: SignatureFieldLabels;
    nameInput?: boolean;
    nameInputId?: string;
}) {
    return (
        <div className="space-y-3">
            <Tabs value={method} onValueChange={(v) => onMethodChange(v as SignatureMethod)}>
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="DRAWN">{labels.sign_draw}</TabsTrigger>
                    <TabsTrigger value="TYPED">{labels.sign_type}</TabsTrigger>
                </TabsList>
            </Tabs>
            {/* The pad stays mounted while typing, so switching back keeps the drawing. */}
            <SignaturePad onChange={onDrawnChange} labels={labels} className={method === "DRAWN" ? undefined : "hidden"} />
            {method === "TYPED" && (
                <div className="space-y-1.5">
                    {nameInput && (
                        <>
                            <Label htmlFor={nameInputId}>{labels.full_name}</Label>
                            <Input id={nameInputId} autoComplete="name" placeholder={labels.full_name} value={typedName} onChange={(e) => onTypedNameChange?.(e.target.value)} />
                        </>
                    )}
                    <div aria-hidden className="flex aspect-[3/1] items-center justify-center overflow-hidden rounded-md border border-dashed border-border-strong bg-background px-3 text-center font-serif text-3xl italic text-foreground">{typedName.trim() || " "}</div>
                </div>
            )}
        </div>
    );
}
