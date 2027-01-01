import { Link } from "react-router-dom";
import { FolderInput, Lock, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { FolderGlyph } from "@/components/files/files-ui";
import { useFileDragSource, useFolderDropTarget } from "@/components/files/file-drag";
import type { FolderNode } from "@/features/files/interfaces/files.interfaces";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";
import type { FolderRef } from "@/pages/files/components/folder-dialogs";

interface FolderTileProps {
    folder: FolderNode;
    /** `grid`: large Drive-like tile; `list`: compact row above the file table. */
    variant: "grid" | "list";
    canManage: boolean;
    onRename: (f: FolderRef) => void;
    onMove: (f: FolderRef) => void;
    onDelete: (f: FolderRef) => void;
}

/**
 * A subfolder in the browser: opens the folder, accepts dropped files and folders, can itself be dragged onto another
 * folder. System folders (created by the app) show a cog icon and a "System" badge and cannot be renamed, moved or deleted.
 * @perm rename / move / delete documents.folders.manage · drop a file documents.documents.update
 */
export function FolderTile({ folder, variant, canManage, onRename, onMove, onDelete }: FolderTileProps) {
    const drop = useFolderDropTarget(folder.id);
    const drag = useFileDragSource();
    const ref: FolderRef = { id: folder.id, name: folder.name, parent_folder_id: folder.parent_folder_id };
    const count = [folder._count.children ? `${folder._count.children} folder${folder._count.children === 1 ? "" : "s"}` : null, `${folder._count.documents} file${folder._count.documents === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
    const menu = canManage && !folder.is_system && (
        <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" className="shrink-0" aria-label={`Actions for folder ${folder.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onRename(ref)}><Pencil /> Rename…</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onMove(ref)}><FolderInput /> Move to…</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => onDelete(ref)}><Trash2 /> Delete folder</DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
    const badges = (
        <>
            {folder.is_system && (
                <Tooltip>
                    <TooltipTrigger asChild><span><Badge variant="info">System</Badge></span></TooltipTrigger>
                    <TooltipContent>Created by the app. It cannot be renamed, moved or deleted.</TooltipContent>
                </Tooltip>
            )}
            {folder.legal_hold && <Lock className="size-3.5 shrink-0 text-danger" aria-label="Legal hold" />}
        </>
    );
    const shell = cn(
        "group flex rounded-lg border bg-card text-[13px] transition-colors",
        drop.isOver ? "border-info bg-info-soft ring-2 ring-info/40" : folder.is_system ? "border-info/40 hover:bg-secondary" : "border-border hover:bg-secondary",
    );

    if (variant === "list") {
        return (
            <div {...drop.props} {...drag({ kind: "folder", ...ref }, !folder.is_system)} className={cn(shell, "items-center")}>
                <Link to={`${Routes.files.root}?folder=${folder.id}`} draggable={false} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5">
                    <FolderGlyph folder={folder} />
                    <span className="min-w-0 flex-1 truncate text-foreground">{folder.name}</span>
                    {badges}
                    <span className="text-xs tabular text-muted-foreground">{folder._count.documents}</span>
                </Link>
                {menu && <div className="mr-1">{menu}</div>}
            </div>
        );
    }
    return (
        <div {...drop.props} {...drag({ kind: "folder", ...ref }, !folder.is_system)} className={cn(shell, "flex-col")}>
            <Link to={`${Routes.files.root}?folder=${folder.id}`} draggable={false} className={cn("flex aspect-[4/3] items-center justify-center rounded-t-lg", folder.is_system ? "bg-info-soft" : "bg-secondary/60")} aria-label={`Open folder ${folder.name}`}>
                <FolderGlyph folder={folder} className="size-14" />
            </Link>
            <div className="flex items-start gap-1 p-2">
                <Link to={`${Routes.files.root}?folder=${folder.id}`} draggable={false} className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5"><span className="truncate font-medium text-foreground">{folder.name}</span>{badges}</div>
                    <div className="truncate text-xs text-muted-foreground">{count}</div>
                </Link>
                {menu}
            </div>
        </div>
    );
}
