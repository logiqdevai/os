import { Circle, Frame, Hand, Scaling, LayoutGrid, Minus, MousePointer2, PenLine, Pencil, Redo2, Spline, Square, StickyNote, Type, Undo2, Workflow } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { BoardStickyColorOptions } from "@/config/constants/dropdowns/boards/boards.options";
import type { BoardKind } from "@/features/boards/interfaces/boards.interfaces";
import type { BoardTool } from "../engine/board-live";

interface ToolDef { tool: BoardTool; label: string; icon: LucideIcon; key: string }

const ALL: Record<string, ToolDef> = {
    SELECT: { tool: "SELECT", label: "Select", icon: MousePointer2, key: "V" },
    HAND: { tool: "HAND", label: "Hand", icon: Hand, key: "H" },
    STICKY: { tool: "STICKY", label: "Sticky note", icon: StickyNote, key: "S" },
    SECTION: { tool: "SECTION", label: "Section", icon: LayoutGrid, key: "⇧S" },
    FRAME: { tool: "FRAME", label: "Frame", icon: Frame, key: "F" },
    SCALE: { tool: "SCALE", label: "Scale (resize with contents)", icon: Scaling, key: "K" },
    RECTANGLE: { tool: "RECTANGLE", label: "Rectangle", icon: Square, key: "R" },
    ELLIPSE: { tool: "ELLIPSE", label: "Ellipse", icon: Circle, key: "O" },
    LINE: { tool: "LINE", label: "Line", icon: Minus, key: "L" },
    CONNECTOR: { tool: "CONNECTOR", label: "Connector", icon: Spline, key: "X" },
    TEXT: { tool: "TEXT", label: "Text", icon: Type, key: "T" },
    PEN: { tool: "PEN", label: "Pen", icon: PenLine, key: "P" },
    PENCIL: { tool: "PENCIL", label: "Draw", icon: Pencil, key: "⇧P" },
};

/** Tools offered per board kind (21 §5–7): whiteboards lead with stickies, diagrams with connectors, designs with frames. */
const BY_KIND: Record<BoardKind, string[]> = {
    WHITEBOARD: ["SELECT", "HAND", "STICKY", "SECTION", "RECTANGLE", "ELLIPSE", "CONNECTOR", "TEXT", "PENCIL"],
    DIAGRAM: ["SELECT", "HAND", "RECTANGLE", "ELLIPSE", "CONNECTOR", "LINE", "TEXT", "SECTION", "STICKY"],
    DESIGN: ["SELECT", "SCALE", "HAND", "FRAME", "SECTION", "RECTANGLE", "ELLIPSE", "LINE", "TEXT", "PEN", "PENCIL"],
};

interface BoardToolbarProps {
    kind: BoardKind;
    tool: BoardTool;
    canEdit: boolean;
    canUndo: boolean;
    canRedo: boolean;
    stickySelected: boolean;
    onTool: (t: BoardTool) => void;
    onUndo: () => void;
    onRedo: () => void;
    onStickyColor: (hex: string) => void;
    onDiagram?: () => void;
    /** "More actions" menu (every canvas action without a shortcut). */
    actions?: ReactNode;
}

/** Floating tool bar at the bottom of the canvas: scrolls sideways on small screens; viewers only get Select / Hand. */
export function BoardToolbar({ kind, tool, canEdit, canUndo, canRedo, stickySelected, onTool, onUndo, onRedo, onStickyColor, onDiagram, actions }: BoardToolbarProps) {
    const tools = (canEdit ? BY_KIND[kind] : ["SELECT", "HAND"]).map((k) => ALL[k]);
    return (
        <div className="pointer-events-none absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex flex-col items-center gap-2 px-2">
            {canEdit && stickySelected && (
                <div className="pointer-events-auto flex gap-1 rounded-full border bg-popover p-1.5 shadow-lg" role="toolbar" aria-label="Sticky color">
                    {BoardStickyColorOptions.map((c) => (
                        <button key={c.id} type="button" onClick={() => onStickyColor(c.swatch)} className="size-6 rounded-full border border-black/10 transition hover:scale-110" style={{ backgroundColor: c.swatch }} aria-label={c.label} title={c.label} />
                    ))}
                </div>
            )}
            <div className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border bg-popover p-1 shadow-lg [scrollbar-width:none] max-sm:[mask-image:linear-gradient(to_right,black_calc(100%-24px),transparent)]" role="toolbar" aria-label="Tools">
                {tools.map((t) => (
                    <Tooltip key={t.tool}>
                        <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" className={cn("size-9 shrink-0", tool === t.tool && "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")} aria-label={t.label} aria-pressed={tool === t.tool} onClick={() => onTool(t.tool)}>
                                <t.icon className="size-4" />
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent side="top">{t.label} <span className="ml-1 text-muted-foreground">{t.key}</span></TooltipContent>
                    </Tooltip>
                ))}
                {canEdit && onDiagram && (
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" className="size-9 shrink-0" aria-label="Diagram from text" onClick={onDiagram}><Workflow className="size-4" /></Button>
                        </TooltipTrigger>
                        <TooltipContent side="top">Diagram from text (Mermaid) · bulk sticky notes</TooltipContent>
                    </Tooltip>
                )}
                {canEdit && (
                    <>
                        <Separator orientation="vertical" className="mx-1 h-6" />
                        <Button variant="ghost" size="icon" className="size-9 shrink-0" aria-label="Undo" disabled={!canUndo} onClick={onUndo}><Undo2 className="size-4" /></Button>
                        <Button variant="ghost" size="icon" className="size-9 shrink-0" aria-label="Redo" disabled={!canRedo} onClick={onRedo}><Redo2 className="size-4" /></Button>
                    </>
                )}
                {actions}
            </div>
        </div>
    );
}
