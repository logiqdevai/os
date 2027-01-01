import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LayoutTemplate, Plus, Search, Trash2 } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { usePermission } from "@/hooks/use-permission";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { BoardKindFilterOptions, BoardSharedAccessOptions, BoardSortOptions, BoardTabOptions } from "@/config/constants/dropdowns/boards/boards.options";
import { useBoards, useDuplicateBoard, usePurgeBoard, useRestoreBoard, useToggleFavorite, useTrashBoard } from "@/features/boards/hooks/use-boards";
import type { BoardKind, BoardSharedAccess, BoardSummary, BoardTab } from "@/features/boards/interfaces/boards.interfaces";
import { useBoardsTrashPeriod } from "@/features/boards/hooks/use-boards-trash-period";
import { BoardCard } from "@/pages/boards/components/board-card";
import { NewBoardDialog } from "@/pages/boards/components/new-board-dialog";
import { Routes } from "@/routes/routes";

const GRID = "grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";

const DESCRIPTIONS: Record<BoardTab, string> = {
    recent: "Boards you opened lately.",
    mine: "Boards you own.",
    shared: "Boards other people shared with you, your teams, spaces or projects, and boards public to the organization.",
    favorites: "Boards you starred.",
    templates: "Template boards of your organization.",
    trash: "Boards in the trash can be restored for the Boards trash period, then they are deleted permanently.",
    all: "Every board you can open.",
};

/**
 * /boards, /boards/{mine,shared,favorites,templates,trash} — the board browser (21 §4, §12): search
 * (title, or text on boards with "deep"), kind filter, sort, grid of cards; "New board" opens the template gallery.
 * @perm VIEW boards.boards.read · create boards.boards.create · trash/restore boards.boards.delete (owner) · purge the owner or boards.trash.manage
 * @api GET /boards?tab= · POST /boards · PUT /boards/:id/favorite · POST /boards/:id/duplicate · DELETE /boards/:id
 * @mcp boards_boards_list · boards_boards_create · boards_boards_duplicate · boards_boards_delete
 */
