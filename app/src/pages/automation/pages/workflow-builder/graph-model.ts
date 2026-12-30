import type { BlockEntry, BlockLibrary, GraphEdge, GraphNode, TriggerEntry, WorkflowGraph } from "@/features/automation/interfaces/automation.interfaces";

export const TRIGGER_ID = "trigger";
export const LOOP_TYPE = "logic.loop";
export const TOOL_PREFIX = "tool.";

export const emptyGraph = (): WorkflowGraph => ({ nodes: [{ id: TRIGGER_ID, type: "trigger", inputs: {}, position: { x: 0, y: 0 } }], edges: [] });

/** Label of an output port on the canvas. */
export function portLabel(port: string, node?: GraphNode): string {
    if (port.startsWith("case:")) {
        const key = port.slice(5);
        const c = (node?.inputs.cases as { key: string; label?: string }[] | undefined)?.find((x) => x.key === key);
        return c?.label || key;
    }
    const labels: Record<string, string> = {
        out: "", true: "Yes", false: "No", default: "Otherwise", each: "Each item", done: "Done", approved: "Approved", rejected: "Rejected",
        timeout: "Timed out", low_confidence: "Unsure", error: "On error",
    };
    return labels[port] ?? port;
}

/** Output ports of a node (Switch ports come from its cases; "error" when on_error is "route"). */
export function portsOf(node: GraphNode, block: BlockEntry | undefined): string[] {
    if (node.type === "trigger") return ["out"];
    let ports: string[];
    if (node.type.startsWith(TOOL_PREFIX)) ports = ["out"];
    else if (node.type === "logic.switch") ports = [...((node.inputs.cases as { key: string }[] | undefined) ?? []).map((c) => `case:${c.key}`), "default"];
    else ports = block?.ports ?? ["out"];
    if (node.type === "logic.stop") ports = [];
    return node.on_error === "route" ? [...ports, "error"] : ports;
}

/** Display info of a block type (built-in, curated, or an MCP tool). */
export function blockInfo(type: string, lib: BlockLibrary | undefined): { name: string; description: string; category: string; module: string; destructive: boolean; can_use: boolean; known: boolean } {
    if (type === "trigger") return { name: "Trigger", description: "", category: "trigger", module: "", destructive: false, can_use: true, known: true };
    if (type.startsWith(TOOL_PREFIX)) {
        const t = lib?.tools.find((x) => x.key === type);
        return { name: t?.name ?? type.slice(TOOL_PREFIX.length), description: t?.description ?? "", category: "module", module: t?.module ?? "", destructive: !!t?.is_destructive, can_use: t?.can_use ?? true, known: !!t || !lib };
    }
    const b = lib?.blocks.find((x) => x.key === type);
    return { name: b?.name ?? type, description: b?.description ?? "", category: b?.category ?? "module", module: b?.module ?? "", destructive: !!(b?.is_destructive || b?.is_customer_facing), can_use: b?.can_use ?? true, known: !!b || !lib };
}

/** Node id from a block name: lowercase, digits and _, unique in the graph. */
export function newNodeId(graph: WorkflowGraph, type: string): string {
    const base = (type.split(".").pop() ?? "step").replace(/[^a-z0-9_]/g, "_").replace(/^_+/, "").slice(0, 30) || "step";
    let id = base;
    for (let i = 2; graph.nodes.some((n) => n.id === id) || id === TRIGGER_ID; i++) id = `${base}_${i}`;
    return id;
}

export function newEdgeId(graph: WorkflowGraph): string {
    let i = graph.edges.length + 1;
    while (graph.edges.some((e) => e.id === `e${i}`)) i++;
    return `e${i}`;
}

/** Default inputs of a block from its field defaults. */
export function defaultInputs(block: BlockEntry | undefined): Record<string, unknown> {
    const inputs: Record<string, unknown> = {};
    block?.fields.forEach((f) => { if (f.default !== undefined) inputs[f.key] = f.default; });
    return inputs;
}

