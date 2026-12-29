import { Frame, PenTool, Workflow } from "lucide-react";
import type { BoardKind } from "@/features/boards/interfaces/boards.interfaces";
import { cn } from "@/lib/utils";

const ICONS = { WHITEBOARD: PenTool, DIAGRAM: Workflow, DESIGN: Frame } as const;
/** Theme tokens per kind (chart palette, both themes). */
const TONES = {
    WHITEBOARD: "bg-[color:var(--chart-4)]/15 text-[color:var(--chart-4)]",
    DIAGRAM: "bg-[color:var(--chart-2)]/15 text-[color:var(--chart-2)]",
    DESIGN: "bg-[color:var(--chart-1)]/15 text-[color:var(--chart-1)]",
} as const;

export function BoardKindIcon({ kind, className, boxed }: { kind: BoardKind; className?: string; boxed?: boolean }) {
    const Icon = ICONS[kind] ?? PenTool;
    if (!boxed) return <Icon className={cn("size-4", className)} />;
    return (
        <span className={cn("inline-flex size-8 shrink-0 items-center justify-center rounded-lg", TONES[kind], className)}>
            <Icon className="size-4" />
        </span>
    );
}

/** A board preview SVG as an image (never inlined as markup: an <img> cannot run anything inside the SVG). */
export function BoardPreview({ svg, kind, className }: { svg: string | null | undefined; kind: BoardKind; className?: string }) {
    if (!svg) {
        return (
            <div className={cn("flex items-center justify-center bg-muted/50 text-muted-foreground", className)}>
                <BoardKindIcon kind={kind} className="size-8 opacity-40" />
            </div>
        );
    }
    return (
        <div className={cn("flex items-center justify-center overflow-hidden bg-muted/30 p-3", className)}>
            <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt="" className="max-h-full max-w-full object-contain dark:opacity-90" loading="lazy" draggable={false} />
        </div>
    );
}
