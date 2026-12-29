import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { cssRgba, evalNumber, hexToRgb, rgbToHex, round, type Rgba } from "./design-utils";

/** A collapsible inspector section with a title and optional actions (add, toggle), as in Figma's right panel. */
export function Section({ title, children, action, onAdd, addLabel, defaultOpen = true, empty }: { title: string; children?: ReactNode; action?: ReactNode; onAdd?: () => void; addLabel?: string; defaultOpen?: boolean; empty?: boolean }) {
    const [open, setOpen] = useState(defaultOpen);
    return (
        <section className="border-b px-3 py-2.5">
            <div className="flex items-center gap-1">
                <button type="button" onClick={() => setOpen(!open)} className="flex flex-1 items-center gap-1 text-left text-xs font-semibold text-foreground" aria-expanded={open}>
                    {open ? <ChevronDown className="size-3.5 text-muted-foreground" /> : <ChevronRight className="size-3.5 text-muted-foreground" />}{title}
                </button>
                {action}
                {onAdd && (
                    <Tooltip>
                        <TooltipTrigger asChild><Button variant="ghost" size="icon" className="size-6" onClick={onAdd} aria-label={addLabel ?? `Add ${title.toLowerCase()}`}><Plus className="size-3.5" /></Button></TooltipTrigger>
                        <TooltipContent>{addLabel ?? `Add ${title.toLowerCase()}`}</TooltipContent>
                    </Tooltip>
                )}
            </div>
            {open && !empty && <div className="mt-2 space-y-2">{children}</div>}
        </section>
    );
}

/**
 * Number field: type a value or math ("120/2"), ArrowUp/Down ±1 (Shift ±10), or drag the label to scrub.
 * Shows "Mixed" for differing values across a multi-selection.
 */
export function NumberField({ label, value, onCommit, min, max, step = 1, suffix, className, title, disabled, decimals = 2 }: {
    label: ReactNode; value: number | "mixed" | undefined | null; onCommit: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string; className?: string; title?: string; disabled?: boolean; decimals?: number;
}) {
    const shown = value === "mixed" ? "" : value === undefined || value === null ? "" : String(round(value, decimals));
    const [text, setText] = useState(shown);
    const focused = useRef(false);
    useEffect(() => { if (!focused.current) setText(shown); }, [shown]);
    const clamp = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
    const commit = (raw: string) => {
        const v = evalNumber(raw);
        if (v === null) { setText(shown); return; }
        const next = clamp(v);
        setText(String(round(next, decimals)));
        if (next !== value) onCommit(next);
    };
    const scrub = (e: React.PointerEvent) => {
        if (disabled || value === "mixed" || value === undefined || value === null) return;
        const start = e.clientX;
        const base = value;
        const el = e.currentTarget as HTMLElement;
        el.setPointerCapture(e.pointerId);
        const move = (ev: PointerEvent) => { const next = clamp(round(base + Math.round((ev.clientX - start) / 2) * step * (ev.shiftKey ? 10 : 1), decimals)); setText(String(next)); onCommit(next); };
        const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
    };
    return (
        <label className={cn("flex h-7 min-w-0 items-center gap-1 rounded-md border border-transparent bg-muted/60 px-1.5 text-xs focus-within:border-ring hover:border-border", disabled && "opacity-50", className)} title={title}>
            <span className="shrink-0 cursor-ew-resize select-none text-[11px] text-muted-foreground" onPointerDown={scrub}>{label}</span>
            <input
                className="min-w-0 flex-1 bg-transparent tabular-nums outline-none placeholder:text-muted-foreground"
                value={text}
                placeholder={value === "mixed" ? "Mixed" : ""}
                disabled={disabled}
                inputMode="decimal"
                aria-label={typeof label === "string" ? label : title}
                onFocus={(e) => { focused.current = true; e.target.select(); }}
                onBlur={(e) => { focused.current = false; commit(e.target.value); }}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    if (e.key === "Escape") { setText(shown); (e.target as HTMLInputElement).blur(); }
                    if ((e.key === "ArrowUp" || e.key === "ArrowDown") && typeof value === "number") {
                        e.preventDefault();
                        const next = clamp(round(value + (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1), decimals));
                        setText(String(next));
                        onCommit(next);
                    }
                }}
            />
            {suffix && <span className="shrink-0 text-[11px] text-muted-foreground">{suffix}</span>}
        </label>
    );
}

