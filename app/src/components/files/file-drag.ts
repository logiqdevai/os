import { useState, type DragEvent } from "react";
import { usePermissions } from "@/hooks/use-permission";
import { useDropMoveFolder, useFolderTree, useMoveDocument } from "@/features/files/hooks/use-files";
import type { FolderNode } from "@/features/files/interfaces/files.interfaces";

/** What is being dragged in the file browser: a file or a folder (system folders cannot be dragged). */
export type FileDragItem =
    | { kind: "document"; id: string; title: string; folder_id: string | null }
    | { kind: "folder"; id: string; name: string; parent_folder_id: string | null };

const MIME = "application/x-lq-file-item";
/** The item being dragged: `dataTransfer` cannot be read during dragover, so drop targets check this copy. */
let dragging: FileDragItem | null = null;

/** `draggable` props for a file row / tile or a folder tile. Returns nothing when the caller may not move it. */
export function useFileDragSource() {
    const p = usePermissions();
    return (item: FileDragItem, enabled = true) => {
        const allowed = enabled && (item.kind === "document" ? p.can("documents.documents.update") : p.can("documents.folders.manage"));
        if (!allowed) return {};
        return {
            draggable: true,
            onDragStart: (e: DragEvent) => {
                dragging = item;
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData(MIME, JSON.stringify(item));
                e.dataTransfer.setData("text/plain", item.kind === "document" ? item.title : item.name);
            },
            onDragEnd: () => { dragging = null; },
        };
    };
}

/** Why `item` cannot be dropped into `target` (null = top level), or null when it can. Mirrors the API checks. */
export function dropBlocker(item: FileDragItem, target: string | null, folders: FolderNode[]): string | null {
    if (item.kind === "document") return item.folder_id === target ? "Already here" : null;
    if (item.parent_folder_id === target) return "Already here";
    if (target === item.id) return "Cannot move a folder into itself";
    const node = target ? folders.find((f) => f.id === target) : null;
    const self = folders.find((f) => f.id === item.id);
    if (node && self && (node.path || "/").startsWith(`${self.path || "/"}${self.id}/`)) return "Cannot move a folder into its own subfolder";
    if (folders.some((f) => f.parent_folder_id === target && f.id !== item.id && f.name.trim().toLocaleLowerCase() === item.name.trim().toLocaleLowerCase())) return "A folder with this name is already there";
    return null;
}

/**
 * Drop target for a folder (or the top level, `null`): highlights while a movable item hovers it and moves the item
 * on drop (file: POST /files/documents/:id/move, folder: POST /files/folders/:id/move; the API checks permissions,
 * scope, cycles and name clashes again).
 */
export function useFolderDropTarget(target: string | null) {
    const tree = useFolderTree();
    const moveDoc = useMoveDocument();
    const moveFolder = useDropMoveFolder();
    const [over, setOver] = useState(false);
    const accepts = (e: DragEvent) => !!dragging && e.dataTransfer.types.includes(MIME) && !dropBlocker(dragging, target, tree.data ?? []);
    return {
        isOver: over,
        props: {
            onDragOver: (e: DragEvent) => { if (!accepts(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (!over) setOver(true); },
            onDragLeave: (e: DragEvent) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) setOver(false); },
            onDrop: (e: DragEvent) => {
                setOver(false);
                const raw = e.dataTransfer.getData(MIME);
                if (!raw) return;
                e.preventDefault();
                e.stopPropagation();
                const item = JSON.parse(raw) as FileDragItem;
                dragging = null;
                if (dropBlocker(item, target, tree.data ?? [])) return;
                if (item.kind === "document") moveDoc.mutate({ id: item.id, folder_id: target });
                else moveFolder.mutate({ id: item.id, parent_folder_id: target });
            },
        },
    };
}

/** True while a file or folder of the browser is being dragged (not files from the computer). */
export const isInternalDrag = (e: DragEvent) => e.dataTransfer.types.includes(MIME);
