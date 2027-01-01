/**
 * Prototype model (21 §7 "Prototyping and presentation"). OpenPencil has no prototype reactions, so interactions live in
 * each layer's plugin data (plugin `logiqdev.boards`): they sync live, export with `.fig` plugin data and undo with the
 * layer. Flow starting points and speaker notes are plugin data of the frame.
 */
import type { BoardLive } from "@/pages/boards/engine/board-live";
import { graphOf, isFrameLike, readPluginData, recordEdit, withPluginData, type Node } from "./design-utils";

export type TriggerType = "ON_CLICK" | "ON_HOVER" | "ON_PRESS" | "AFTER_DELAY" | "ON_KEY";
export type ActionType = "NAVIGATE" | "OPEN_OVERLAY" | "SWAP_OVERLAY" | "CLOSE_OVERLAY" | "BACK" | "SCROLL_TO" | "OPEN_URL";
export type TransitionType = "INSTANT" | "DISSOLVE" | "MOVE_IN" | "PUSH" | "SLIDE_IN" | "SMART_ANIMATE";

export interface Interaction {
    id: string;
    trigger: { type: TriggerType; delay_ms?: number; key?: string };
    action: { type: ActionType; destination_id?: string | null; url?: string };
    transition: { type: TransitionType; direction?: "LEFT" | "RIGHT" | "UP" | "DOWN"; duration_ms: number; easing: string };
}

const KEY_INTERACTIONS = "interactions";
const KEY_FLOW = "flow_start";
const KEY_NOTES = "speaker_notes";

export const newInteraction = (destination: string | null): Interaction => ({
    id: crypto.randomUUID?.() ?? Math.random().toString(36).slice(2),
    trigger: { type: "ON_CLICK" },
    action: { type: "NAVIGATE", destination_id: destination },
    transition: { type: "DISSOLVE", duration_ms: 300, easing: "ease-out" },
});

export function interactionsOf(n: Node): Interaction[] {
    const v = readPluginData<Interaction[]>(n, KEY_INTERACTIONS);
    return Array.isArray(v) ? v : [];
}

export function setInteractions(live: BoardLive, nodeId: string, list: Interaction[]) {
    const n = graphOf(live).getNode(nodeId);
    if (!n) return;
    recordEdit(live, "Edit interaction", () => (live.editor as unknown as { updateNode(id: string, c: unknown): void }).updateNode(nodeId, { pluginData: withPluginData(n, KEY_INTERACTIONS, list.length ? list : null) }));
}

export const flowName = (n: Node) => readPluginData<string>(n, KEY_FLOW);
export function setFlowStart(live: BoardLive, nodeId: string, name: string | null) {
    const n = graphOf(live).getNode(nodeId);
    if (n) recordEdit(live, name ? "Add flow" : "Remove flow", () => (live.editor as unknown as { updateNode(id: string, c: unknown): void }).updateNode(nodeId, { pluginData: withPluginData(n, KEY_FLOW, name) }));
}

export const speakerNotes = (n: Node) => readPluginData<string>(n, KEY_NOTES) ?? "";
export function setSpeakerNotes(live: BoardLive, nodeId: string, notes: string) {
    const n = graphOf(live).getNode(nodeId);
    if (n) recordEdit(live, "Speaker notes", () => (live.editor as unknown as { updateNode(id: string, c: unknown): void }).updateNode(nodeId, { pluginData: withPluginData(n, KEY_NOTES, notes.trim() ? notes : null) }));
}

/** Top-level frames of a page (prototype screens / slides), in reading order (top-to-bottom, left-to-right). */
export function screensOf(live: BoardLive, pageId: string): Node[] {
    const g = graphOf(live);
    const out: Node[] = [];
    for (const c of g.getChildren(pageId)) {
        if (!c.visible) continue;
        if (isFrameLike(c)) out.push(c);
        else if (c.type === "SECTION") for (const s of g.getChildren(c.id)) if (s.visible && isFrameLike(s)) out.push(s);
    }
    return out.sort((a, b) => (Math.abs(a.y - b.y) > 40 ? a.y - b.y : a.x - b.x));
}

/** The top-level frame a layer belongs to (a prototype screen), or null. */
export function screenOf(live: BoardLive, n: Node): Node | null {
    const g = graphOf(live);
    let cur: Node | undefined = n;
    let found: Node | null = null;
    while (cur && cur.type !== "CANVAS") {
        const parent: Node | undefined = cur.parentId ? g.getNode(cur.parentId) : undefined;
        if (isFrameLike(cur) && (parent?.type === "CANVAS" || parent?.type === "SECTION")) found = cur;
        cur = parent;
    }
    return found;
}

/** Flow starting points of a page. */
export const flowsOf = (live: BoardLive, pageId: string) => screensOf(live, pageId).filter((f) => flowName(f)).map((f) => ({ id: f.id, name: flowName(f)! }));
