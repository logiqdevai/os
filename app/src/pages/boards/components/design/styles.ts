/**
 * Shared styles (21 §7 "Styles: color, text, effect and grid styles"), stored the way OpenPencil and Figma store them:
 * one internal node per style on the document's internal page, referenced from layers by fillStyleId / textStyleId /
 * effectStyleId. Creating, applying and detaching are undoable edits that sync to everyone through the live room.
 */
import { createDefaultSourceMetadata } from "@open-pencil/scene-graph/node-defaults";
import { getSharedStyles, internalCanvas, newSharedStyleId, sharedStyleDetachPatch, sharedStyleLayers, sharedStylePatch, SHARED_STYLE_FIELDS } from "@open-pencil/scene-graph/shared-styles";
import type { SceneGraph, SharedStyleKind } from "@open-pencil/scene-graph";
import type { BoardLive } from "@/pages/boards/engine/board-live";
import { recordEdit, type Node } from "./design-utils";

export type StyleKind = Extract<SharedStyleKind, "fill" | "text" | "effect">;
const TYPE: Record<StyleKind, "FILL" | "TEXT" | "EFFECT"> = { fill: "FILL", text: "TEXT", effect: "EFFECT" };

const graph = (live: BoardLive) => live.editor.graph as unknown as SceneGraph;

export function listStyles(live: BoardLive, kind: StyleKind) {
    return getSharedStyles(graph(live), kind) as unknown as { id: string; name: string; description?: string }[];
}

/** The style node behind a style id (to show its swatch / font). */
export function styleNode(live: BoardLive, id: string): Node | undefined {
    return sharedStyleLayers(graph(live)).get(id) as Node | undefined;
}

/** New style from a layer's current values, then applied to the selection. Returns the style id. */
export function createStyleFrom(live: BoardLive, kind: StyleKind, from: Node, name: string, apply: string[]) {
    return recordEdit(live, `Create ${kind} style`, () => {
        const g = graph(live);
        const id = newSharedStyleId();
        const fields = Object.fromEntries((SHARED_STYLE_FIELDS[kind] as readonly string[]).map((f) => [f, structuredClone((from as unknown as Record<string, unknown>)[f])]));
        g.createNode(kind === "text" ? "TEXT" : "RECTANGLE", internalCanvas(g).id, {
            name,
            sharedStyleType: TYPE[kind],
            internalOnly: true,
            ...(kind === "text" ? {} : { fills: [] }),
            effects: [],
            layoutGrids: [],
            ...fields,
            source: { ...createDefaultSourceMetadata(), id },
        } as never);
        applyStyleNoUndo(live, kind, id, apply);
        return id;
    });
}

function applyStyleNoUndo(live: BoardLive, kind: StyleKind, styleId: string, ids: string[]) {
    const g = graph(live);
    const node = sharedStyleLayers(g).get(styleId) ?? null;
    for (const id of ids) {
        const target = g.getNode(id);
        if (!target) continue;
        (live.editor as unknown as { updateNode(id: string, c: unknown): void }).updateNode(id, sharedStylePatch(g, kind, target, styleId, node));
    }
}

export function applyStyle(live: BoardLive, kind: StyleKind, styleId: string, ids: string[]) {
    recordEdit(live, `Apply ${kind} style`, () => applyStyleNoUndo(live, kind, styleId, ids));
}

export function detachStyle(live: BoardLive, kind: StyleKind, ids: string[]) {
    recordEdit(live, `Detach ${kind} style`, () => {
        for (const id of ids) (live.editor as unknown as { updateNode(id: string, c: unknown): void }).updateNode(id, sharedStyleDetachPatch(kind));
    });
}

/** Rename or update a style's values from a layer; every layer using it follows. */
export function renameStyle(live: BoardLive, styleId: string, name: string) {
    const node = styleNode(live, styleId);
    if (node) recordEdit(live, "Rename style", () => (live.editor as unknown as { updateNode(id: string, c: unknown): void }).updateNode(node.id, { name }));
}

export function deleteStyle(live: BoardLive, kind: StyleKind, styleId: string) {
    const g = graph(live);
    const node = styleNode(live, styleId);
    if (!node) return;
    recordEdit(live, "Delete style", () => {
        // Layers keep the look: detach them first, then remove the style node.
        for (const n of g.getAllNodes() as Iterable<Node>) {
            const key = kind === "fill" ? "fillStyleId" : kind === "text" ? "textStyleId" : "effectStyleId";
            if ((n as unknown as Record<string, unknown>)[key] === styleId) (live.editor as unknown as { updateNode(id: string, c: unknown): void }).updateNode(n.id, sharedStyleDetachPatch(kind));
        }
        g.deleteNode(node.id);
    });
}

export const styleRef = (n: Node, kind: StyleKind) => (kind === "fill" ? n.fillStyleId : kind === "text" ? n.textStyleId : n.effectStyleId);
