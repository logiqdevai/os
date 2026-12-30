import "@xyflow/react/dist/style.css";
import "./workflow-canvas.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Background, BackgroundVariant, Controls, MiniMap, ReactFlow, ReactFlowProvider, applyNodeChanges, useReactFlow, type Connection, type Edge, type EdgeChange, type NodeChange, type ReactFlowInstance,
} from "@xyflow/react";
import type { BlockLibrary, StepStatus, WorkflowGraph } from "@/features/automation/interfaces/automation.interfaces";
import { blockInfo, newEdgeId, portLabel, portsOf, TRIGGER_ID } from "../graph-model";
import { nodeTypes, type BlockFlowNode } from "./block-node";

interface Props {
    graph: WorkflowGraph;
    library: BlockLibrary | undefined;
    triggerTitle: string;
    triggerSubtitle: string;
    editable?: boolean;
    selectedId?: string | null;
    onSelect?: (id: string | null) => void;
    onChange?: (graph: WorkflowGraph) => void;
    /** Builder: drop a block from the library at a canvas position. */
    onDropBlock?: (type: string, position: { x: number; y: number }) => void;
    problems?: Map<string, string>;
    tested?: Map<string, "ok" | "error">;
    /** Run view. */
    status?: Map<string, { status: StepStatus; runs: number }>;
    firedEdges?: Set<string>;
    onInit?: (rf: ReactFlowInstance<BlockFlowNode>) => void;
    /** Change it to refit the view (e.g. after "Tidy"). */
    fitSignal?: number;
    className?: string;
}

