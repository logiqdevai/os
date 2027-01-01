import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A desktop shell column (context panel, AI assistant) that opens and closes by animating its width, so the page beside it
 * reflows smoothly and the content slides in from its `side`. Instant when the person prefers reduced motion. While closed
 * it stays mounted (keeps its state) but is inert: not focusable and hidden from assistive technology.
 * `widthClass` is the open width (e.g. `w-[256px]`); the content keeps that width and is clipped while the column moves.
 */
export function SlidingColumn({ open, side, widthClass, className, children }: { open: boolean; side: "left" | "right"; widthClass: string; className?: string; children: ReactNode }) {
    return (
        <div
            inert={!open}
            aria-hidden={!open || undefined}
            className={cn(
                "flex h-full flex-none overflow-hidden transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none",
                side === "left" ? "justify-end" : "justify-start",
                open ? cn(widthClass, "opacity-100") : "w-0 opacity-0",
                className
            )}
        >
            <div className={cn("h-full flex-none", widthClass)}>{children}</div>
        </div>
    );
}