/** Nodes that can run before `nodeId` (all ancestors), and whether it sits inside a loop body. */
export function upstreamOf(graph: WorkflowGraph, nodeId: string): { ancestors: GraphNode[]; loops: GraphNode[] } {
    const incoming = new Map<string, GraphEdge[]>();
    graph.edges.forEach((e) => incoming.set(e.target, [...(incoming.get(e.target) ?? []), e]));
    const seen = new Set<string>();
    const loops = new Map<string, GraphNode>();
    const stack = [nodeId];
    while (stack.length) {
        const id = stack.pop() as string;
        for (const e of incoming.get(id) ?? []) {
            const src = graph.nodes.find((n) => n.id === e.source);
            if (src?.type === LOOP_TYPE && (e.source_port ?? "out") === "each") loops.set(src.id, src);
            if (!seen.has(e.source)) { seen.add(e.source); stack.push(e.source); }
        }
    }
    return { ancestors: graph.nodes.filter((n) => seen.has(n.id) && n.id !== nodeId), loops: [...loops.values()] };
}

export interface VariableOption {
    path: string;
    label: string;
    group: string;
    example?: unknown;
}

/** Flatten an example value into dotted paths (2 levels deep, arrays by their first item). */
function flatten(value: unknown, prefix: string, out: { path: string; example: unknown }[], depth = 0) {
    if (depth > 3 || out.length > 60) return;
    if (value && typeof value === "object" && !Array.isArray(value)) {
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            const p = `${prefix}.${k}`;
            out.push({ path: p, example: v });
            if (v && typeof v === "object") flatten(Array.isArray(v) ? v[0] : v, Array.isArray(v) ? `${p}.0` : p, out, depth + 1);
        }
    }
}

/** First item of a loop's list when `items` is `{{steps.<id>.output.<path>}}` and that block has a pinned sample. */
function itemFromUpstream(graph: WorkflowGraph, loop: GraphNode): unknown {
    const m = /^\s*\{\{\s*steps\.([a-z0-9_]+)\.output((?:\.[A-Za-z0-9_]+)*)\s*\}\}\s*$/.exec(String(loop.inputs.items ?? ""));
    if (!m) return undefined;
    let value: unknown = graph.nodes.find((n) => n.id === m[1])?.sample;
    for (const key of m[2].split(".").filter(Boolean)) value = value && typeof value === "object" ? (value as Record<string, unknown>)[key] : undefined;
    return Array.isArray(value) ? value[0] : undefined;
}

/** Variables a node can use: the trigger event, outputs of earlier blocks (pinned test output or the block's example), loop item. */
export function variablesFor(graph: WorkflowGraph, nodeId: string, lib: BlockLibrary | undefined, trigger: TriggerEntry | undefined): VariableOption[] {
    const vars: VariableOption[] = [
        { path: "event.entity_id", label: "Record id", group: "Trigger" },
        { path: "event.actor_membership_id", label: "Who did it", group: "Trigger" },
        { path: "event.occurred_at", label: "When", group: "Trigger" },
        ...(trigger?.fields ?? []).map((f) => ({ path: `event.payload.${f.path}`, label: f.label, group: "Trigger" })),
        { path: "now", label: "Now", group: "Trigger" },
    ];
    const seenTrigger = new Set(vars.map((v) => v.path));
    const sample = trigger?.sample_payload;
    if (sample) {
        const flat: { path: string; example: unknown }[] = [];
        flatten(sample, "event.payload", flat);
        flat.forEach((f) => { if (!seenTrigger.has(f.path)) vars.push({ path: f.path, label: f.path.replace("event.payload.", ""), group: "Trigger", example: f.example }); });
    }
    const { ancestors, loops } = upstreamOf(graph, nodeId);
    loops.forEach((l) => {
        vars.push({ path: "item", label: `Current item (${l.name ?? l.id})`, group: "Loop" }, { path: "index", label: "Item number (0-based)", group: "Loop" });
        const sampleItem = (l.sample as { first_item?: unknown } | undefined)?.first_item ?? itemFromUpstream(graph, l);
        if (sampleItem) {
            const flat: { path: string; example: unknown }[] = [];
            flatten(sampleItem, "item", flat);
            flat.forEach((f) => vars.push({ path: f.path, label: f.path, group: "Loop", example: f.example }));
        }
    });
    ancestors.filter((n) => n.id !== TRIGGER_ID).forEach((n) => {
        const info = blockInfo(n.type, lib);
        const group = n.name || info.name;
        const base = `steps.${n.id}.output`;
        vars.push({ path: base, label: "Whole output", group });
        const example = n.sample ?? lib?.blocks.find((b) => b.key === n.type)?.output_example;
        if (example) {
            const flat: { path: string; example: unknown }[] = [];
            flatten(example, base, flat);
            flat.forEach((f) => vars.push({ path: f.path, label: f.path.slice(base.length + 1), group, example: f.example }));
        } else vars.push({ path: `${base}.id`, label: "id", group });
    });
    return vars;
}