export default function BoardsListPage({ tab }: { tab: BoardTab }) {
    const navigate = useNavigate();
    const [sp, setSp] = useSearchParams();
    const [q, setQ] = useState("");
    const debounced = useDebouncedValue(q, 250);
    const [kind, setKind] = useState<BoardKind | "all">("all");
    const [sort, setSort] = useState<string>(tab === "recent" ? "viewed" : "updated");
    const [page, setPage] = useState(1);
    const canCreate = usePermission("boards.boards.create");
    const access = (tab === "shared" ? sp.get("access") : null) as BoardSharedAccess | null;
    const setAccess = (v: BoardSharedAccess) => { setSp((p) => { if (v === "all") p.delete("access"); else p.set("access", v); return p; }, { replace: true }); setPage(1); };
    const boards = useBoards({ tab, ...(access && access !== "all" ? { access } : {}), q: debounced || undefined, deep: debounced ? true : undefined, kind: kind === "all" ? undefined : kind, sort: tab === "recent" ? "viewed" : sort, page, limit: 48 });
    const favorite = useToggleFavorite();
    const duplicate = useDuplicateBoard();
    const trash = useTrashBoard();
    const restore = useRestoreBoard();
    const purge = usePurgeBoard();
    const [trashing, setTrashing] = useState<BoardSummary | null>(null);
    const [purging, setPurging] = useState<BoardSummary | null>(null);
    const trashPeriod = useBoardsTrashPeriod();
    const newOpen = sp.get("new") === "1";
    const setNewOpen = (open: boolean) => setSp((p) => { if (open) p.set("new", "1"); else p.delete("new"); return p; }, { replace: true });

    const title = getDropdownOptionLabel(BoardTabOptions, tab);
    const rows = boards.data?.data ?? [];
    const total = boards.data?.total ?? 0;

    return (
        <Page>
            <PageHeader
                title={tab === "recent" ? "Boards" : title}
                documentTitle={tab === "recent" ? "Boards" : `${title} · Boards`}
                description={tab === "trash" && trashPeriod.days !== undefined ? (trashPeriod.days === null ? "Boards in the trash stay until they are deleted permanently." : `Boards in the trash can be restored ${trashPeriod.restoreFor}, then they are deleted permanently.`) : DESCRIPTIONS[tab]}
                actions={canCreate && tab !== "trash" ? <Button onClick={() => setNewOpen(true)}><Plus className="size-4" />New board</Button> : undefined}
            />
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1 sm:max-w-sm">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search boards and their content" className="pl-8" aria-label="Search boards" />
                </div>
                <div className="flex gap-2">
                    {tab === "shared" && (
                        <Select value={access ?? "all"} onValueChange={(v) => setAccess(v as BoardSharedAccess)}>
                            <SelectTrigger className="w-full sm:w-48" aria-label="Access"><SelectValue /></SelectTrigger>
                            <SelectContent>{BoardSharedAccessOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                    )}
                    <Select value={kind} onValueChange={(v) => { setKind(v as BoardKind | "all"); setPage(1); }}>
                        <SelectTrigger className="w-full sm:w-36" aria-label="Kind"><SelectValue /></SelectTrigger>
                        <SelectContent>{BoardKindFilterOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                    </Select>
                    {tab !== "recent" && (
                        <Select value={sort} onValueChange={setSort}>
                            <SelectTrigger className="w-full sm:w-36" aria-label="Sort"><SelectValue /></SelectTrigger>
                            <SelectContent>{BoardSortOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                        </Select>
                    )}
                </div>
            </div>

            {boards.isPending ? (
                <div className={GRID}>{Array.from({ length: 8 }).map((_, i) => <div key={i} className="rounded-xl border"><Skeleton className="aspect-[16/10] w-full rounded-b-none rounded-t-xl" /><div className="space-y-2 p-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/3" /></div></div>)}</div>
            ) : boards.isError ? (
                <ErrorState error={boards.error} onRetry={() => boards.refetch()} card />
            ) : rows.length === 0 ? (
                <EmptyState
                    card
                    icon={tab === "trash" ? Trash2 : LayoutTemplate}
                    title={debounced ? "No boards match" : tab === "trash" ? "The trash is empty" : tab === "templates" ? "No organization templates yet" : "No boards here yet"}
                    description={debounced ? "Try another search." : tab === "templates" ? "Open a board and turn on “Use as template” in its menu." : tab === "trash" ? undefined : "Create a whiteboard, diagram or design file."}
                    action={canCreate && !debounced && !["trash", "templates"].includes(tab) ? <Button onClick={() => setNewOpen(true)}><Plus className="size-4" />New board</Button> : undefined}
                />
            ) : (
                <>
                    <div className={GRID}>
                        {rows.map((b) => (
                            <BoardCard
                                key={b.id}
                                board={b}
                                onFavorite={(x) => favorite.mutate({ id: x.id, favorite: !x.is_favorite })}
                                onDuplicate={canCreate ? async (x) => { const d = await duplicate.mutateAsync({ id: x.id }); navigate(Routes.boards.board(d.id)); } : undefined}
                                onTrash={(x) => setTrashing(x)}
                                onRestore={(x) => restore.mutate(x.id)}
                                onPurge={(x) => setPurging(x)}
                            />
                        ))}
                    </div>
                    {total > rows.length * page || page > 1 ? (
                        <div className="mt-6 flex items-center justify-center gap-2">
                            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                            <span className="text-sm text-muted-foreground">Page {page} of {Math.max(1, Math.ceil(total / 48))}</span>
                            <Button variant="outline" size="sm" disabled={page >= Math.ceil(total / 48)} onClick={() => setPage((p) => p + 1)}>Next</Button>
                        </div>
                    ) : null}
                </>
            )}

            <NewBoardDialog open={newOpen} onOpenChange={setNewOpen} />
            <ConfirmationDialog
                isOpen={!!trashing}
                onClose={() => setTrashing(null)}
                onConfirm={async () => { if (trashing) await trash.mutateAsync(trashing.id); setTrashing(null); }}
                title="Move to trash?"
                description={`“${trashing?.title}” moves to the Boards trash. You can restore it ${trashPeriod.restoreFor}.`}
                confirmText="Move to trash"
                variant="destructive"
                isLoading={trash.isPending}
            />
            <ConfirmationDialog
                isOpen={!!purging}
                onClose={() => setPurging(null)}
                onConfirm={async () => { if (purging) await purge.mutateAsync(purging.id); setPurging(null); }}
                title="Delete permanently?"
                description={`“${purging?.title}”, its versions and comments are deleted. This cannot be undone.`}
                confirmText="Delete permanently"
                variant="destructive"
                isLoading={purge.isPending}
            />
        </Page>
    );
}
