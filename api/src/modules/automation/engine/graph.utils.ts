import { GraphEdge, GraphNode, TRIGGER_NODE_ID, WorkflowGraph } from './rule-definition.types';

export const NODE_ID = /^[a-z][a-z0-9_]{0,39}$/;
export const LOOP_TYPE = 'logic.loop';
export const portOf = (e: GraphEdge) => e.source_port || 'out';

export interface GraphIndex {
    nodes: Map<string, GraphNode>;
    outgoing: Map<string, GraphEdge[]>;
    incoming: Map<string, GraphEdge[]>;
    /** Loop node id → ids of the nodes on its "each" path (nested loops' bodies included). */
    bodies: Map<string, Set<string>>;
    /** Node id → the innermost loop whose body holds it (null = top level). */
    owner: Map<string, string | null>;
}

export function indexGraph(graph: WorkflowGraph): GraphIndex {
    const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
    const outgoing = new Map<string, GraphEdge[]>();
    const incoming = new Map<string, GraphEdge[]>();
    for (const e of graph.edges) {
        if (!nodes.has(e.source) || !nodes.has(e.target)) continue;
        outgoing.set(e.source, [...(outgoing.get(e.source) ?? []), e]);
        incoming.set(e.target, [...(incoming.get(e.target) ?? []), e]);
    }
    const bodies = new Map<string, Set<string>>();
    for (const n of graph.nodes) {
        if (n.type !== LOOP_TYPE) continue;
        const body = new Set<string>();
        const queue = (outgoing.get(n.id) ?? []).filter((e) => portOf(e) === 'each').map((e) => e.target);
        while (queue.length) {
            const id = queue.shift() as string;
            if (body.has(id) || id === n.id) continue;
            body.add(id);
            for (const e of outgoing.get(id) ?? []) queue.push(e.target);
        }
        bodies.set(n.id, body);
    }
    const owner = new Map<string, string | null>();
    for (const n of graph.nodes) {
        let best: string | null = null;
        let size = Infinity;
        for (const [loop, body] of bodies) if (body.has(n.id) && body.size < size) { best = loop; size = body.size; }
        owner.set(n.id, best);
    }
    return { nodes, outgoing, incoming, bodies, owner };
}

/** Nodes a scope runs directly (top level: loopId null). Nodes inside nested loops belong to those loops. */
export function scopeNodeIds(idx: GraphIndex, loopId: string | null): string[] {
    return [...idx.nodes.keys()].filter((id) => id !== TRIGGER_NODE_ID && idx.owner.get(id) === loopId);
}

/** Topological order of the given nodes (Kahn); returns null when they contain a cycle. */
export function topoOrder(idx: GraphIndex, ids: string[]): string[] | null {
    const set = new Set(ids);
    const indeg = new Map(ids.map((id) => [id, 0]));
    for (const id of ids) for (const e of idx.outgoing.get(id) ?? []) if (set.has(e.target)) indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1);
    const queue = ids.filter((id) => indeg.get(id) === 0);
    const order: string[] = [];
    while (queue.length) {
        const id = queue.shift() as string;
        order.push(id);
        for (const e of idx.outgoing.get(id) ?? []) {
            if (!set.has(e.target)) continue;
            const d = (indeg.get(e.target) ?? 0) - 1;
            indeg.set(e.target, d);
            if (d === 0) queue.push(e.target);
        }
    }
    return order.length === ids.length ? order : null;
}

/**
 * Structural checks of a workflow graph (20 §2): unique ids, one trigger, edges between existing nodes on existing
 * ports, no cycles (repeat with "For each" instead), and closed loop bodies (a block on a loop's "each" path can only
 * lead to other blocks of that path).
 */
export function validateGraphStructure(graph: WorkflowGraph, ports: (node: GraphNode) => string[] | null): string[] {
    const errors: string[] = [];
    const ids = new Set<string>();
    for (const n of graph.nodes) {
        if (!NODE_ID.test(n.id)) errors.push(`Block id "${n.id}" must start with a letter and use lowercase letters, digits and _ (max 40)`);
        if (ids.has(n.id)) errors.push(`Two blocks use the id "${n.id}"`);
        ids.add(n.id);
    }
    const triggers = graph.nodes.filter((n) => n.type === 'trigger');
    if (triggers.length !== 1 || triggers[0].id !== TRIGGER_NODE_ID) errors.push('The graph needs exactly one trigger block with the id "trigger"');
    const label = (id: string) => graph.nodes.find((n) => n.id === id)?.name || id;
    const edgeIds = new Set<string>();
    for (const e of graph.edges) {
        if (edgeIds.has(e.id)) errors.push(`Two connections use the id "${e.id}"`);
        edgeIds.add(e.id);
        const src = graph.nodes.find((n) => n.id === e.source);
        if (!src || !ids.has(e.target)) { errors.push(`Connection ${e.id} points to a missing block`); continue; }
        if (e.target === TRIGGER_NODE_ID) errors.push('Nothing can connect into the trigger');
        if (e.source === e.target) errors.push(`"${label(e.source)}" cannot connect to itself`);
        const allowed = src.type === 'trigger' ? ['out'] : ports(src);
        const p = portOf(e);
        if (allowed && p !== 'error' && !allowed.includes(p)) errors.push(`"${label(e.source)}" has no "${p}" output`);
        if (p === 'error' && src.on_error !== 'route') errors.push(`"${label(e.source)}": set "On error" to "Take the error path" to use its error output`);
    }
    if (errors.length) return errors;
    const idx = indexGraph(graph);
    if (!topoOrder(idx, [...idx.nodes.keys()])) errors.push('The workflow has a cycle. Use a "For each" block to repeat steps.');
    for (const [loop, body] of idx.bodies) {
        for (const id of body) {
            for (const e of idx.outgoing.get(id) ?? []) {
                if (!body.has(e.target)) errors.push(`"${label(id)}" is inside the "${label(loop)}" loop and cannot connect to "${label(e.target)}" outside it. Continue after the loop from its "done" output.`);
            }
            for (const e of idx.incoming.get(id) ?? []) {
                if (!body.has(e.source) && !(e.source === loop && portOf(e) === 'each')) errors.push(`"${label(e.source)}" cannot connect into the "${label(loop)}" loop's steps; only the loop's "each" output can.`);
            }
        }
    }
    return [...new Set(errors)];
}

/** Ids of nodes reachable from the trigger (others never run). */
export function reachableFromTrigger(graph: WorkflowGraph): Set<string> {
    const idx = indexGraph(graph);
    const seen = new Set<string>();
    const queue = [TRIGGER_NODE_ID];
    while (queue.length) {
        const id = queue.shift() as string;
        if (seen.has(id)) continue;
        seen.add(id);
        for (const e of idx.outgoing.get(id) ?? []) queue.push(e.target);
    }
    return seen;
}

export const emptyGraph = (): WorkflowGraph => ({ nodes: [{ id: TRIGGER_NODE_ID, type: 'trigger', inputs: {}, position: { x: 0, y: 0 } }], edges: [] });
