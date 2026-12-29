import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { BoardStickyColorOptions } from "@/config/constants/dropdowns/boards/boards.options";
import { useAddDiagram, useAddStickies } from "@/features/boards/hooks/use-boards";

const SAMPLE = `graph LR
  A[Idea] --> B{Validate?}
  B -->|Yes| C[Build]
  B -->|No| D[Drop]
  C --> E[Ship]`;

/**
 * Add content as text (21 §5, §6): a Mermaid flowchart becomes real shapes and connectors; pasted lines become a grid
 * of sticky notes. With the board open it runs in this tab's editor (one undo step, so Ctrl+Z takes it back) and reaches
 * everyone through the live room; without a canvas it runs on the server engine.
 * @perm boards.boards.update + EDITOR role
 * @api POST /boards/:id/diagram · POST /boards/:id/stickies
 * @mcp boards_diagram_create · boards_stickies_add
 */
export interface QuickAddLocal {
    addMermaid(source: string): Promise<boolean>;
    addStickies(lines: string[], color: { r: number; g: number; b: number }, columns?: number): string[];
}

const hexRgb = (hex: string) => ({ r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255 });

export function QuickAddDialog({ boardId, open, onOpenChange, onAdded, defaultTab = "diagram", local }: { boardId: string; open: boolean; onOpenChange: (o: boolean) => void; onAdded?: () => void; defaultTab?: "diagram" | "stickies"; local?: QuickAddLocal | null }) {
    const [tab, setTab] = useState(defaultTab);
    const [source, setSource] = useState(SAMPLE);
    const [lines, setLines] = useState("");
    const [color, setColor] = useState("yellow");
    const diagram = useAddDiagram();
    const stickies = useAddStickies();
    const [localBusy, setLocalBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const busy = diagram.isPending || stickies.isPending || localBusy;
    const run = async () => {
        setError(null);
        if (local) {
            setLocalBusy(true);
            try {
                if (tab === "diagram") {
                    if (!(await local.addMermaid(source))) { setError("This Mermaid code could not be drawn. Check the syntax (subgraphs are not supported yet)."); return; }
                } else {
                    const swatch = BoardStickyColorOptions.find((c) => c.id === color)?.swatch ?? "#FFD966";
                    local.addStickies(lines.split("\n"), hexRgb(swatch), 6);
                }
            } catch (e) {
                setError((e as Error).message);
                return;
            } finally {
                setLocalBusy(false);
            }
        } else if (tab === "diagram") await diagram.mutateAsync({ id: boardId, source });
        else await stickies.mutateAsync({ id: boardId, lines, color, columns: 6 });
        onOpenChange(false);
        onAdded?.();
    };
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Add from text</DialogTitle>
                    <DialogDescription>Draw a diagram from Mermaid code, or turn lines of text into sticky notes.</DialogDescription>
                </DialogHeader>
                <Tabs value={tab} onValueChange={(v) => setTab(v as "diagram" | "stickies")}>
                    <TabsList className="w-full">
                        <TabsTrigger value="diagram" className="flex-1">Diagram</TabsTrigger>
                        <TabsTrigger value="stickies" className="flex-1">Sticky notes</TabsTrigger>
                    </TabsList>
                    <TabsContent value="diagram" className="mt-3">
                        <Textarea value={source} onChange={(e) => setSource(e.target.value)} rows={8} className="font-mono text-xs" aria-label="Mermaid flowchart" />
                    </TabsContent>
                    <TabsContent value="stickies" className="mt-3 space-y-3">
                        <Textarea value={lines} onChange={(e) => setLines(e.target.value)} rows={8} placeholder={"One sticky note per line\nAnother idea\n…"} aria-label="Sticky note lines" />
                        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Color">
                            {BoardStickyColorOptions.map((c) => (
                                <button key={c.id} type="button" role="radio" aria-checked={color === c.id} aria-label={c.label} onClick={() => setColor(c.id)}
                                    className={cn("size-7 rounded-full border border-black/10", color === c.id && "ring-2 ring-ring ring-offset-2 ring-offset-background")} style={{ backgroundColor: c.swatch }} />
                            ))}
                        </div>
                    </TabsContent>
                </Tabs>
                {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={run} disabled={busy || (tab === "diagram" ? !source.trim() : !lines.trim())}>{busy && <Loader2 className="size-4 animate-spin" />}Add to board</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
