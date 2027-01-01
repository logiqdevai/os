import { Link } from "react-router-dom";
import { Building2, Copy, Lock, MoreHorizontal, RotateCcw, Star, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { BoardKindFormOptions, BoardVisibilityOptions } from "@/config/constants/dropdowns/boards/boards.options";
import type { BoardSummary } from "@/features/boards/interfaces/boards.interfaces";
import { BoardKindIcon, BoardPreview } from "./board-kind-icon";
import { Routes } from "@/routes/routes";

const VISIBILITY_ICONS = { private: Lock, shared: Users, organization: Building2 } as const;

interface BoardCardProps {
    board: BoardSummary;
    onFavorite?: (b: BoardSummary) => void;
    onDuplicate?: (b: BoardSummary) => void;
    onTrash?: (b: BoardSummary) => void;
    onRestore?: (b: BoardSummary) => void;
    onPurge?: (b: BoardSummary) => void;
}

/**
 * One board in the grid: preview, title, kind, visibility, owner and last edit; actions in the kebab menu.
 * @perm duplicate boards.boards.create (+ role) · trash / restore boards.boards.delete (owner) · purge the owner, or boards.trash.manage
 */
export function BoardCard({ board, onFavorite, onDuplicate, onTrash, onRestore, onPurge }: BoardCardProps) {
    const trashed = !!board.deleted_at;
    const VisIcon = VISIBILITY_ICONS[board.visibility];
    const isOwner = board.my_role === "OWNER";
    const body = (
        <>
            <BoardPreview svg={board.preview_svg} kind={board.kind} className="aspect-[16/10] w-full rounded-t-xl border-b" />
            <div className="flex items-start gap-2.5 p-3">
                <BoardKindIcon kind={board.kind} boxed />
                <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{board.title}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span>{getDropdownOptionLabel(BoardKindFormOptions, board.kind)}</span>
                        <span aria-hidden>·</span>
                        <span className="truncate">{trashed ? `Deleted ${formatRelative(board.deleted_at)}` : board.last_edited_at ? `Edited ${formatRelative(board.last_edited_at)}` : `Created ${formatRelative(board.created_at)}`}</span>
                    </div>
                </div>
            </div>
        </>
    );
    return (
        <div className="group relative flex flex-col rounded-xl border bg-card text-card-foreground shadow-xs transition hover:border-primary/40 hover:shadow-sm">
            {trashed ? <div className="opacity-70">{body}</div> : <Link to={Routes.boards.board(board.id)} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{body}</Link>}
            <div className="flex items-center gap-2 px-3 pb-3">
                {board.owner && <MemberAvatar person={board.owner.user} size="xs" />}
                <Tooltip>
                    <TooltipTrigger asChild>
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><VisIcon className="size-3.5" />{getDropdownOptionLabel(BoardVisibilityOptions, board.visibility)}</span>
                    </TooltipTrigger>
                    <TooltipContent>{board.visibility === "organization" ? "Everyone in the organization can open it" : board.visibility === "shared" ? `Shared with ${board.share_count}` : "Only you"}</TooltipContent>
                </Tooltip>
                {board.space && <span className="truncate rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{board.space.name}</span>}
                <div className="ml-auto flex items-center">
                    {!trashed && onFavorite && (
                        <Button variant="ghost" size="icon" className={cn("size-7", !board.is_favorite && "opacity-60 md:opacity-0 md:group-hover:opacity-100")} aria-label={board.is_favorite ? "Remove from favorites" : "Add to favorites"} onClick={() => onFavorite(board)}>
                            <Star className={cn("size-4", board.is_favorite && "fill-[color:var(--chart-4)] text-[color:var(--chart-4)]")} />
                        </Button>
                    )}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="size-7" aria-label="Board actions"><MoreHorizontal className="size-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            {trashed ? (
                                <>
                                    {onRestore && <DropdownMenuItem onClick={() => onRestore(board)}><RotateCcw className="size-4" />Restore</DropdownMenuItem>}
                                    {onPurge && <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onPurge(board)}><Trash2 className="size-4" />Delete permanently</DropdownMenuItem>}
                                </>
                            ) : (
                                <>
                                    <DropdownMenuItem asChild><Link to={Routes.boards.board(board.id)}>Open</Link></DropdownMenuItem>
                                    {onDuplicate && <DropdownMenuItem onClick={() => onDuplicate(board)}><Copy className="size-4" />Duplicate</DropdownMenuItem>}
                                    {onTrash && isOwner && (
                                        <>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onTrash(board)}><Trash2 className="size-4" />Move to trash</DropdownMenuItem>
                                        </>
                                    )}
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>
        </div>
    );
}
