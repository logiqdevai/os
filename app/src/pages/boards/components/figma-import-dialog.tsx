import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, Figma, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useFigmaStatus, useImportFromFigma } from "@/features/boards/hooks/use-board-extensions";
import type { FigmaImportReport } from "@/features/boards/interfaces/board-extensions.interfaces";
import { Routes } from "@/routes/routes";

/**
 * Import from Figma by link (21 §8, phase 2): uses the organization's Figma connection (Admin → Integrations) to read the
 * file over the Figma REST API, as a new board or as new pages of this board. A report lists what could not be kept.
 * @perm boards.boards.create (new board) · EDITOR on this board (add pages)
 * @api GET /boards/imports/figma/status · POST /boards/imports/figma
 * @mcp boards_figma_import
 */
export function FigmaImportDialog({ open, onOpenChange, boardId, canEdit }: { open: boolean; onOpenChange: (o: boolean) => void; boardId?: string; canEdit?: boolean }) {
    const status = useFigmaStatus(open);
    const imp = useImportFromFigma();
    const navigate = useNavigate();
    const { toast } = useToast();
    const [url, setUrl] = useState("");
    const [intoThis, setIntoThis] = useState(false);
    const [report, setReport] = useState<FigmaImportReport | null>(null);
    const valid = /figma\.com\/(file|design|proto|board)\//i.test(url);
    const err = imp.error as (Error & { code?: string }) | null;

    const run = async () => {
        const r = await imp.mutateAsync({ url: url.trim(), ...(intoThis && boardId ? { board_id: boardId } : {}) });
        setReport(r.report);
        toast({ title: intoThis ? `Added ${r.report.pages} page(s) from Figma` : "Imported from Figma" });
        if (!intoThis) { onOpenChange(false); navigate(Routes.boards.board(r.board_id)); }
    };

    return (
        <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setReport(null); imp.reset(); } }}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Figma className="size-4" />Import from Figma</DialogTitle>
                    <DialogDescription>Paste a link to a Figma file or frame. Layers, components, styles and images come over as editable layers.</DialogDescription>
                </DialogHeader>
                {status.isPending ? <Skeleton className="h-20" /> : !status.data?.connected ? (
                    <div className="rounded-md border p-3 text-sm">
                        <p>{status.data?.message ?? "Your organization has not connected Figma yet."}</p>
                        <Button asChild variant="link" className="h-auto px-0"><Link to={Routes.admin.integrations}>Open Admin → Integrations</Link></Button>
                        <p className="mt-2 text-xs text-muted-foreground">You can still import a .fig file (Figma → File → Save local copy) from the board menu.</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="space-y-1">
                            <Label htmlFor="figma-url">Figma link</Label>
                            <Input id="figma-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.figma.com/design/…" autoFocus />
                        </div>
                        {boardId && canEdit && <label className="flex items-center justify-between text-sm">Add to this board as new pages<Switch checked={intoThis} onCheckedChange={setIntoThis} /></label>}
                        {err && (
                            <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive">
                                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                                <span>{err.message}{err.code === "figma_not_connected" && <> · <Link to={Routes.admin.integrations} className="underline">Connect Figma</Link></>}</span>
                            </div>
                        )}
                        {report && (
                            <div className="rounded-md bg-muted/60 p-2 text-xs">
                                <div>{report.file_name}: {report.pages} pages, {report.nodes} layers, {report.images.stored} images</div>
                                {report.fonts_substituted.length > 0 && <div className="text-muted-foreground">Fonts replaced: {report.fonts_substituted.join(", ")}</div>}
                                {Object.keys(report.unsupported).length > 0 && <div className="text-muted-foreground">Not kept: {Object.entries(report.unsupported).map(([k, v]) => `${k} ×${v}`).join(", ")}</div>}
                                {report.warnings.map((w) => <div key={w} className="text-muted-foreground">{w}</div>)}
                            </div>
                        )}
                    </div>
                )}
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                    {status.data?.connected && <Button disabled={!valid || imp.isPending} onClick={() => void run()}>{imp.isPending && <Loader2 className="size-4 animate-spin" />}Import</Button>}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
