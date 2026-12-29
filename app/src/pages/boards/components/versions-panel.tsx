import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { History, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/states";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { formatDateTime, personName } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { BoardVersionKindOptions } from "@/config/constants/dropdowns/boards/boards.options";
import { useBoardVersions, useCreateVersion, useRestoreVersion, useVersionPreview, versionsKey } from "@/features/boards/hooks/use-boards";
import type { BoardDetail, BoardVersion } from "@/features/boards/interfaces/boards.interfaces";
import { BoardPreview } from "./board-kind-icon";

/**
 * Version history (21 §13): autosaved checkpoints (kept for the organization's retention, 90 days by default), named
 * versions, a read-only preview and restore (the current state is saved first, so a restore can be undone).
 * @perm read boards.boards.read · name / restore boards.boards.update + EDITOR role
 * @api GET/POST /boards/:id/versions · GET /boards/:id/versions/:vid · POST …/restore
 * @mcp boards_versions_list · boards_versions_create · boards_versions_restore
 */
export function VersionsPanel({ board }: { board: BoardDetail }) {
    const qc = useQueryClient();
    const versions = useBoardVersions(board.id);
    const create = useCreateVersion();
    const restore = useRestoreVersion();
    const [naming, setNaming] = useState(false);
    const [name, setName] = useState("");
    const [preview, setPreview] = useState<BoardVersion | null>(null);
    const [restoring, setRestoring] = useState<BoardVersion | null>(null);
    const detail = useVersionPreview(board.id, preview?.id ?? null);
    const canEdit = board.capabilities.can_edit;

    useEffect(() => {
        const onLive = (e: Event) => { if ((e as CustomEvent).detail?.board_id === board.id) void qc.invalidateQueries({ queryKey: versionsKey(board.id) }); };
        window.addEventListener("board:versions", onLive);
        return () => window.removeEventListener("board:versions", onLive);
    }, [board.id, qc]);

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-center gap-2 border-b p-3">
                <div className="text-sm font-semibold">Version history</div>
                {canEdit && <Button size="sm" variant="outline" className="ml-auto" onClick={() => { setName(""); setNaming(true); }}><Plus className="size-4" />Save version</Button>}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {versions.isPending ? (
                    <div className="space-y-2 p-1">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
                ) : (versions.data ?? []).length === 0 ? (
                    <EmptyState compact icon={History} title="No versions yet" description="Versions are saved automatically while people edit, and when the last person leaves." />
                ) : (versions.data ?? []).map((v) => (
                    <button key={v.id} type="button" onClick={() => setPreview(v)} className="flex w-full flex-col items-start rounded-md px-2 py-2 text-left hover:bg-accent">
                        <span className="text-sm font-medium">{v.name ?? formatDateTime(v.created_at)}</span>
                        <span className="text-xs text-muted-foreground">{getDropdownOptionLabel(BoardVersionKindOptions, v.kind)} · {v.name ? `${formatDateTime(v.created_at)} · ` : ""}{v.created_by ? personName(v.created_by.user) : "Automatic"}</span>
                    </button>
                ))}
            </div>

            <Dialog open={naming} onOpenChange={setNaming}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader><DialogTitle>Save a version</DialogTitle><DialogDescription>Named versions are kept until the board is deleted.</DialogDescription></DialogHeader>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Before the workshop" maxLength={120} autoFocus aria-label="Version name" />
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setNaming(false)}>Cancel</Button>
                        <Button disabled={!name.trim() || create.isPending} onClick={async () => { await create.mutateAsync({ id: board.id, name: name.trim() }); setNaming(false); }}>{create.isPending && <Loader2 className="size-4 animate-spin" />}Save</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
                <DialogContent className="sm:max-w-3xl">
                    <DialogHeader>
                        <DialogTitle>{preview?.name ?? (preview ? formatDateTime(preview.created_at) : "")}</DialogTitle>
                        <DialogDescription>Read-only preview of the first page.</DialogDescription>
                    </DialogHeader>
                    {detail.isPending ? <Skeleton className="aspect-[16/10] w-full" /> : <BoardPreview svg={detail.data?.svg} kind={board.kind} className="aspect-[16/10] w-full rounded-lg border bg-background" />}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setPreview(null)}>Close</Button>
                        {canEdit && <Button onClick={() => { setRestoring(preview); setPreview(null); }}>Restore this version</Button>}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmationDialog
                isOpen={!!restoring}
                onClose={() => setRestoring(null)}
                onConfirm={async () => { if (restoring) await restore.mutateAsync({ id: board.id, versionId: restoring.id }); setRestoring(null); }}
                title="Restore this version?"
                description="Everyone on the board sees the restored version. The current state is saved as a version first, so you can go back."
                confirmText="Restore"
                isLoading={restore.isPending}
            />
        </div>
    );
}