/** The workflow graph on an xyflow canvas: nodes from the graph, edges labelled with their port. */
function CanvasInner({ graph, library, triggerTitle, triggerSubtitle, editable, selectedId, onSelect, onChange, onDropBlock, problems, tested, status, firedEdges, onInit, fitSignal, className }: Props) {
    const { screenToFlowPosition, fitView } = useReactFlow();
    // Keep new blocks in view: refit when a block is added.
    const count = useRef(graph.nodes.length);
    useEffect(() => {
        if (graph.nodes.length > count.current) requestAnimationFrame(() => void fitView({ padding: 0.25, maxZoom: 1, duration: 200 }));
        count.current = graph.nodes.length;
    }, [graph.nodes.length, fitView]);
    useEffect(() => {
        if (fitSignal) requestAnimationFrame(() => void fitView({ padding: 0.25, maxZoom: 1, duration: 300 }));
    }, [fitSignal, fitView]);
    const byId = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n])), [graph.nodes]);

    const derived: BlockFlowNode[] = useMemo(
        () =>
            graph.nodes.map((n) => {
                const info = blockInfo(n.type, library);
                const block = library?.blocks.find((b) => b.key === n.type);
                const isTrigger = n.id === TRIGGER_ID;
                return {
                    id: n.id,
                    type: "block",
                    position: n.position ?? { x: 0, y: 0 },
                    selected: n.id === selectedId,
                    deletable: editable && !isTrigger,
                    data: {
                        node: n,
                        title: isTrigger ? triggerTitle : n.name || info.name,
                        subtitle: isTrigger ? triggerSubtitle : n.name ? info.name : n.id,
                        category: info.category,
                        ports: portsOf(n, block),
                        destructive: info.destructive,
                        problem: problems?.get(n.id) ?? (!info.known ? "Unknown block" : !info.can_use ? "You lack the permission this block needs" : null),
                        status: status?.get(n.id)?.status ?? null,
                        runs: status?.get(n.id)?.runs,
                        tested: tested?.get(n.id) ?? null,
                    },
                };
            }),
        [graph.nodes, library, selectedId, editable, triggerTitle, triggerSubtitle, problems, status, tested],
    );

    // xyflow keeps per-node state (measured size, dragging) that the graph doesn't carry. Keep it in local state and
    // merge the graph in, so nodes stay measured (unmeasured nodes are hidden) and a drag isn't reset mid-move.
    const [nodes, setNodes] = useState<BlockFlowNode[]>(derived);
    const nodesRef = useRef(nodes);
    nodesRef.current = nodes;
    useEffect(() => {
        setNodes((prev) => {
            const old = new Map(prev.map((n) => [n.id, n]));
            return derived.map((n) => {
                const p = old.get(n.id);
                if (!p) return n;
                return { ...n, measured: p.measured, width: p.width, height: p.height, dragging: p.dragging, position: p.dragging ? p.position : n.position };
            });
        });
    }, [derived]);

    const edges: Edge[] = useMemo(
        () =>
            graph.edges.map((e) => {
                const port = e.source_port ?? "out";
                const label = portLabel(port, byId.get(e.source));
                return {
                    id: e.id,
                    source: e.source,
                    sourceHandle: port,
                    target: e.target,
                    label: label || undefined,
                    animated: firedEdges?.has(e.id) ?? false,
                    className: firedEdges?.has(e.id) ? "run-path" : undefined,
                    deletable: editable,
                };
            }),
        [graph.edges, byId, firedEdges, editable],
    );

    const onNodesChange = useCallback(
        (changes: NodeChange<BlockFlowNode>[]) => {
            const sel = changes.find((c) => c.type === "select" && c.selected);
            if (sel && sel.type === "select") onSelect?.(sel.id);
            // Removals go through the graph; everything else (size, drag moves, selection) is applied locally.
            const local = changes.filter((c) => c.type !== "remove" && (editable || c.type !== "position"));
            const next = applyNodeChanges(local, nodesRef.current);
            nodesRef.current = next;
            setNodes(next);
            if (!editable || !onChange) return;
            const removed = new Set(changes.filter((c) => c.type === "remove").map((c) => c.id));
            removed.delete(TRIGGER_ID);
            // Commit positions once a drag ends (not on every mouse move).
            const dropped = changes.some((c) => c.type === "position" && c.dragging === false);
            if (!removed.size && !dropped) return;
            const pos = new Map(next.map((n) => [n.id, n.position]));
            onChange({
                nodes: graph.nodes.filter((n) => !removed.has(n.id)).map((n) => ({ ...n, position: pos.get(n.id) ?? n.position })),
                edges: graph.edges.filter((e) => !removed.has(e.source) && !removed.has(e.target)),
            });
            if (selectedId && removed.has(selectedId)) onSelect?.(null);
        },
        [editable, onChange, onSelect, graph, selectedId],
    );

    const onEdgesChange = useCallback(
        (changes: EdgeChange[]) => {
            if (!editable || !onChange) return;
            const removed = new Set(changes.filter((c) => c.type === "remove").map((c) => (c as { id: string }).id));
            if (removed.size) onChange({ ...graph, edges: graph.edges.filter((e) => !removed.has(e.id)) });
        },
        [editable, onChange, graph],
    );

    const onConnect = useCallback(
        (c: Connection) => {
            if (!editable || !onChange || !c.source || !c.target || c.source === c.target) return;
            const port = c.sourceHandle ?? "out";
            if (graph.edges.some((e) => e.source === c.source && (e.source_port ?? "out") === port && e.target === c.target)) return;
            onChange({ ...graph, edges: [...graph.edges, { id: newEdgeId(graph), source: c.source, ...(port !== "out" ? { source_port: port } : {}), target: c.target }] });
        },
        [editable, onChange, graph],
    );

    return (
        <div
            className={className ? `workflow-canvas ${className}` : "workflow-canvas h-full w-full"}
            onDragOver={(e) => { if (editable) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } }}
        >
            <ReactFlow<BlockFlowNode>
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onPaneClick={() => onSelect?.(null)}
                onInit={onInit}
                nodesDraggable={editable}
                zoomOnScroll={editable}
                preventScrolling={editable}
                nodesConnectable={editable}
                elementsSelectable
                deleteKeyCode={editable ? ["Backspace", "Delete"] : null}
                fitView
                fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
                minZoom={0.2}
                proOptions={{ hideAttribution: true }}
                onDrop={(e) => {
                    const type = e.dataTransfer.getData("application/x-workflow-block");
                    if (!type || !onDropBlock) return;
                    e.preventDefault();
                    onDropBlock(type, screenToFlowPosition({ x: e.clientX, y: e.clientY }));
                }}
            >
                <Background variant={BackgroundVariant.Dots} gap={18} size={1} />
                <Controls showInteractive={false} />
                {editable && <MiniMap pannable zoomable className="!hidden xl:!block" />}
            </ReactFlow>
        </div>
    );
}

export function WorkflowCanvas(props: Props) {
    return (
        <ReactFlowProvider>
            <CanvasInner {...props} />
        </ReactFlowProvider>
    );
}
