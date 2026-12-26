import { useState, type DragEvent, type KeyboardEvent } from "react";

/** Moves the item at `from` to index `to` (returns a new array). */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
    if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
}

/**
 * Reorder a list by native drag and drop, or from the keyboard (focus an item, Alt+↑ / Alt+↓).
 * Spread `itemProps(id)` on each row and style the dragged row with `draggingId` / the drop target with `overId`.
 * `onReorder` receives the new order of ids.
 */
export function useDragReorder({ ids, onReorder, disabled }: { ids: string[]; onReorder: (ids: string[]) => void; disabled?: boolean }) {
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [overId, setOverId] = useState<string | null>(null);

    const move = (id: string, to: number) => {
        const from = ids.indexOf(id);
        const next = moveItem(ids, from, to);
        if (next !== ids) onReorder(next);
    };

    const itemProps = (id: string) =>
        disabled
            ? {}
            : {
                  draggable: true,
                  "aria-roledescription": "sortable item",
                  onDragStart: (e: DragEvent) => {
                      setDraggingId(id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", id);
                  },
                  onDragEnd: () => {
                      setDraggingId(null);
                      setOverId(null);
                  },
                  onDragOver: (e: DragEvent) => {
                      if (!draggingId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (overId !== id) setOverId(id);
                  },
                  onDrop: (e: DragEvent) => {
                      e.preventDefault();
                      if (draggingId && draggingId !== id) move(draggingId, ids.indexOf(id));
                      setDraggingId(null);
                      setOverId(null);
                  },
                  onKeyDown: (e: KeyboardEvent) => {
                      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
                      e.preventDefault();
                      const from = ids.indexOf(id);
                      move(id, e.key === "ArrowUp" ? from - 1 : from + 1);
                  },
              };

    return { itemProps, draggingId, overId };
}