/** Text field committed on blur / Enter. */
export function TextField({ value, onCommit, placeholder, className, label }: { value: string; onCommit: (v: string) => void; placeholder?: string; className?: string; label: string }) {
    const [text, setText] = useState(value);
    useEffect(() => setText(value), [value]);
    return (
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={label} className={cn("h-7 px-2 text-xs", className)}
            onBlur={() => text !== value && onCommit(text)} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
    );
}

/** Icon buttons where one is active (alignment, direction…). */
export function IconGroup<T extends string>({ value, options, onChange, label }: { value: T | "mixed" | undefined; options: { id: T; icon: ReactNode; label: string }[]; onChange: (v: T) => void; label: string }) {
    return (
        <div className="flex h-7 items-center gap-0.5 rounded-md bg-muted/60 p-0.5" role="radiogroup" aria-label={label}>
            {options.map((o) => (
                <Tooltip key={o.id}>
                    <TooltipTrigger asChild>
                        <button type="button" role="radio" aria-checked={value === o.id} aria-label={o.label} onClick={() => onChange(o.id)}
                            className={cn("flex h-6 flex-1 items-center justify-center rounded px-1.5 text-muted-foreground hover:text-foreground [&_svg]:size-3.5", value === o.id && "bg-background text-foreground shadow-sm")}>
                            {o.icon}
                        </button>
                    </TooltipTrigger>
                    <TooltipContent>{o.label}</TooltipContent>
                </Tooltip>
            ))}
        </div>
    );
}

/** Small icon action button with a tooltip. */
export function IconAction({ label, onClick, children, disabled, active }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; active?: boolean }) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant={active ? "secondary" : "ghost"} size="icon" className="size-7 [&_svg]:size-3.5" onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={active}>{children}</Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
}

/**
 * Document color: swatch (opens a picker), hex and opacity. Values are the engine's 0–1 RGBA. `extra` renders under
 * the picker (e.g. color styles or variables to apply).
 */
export function ColorField({ color, opacity = 1, onChange, onOpacity, label = "Color", extra, mixed }: { color: Rgba; opacity?: number; onChange: (c: Rgba) => void; onOpacity?: (o: number) => void; label?: string; extra?: ReactNode; mixed?: boolean }) {
    const hex = rgbToHex(color);
    const [text, setText] = useState(hex.slice(1));
    useEffect(() => setText(hex.slice(1)), [hex]);
    const commitHex = (v: string) => { const rgb = hexToRgb(v); if (rgb) onChange({ ...rgb, a: color.a ?? 1 }); else setText(hex.slice(1)); };
    return (
        <div className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md bg-muted/60 pl-1 pr-1.5 text-xs">
            <Popover>
                <PopoverTrigger asChild>
                    <button type="button" className="size-5 shrink-0 rounded border border-border bg-[length:8px_8px] bg-[linear-gradient(45deg,var(--muted)_25%,transparent_25%,transparent_75%,var(--muted)_75%),linear-gradient(45deg,var(--muted)_25%,transparent_25%,transparent_75%,var(--muted)_75%)] bg-[position:0_0,4px_4px]" aria-label={`${label}: choose`}>
                        <span className="block size-full rounded-[3px]" style={{ backgroundColor: cssRgba(color, opacity) }} />
                    </button>
                </PopoverTrigger>
                <PopoverContent className="w-60 space-y-2 p-3" align="start">
                    <input type="color" value={hex.toLowerCase()} onChange={(e) => { const rgb = hexToRgb(e.target.value); if (rgb) onChange({ ...rgb, a: color.a ?? 1 }); }} className="h-28 w-full cursor-pointer rounded border-0 bg-transparent p-0" aria-label={`${label} picker`} />
                    {onOpacity && <NumberField label="Opacity" value={Math.round(opacity * 100)} min={0} max={100} suffix="%" onCommit={(v) => onOpacity(v / 100)} decimals={0} />}
                    {extra}
                </PopoverContent>
            </Popover>
            <input className="w-16 min-w-0 flex-1 bg-transparent font-mono uppercase outline-none" value={mixed ? "" : text} placeholder={mixed ? "Mixed" : ""} aria-label={`${label} hex`} maxLength={7}
                onChange={(e) => setText(e.target.value.replace(/^#/, ""))} onBlur={(e) => commitHex(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
            {onOpacity && (
                <input className="w-9 bg-transparent text-right tabular-nums outline-none" aria-label={`${label} opacity`} defaultValue={Math.round(opacity * 100)} key={Math.round(opacity * 100)}
                    onBlur={(e) => { const v = evalNumber(e.target.value); if (v !== null) onOpacity(Math.max(0, Math.min(100, v)) / 100); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
            )}
            {onOpacity && <span className="text-[11px] text-muted-foreground">%</span>}
        </div>
    );
}
