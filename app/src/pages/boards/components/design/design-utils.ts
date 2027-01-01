/**
 * Helpers shared by the Figma-style panels (layers, design inspector, prototype, inspect): reading the selection from the
 * live OpenPencil editor and writing changes back as undoable edits. Engine code only; no React.
 */
import { useEffect, useReducer } from "react";
import type { SceneNode } from "@open-pencil/scene-graph";
import type { BoardLive } from "@/pages/boards/engine/board-live";

export type Rgba = { r: number; g: number; b: number; a: number };
export type Node = SceneNode;

/** Re-render on every change of the live board (selection, document, page, viewport). */
export function useLiveVersion(live: BoardLive | null) {
    const [version, bump] = useReducer((v: number) => v + 1, 0);
    useEffect(() => live?.subscribe(bump), [live]);
    return version;
}

export const graphOf = (live: BoardLive) => live.editor.graph as unknown as {
    getNode(id: string): Node | undefined;
    getChildren(id: string): Node[];
    getPages(): Node[];
    getMainComponent(id: string): Node | undefined;
    getAllNodes(): Iterable<Node>;
};

export function selectedNodes(live: BoardLive): Node[] {
    const g = graphOf(live);
    return live.selectedIds().map((id) => g.getNode(id)).filter(Boolean) as Node[];
}

/** The common value of a field across nodes, or "mixed". */
export function common<T>(nodes: Node[], read: (n: Node) => T): T | "mixed" | undefined {
    if (!nodes.length) return undefined;
    const first = read(nodes[0]);
    const same = nodes.every((n) => JSON.stringify(read(n)) === JSON.stringify(first));
    return same ? first : "mixed";
}

/** Apply changes to nodes as ONE undo step (Ctrl+Z undoes the whole change). */
export function updateNodes(live: BoardLive, ids: string[], changes: Partial<Node> | ((n: Node) => Partial<Node>), label = "Edit layer") {
    const ed = live.editor as unknown as {
        recordEdit<T>(o: { label: string; coalesceKey?: string }, run: () => T): T;
        updateNode(id: string, c: Partial<Node>): void;
    };
    const g = graphOf(live);
    ed.recordEdit({ label, coalesceKey: `${label}:${ids.join(",")}` }, () => {
        for (const id of ids) {
            const n = g.getNode(id);
            if (!n) continue;
            ed.updateNode(id, typeof changes === "function" ? changes(n) : changes);
        }
    });
}

/** Run any editor action as one undo step. */
export function recordEdit<T>(live: BoardLive, label: string, run: () => T): T {
    return (live.editor as unknown as { recordEdit<R>(o: { label: string }, run: () => R): R }).recordEdit({ label }, run);
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const hex2 = (v: number) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0");
export const rgbToHex = (c: { r: number; g: number; b: number }) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`.toUpperCase();
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
    const v = hex.trim().replace(/^#/, "");
    const full = v.length === 3 ? v.split("").map((c) => c + c).join("") : v;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
    return { r: parseInt(full.slice(0, 2), 16) / 255, g: parseInt(full.slice(2, 4), 16) / 255, b: parseInt(full.slice(4, 6), 16) / 255 };
}
/** CSS color for a swatch of a document color (user data, so a raw color is right here). */
export const cssRgba = (c: Rgba, opacity = 1) => `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${clamp01((c.a ?? 1) * opacity)})`;

/** Evaluates simple math typed in number fields ("120/2", "8*3+4"), as Figma does. */
export function evalNumber(input: string): number | null {
    const t = input.trim().replace(/,/g, ".");
    if (!t) return null;
    if (!/^[-+*/().\d\s%]+$/.test(t)) return null;
    try {
        // eslint-disable-next-line no-new-func
        const v = Function(`"use strict"; return (${t});`)() as unknown;
        return typeof v === "number" && Number.isFinite(v) ? v : null;
    } catch {
        return null;
    }
}

export const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

const CONTAINERS = new Set(["FRAME", "COMPONENT", "COMPONENT_SET", "INSTANCE", "SECTION", "GROUP"]);
export const isContainer = (n: Node) => CONTAINERS.has(n.type);
export const isFrameLike = (n: Node) => n.type === "FRAME" || n.type === "COMPONENT" || n.type === "COMPONENT_SET" || n.type === "INSTANCE";

/** Plugin data our app keeps on nodes (saved in the document and carried in .fig files). */
export const PLUGIN_ID = "logiqdev.boards";
export function readPluginData<T>(n: Node | undefined, key: string): T | null {
    const entry = n?.pluginData?.find((d) => d.pluginId === PLUGIN_ID && d.key === key);
    if (!entry) return null;
    try { return JSON.parse(entry.value) as T; } catch { return null; }
}
export function withPluginData(n: Node, key: string, value: unknown): Node["pluginData"] {
    const rest = (n.pluginData ?? []).filter((d) => !(d.pluginId === PLUGIN_ID && d.key === key));
    return value === null || value === undefined ? rest : [...rest, { pluginId: PLUGIN_ID, key, value: JSON.stringify(value) }];
}