/** Problems that keep a graph from saving (structure the server would refuse). */
export function graphIssues(graph: WorkflowGraph, lib: BlockLibrary | undefined): string[] {
    const list: string[] = [];
    const ids = new Set<string>();
    for (const n of graph.nodes) {
        if (!/^[a-z][a-z0-9_]{0,39}$/.test(n.id)) list.push(`Block id “${n.id}” must use lowercase letters, digits and _`);
        if (ids.has(n.id)) list.push(`Two blocks share the id “${n.id}”`);
        ids.add(n.id);
    }
    if (graph.nodes.filter((n) => n.type === "trigger").length !== 1) list.push("The workflow needs exactly one trigger");
    for (const n of graph.nodes) {
        if (n.type === "trigger" || n.disabled) continue;
        const block = lib?.blocks.find((b) => b.key === n.type);
        if (!block) continue;
        for (const f of block.fields) {
            if (!f.required || f.type === "conditions") continue;
            if (f.show_when && !f.show_when.values.includes(n.inputs[f.show_when.key])) continue;
            const v = n.inputs[f.key];
            if (v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) list.push(`${n.name || block.name}: ${f.label} is required`);
        }
        if (n.type === "flow.approval" && !n.inputs.policy_id && !n.inputs.approver_membership_id) list.push(`${n.name || block.name}: choose an approval policy or an approver`);
    }
    return list;
}

/** Simple left-to-right layout (BFS depth = column) for graphs without positions. */
export function autoLayout(graph: WorkflowGraph): WorkflowGraph {
    const COL = 300;
    const ROW = 130;
    const ids = graph.nodes.map((n) => n.id);
    const out = new Map<string, { target: string; rank: number }[]>(ids.map((id) => [id, []]));
    const preds = new Map<string, string[]>(ids.map((id) => [id, []]));
    graph.edges.forEach((e, i) => {
        if (!out.has(e.source) || !preds.has(e.target)) return;
        out.get(e.source)!.push({ target: e.target, rank: i });
        preds.get(e.target)!.push(e.source);
    });
    // Longest-path layering (the graph is acyclic): a block sits one column right of its furthest parent.
    const depth = new Map<string, number>();
    const indeg = new Map(ids.map((id) => [id, preds.get(id)!.length]));
    const queue = ids.filter((id) => indeg.get(id) === 0).sort((a, b) => (a === TRIGGER_ID ? -1 : b === TRIGGER_ID ? 1 : 0));
    queue.forEach((id) => depth.set(id, 0));
    while (queue.length) {
        const id = queue.shift() as string;
        for (const { target } of out.get(id)!) {
            depth.set(target, Math.max(depth.get(target) ?? 0, (depth.get(id) ?? 0) + 1));
            indeg.set(target, indeg.get(target)! - 1);
            if (indeg.get(target) === 0) queue.push(target);
        }
    }
    ids.forEach((id) => { if (!depth.has(id)) depth.set(id, 0); });
    // Order each column by the average slot of the parents (and the port order of the connection), then centre it.
    const layers: string[][] = [];
    ids.forEach((id) => { (layers[depth.get(id)!] ??= []).push(id); });
    const slot = new Map<string, number>();
    layers.forEach((layer, d) => {
        if (!layer) return;
        const key = (id: string) => {
            const ps = preds.get(id)!.filter((p) => slot.has(p));
            if (!ps.length) return d === 0 && id === TRIGGER_ID ? -1e9 : 1e6 + ids.indexOf(id);
            const rank = Math.min(...ps.map((p) => out.get(p)!.find((o) => o.target === id)?.rank ?? 0));
            return ps.reduce((sum, p) => sum + slot.get(p)!, 0) / ps.length + rank / 1e4;
        };
        layer.sort((a, b) => key(a) - key(b));
        layer.forEach((id, i) => slot.set(id, i - (layer.length - 1) / 2));
    });
    return {
        ...graph,
        nodes: graph.nodes.map((n) => ({ ...n, position: { x: depth.get(n.id)! * COL, y: Math.round(slot.get(n.id)! * ROW) } })),
    };
}
