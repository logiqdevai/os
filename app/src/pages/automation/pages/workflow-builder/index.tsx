import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, LayoutGrid, PanelLeft, Settings2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorState, NoAccessState, PageSkeleton } from "@/components/ui/states";
import { SaveStatus } from "@/components/ui/save-status";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { usePermissions } from "@/hooks/use-permission";
import { useAutosave } from "@/hooks/use-autosave";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { cn } from "@/lib/utils";
import {
    useBlockLibrary, useCreateRule, useInboundWebhooks, useOutboundWebhooks, useRule, useRuleTemplates, useTriggerCatalog, useUpdateRule,
} from "@/features/automation/hooks/use-automation";
import type { GraphNode, RuleDefinitionFields, WorkflowGraph } from "@/features/automation/interfaces/automation.interfaces";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { TriggerKindFormOptions } from "@/config/constants/dropdowns/automation/automation.options";
import { BlockLibraryPanel } from "./components/block-library";
import { NodePanel } from "./components/node-panel";
import { SettingsSheet } from "./components/settings-sheet";
import { TriggerPanel } from "./components/trigger-panel";
import { WorkflowCanvas } from "./components/workflow-canvas";
import type { FieldContext } from "./components/block-fields";
import { autoLayout, defaultInputs, emptyGraph, graphIssues, newEdgeId, newNodeId, portsOf, TRIGGER_ID, variablesFor } from "./graph-model";
import { RecordButtonOptions } from "@/config/constants/dropdowns/automation/workflow-builder.options";
import { Routes } from "@/routes/routes";

const emptyDraft = (): RuleDefinitionFields => ({
    name: "",
    description: "",
    module: null,
    trigger_kind: "EVENT",
    trigger_key: "",
    trigger_config: null,
    conditions: { all: [] },
    graph: emptyGraph(),
    scope_type: "ORGANIZATION",
    branch_id: null,
    team_id: null,
    project_id: null,
    run_as_service_account_id: null,
    owner_membership_id: null,
    serialize_per_record: false,
    max_retries: null,
    rate_limit_per_hour: null,
    allow_destructive_actions: false,
    require_approval_for_destructive: true,
});

const DEFINITION_KEYS: (keyof RuleDefinitionFields)[] = ["name", "description", "module", "trigger_kind", "trigger_key", "trigger_config", "conditions", "graph", "scope_type", "branch_id", "team_id", "project_id", "owner_membership_id", "run_as_service_account_id", "serialize_per_record", "max_retries", "retry_backoff_seconds", "rate_limit_per_hour", "max_trigger_depth", "allow_destructive_actions", "require_approval_for_destructive"];
const pick = (r: RuleDefinitionFields): Partial<RuleDefinitionFields> => Object.fromEntries(DEFINITION_KEYS.map((k) => [k, r[k]])) as Partial<RuleDefinitionFields>;
const withPositions = (g: WorkflowGraph | undefined): WorkflowGraph => {
    const graph = g?.nodes?.length ? g : emptyGraph();
    return graph.nodes.some((n) => !n.position) ? autoLayout(graph) : graph;
};

/**
 * /automation/workflows/new · /automation/workflows/:id/edit — visual workflow builder (canvas).
 * Left: block library (built-in blocks + every MCP tool of the app). Middle: graph canvas (drag, connect ports). Right: settings
 * of the selected block (or the trigger), with "Test step". Header: name, autosave status, settings sheet.
 * @perm create automation.rules.create · edit automation.rules.update · test a block automation.rules.read (writes: automation.rules.update)
 *       run-as service account automation.service_accounts.manage · destructive automation.actions.destructive.enable
 * @api POST /automation/rules · PATCH /automation/rules/:id (published workflows save a draft) · GET /automation/blocks · GET /automation/blocks/tools/:name
 *      GET /automation/lookup · POST /automation/rules/:id/nodes/:nodeId/test · GET /automation/triggers
 * Editing autosaves the DRAFT definition whenever it is valid — it never publishes; publishing stays on the workflow page.
 */
export default function WorkflowBuilderPage() {
    const { id } = useParams<{ id: string }>();
    const [sp] = useSearchParams();
    const navigate = useNavigate();
    const p = usePermissions();
    const rule = useRule(id);
    const triggers = useTriggerCatalog();
    const library = useBlockLibrary();
    const templates = useRuleTemplates();
    const webhooks = useOutboundWebhooks({ limit: 200 }, p.can("automation.webhooks.read"));
    const inbound = useInboundWebhooks(p.can("automation.webhooks.read"));
    const create = useCreateRule();
    const update = useUpdateRule();
    const [draft, setDraftState] = useState<RuleDefinitionFields>(emptyDraft);
    const [loaded, setLoaded] = useState(false);
    const [errors, setErrors] = useState<string[]>([]);
    const [templateRef, setTemplateRef] = useState<string | null>(null);
    const [selected, setSelected] = useState<string | null>(TRIGGER_ID);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [fitSignal, setFitSignal] = useState(0);
    const [tested, setTested] = useState<Map<string, "ok" | "error">>(new Map());
    usePageMetadata({ title: id ? `Edit ${rule.data?.name ?? "workflow"}` : "New workflow" });

    // Load the rule (its unpublished draft wins) or a template.
    useEffect(() => {
        if (loaded) return;
        if (id && rule.data) {
            const r = rule.data;
            const d = { ...emptyDraft(), ...pick(r), ...((r.draft_definition as Partial<RuleDefinitionFields>) ?? {}) };
            setDraftState({ ...d, graph: withPositions(d.graph) });
            setLoaded(true);
        } else if (!id) {
            const tpl = sp.get("template");
            if (tpl && templates.data) {
                const t = templates.data.find((x) => x.id === tpl || x.key === tpl);
                if (t) {
                    setDraftState({ ...emptyDraft(), name: t.name, description: t.description ?? "", module: t.module, ...t.definition, conditions: t.definition.conditions ?? { all: [] }, graph: withPositions(t.definition.graph) });
                    setTemplateRef(t.id ?? t.key);
                }
                setLoaded(true);
            } else if (!tpl) setLoaded(true);
        }
    }, [id, rule.data, templates.data, sp, loaded]);

    const setDraft = useCallback((fn: (d: RuleDefinitionFields) => RuleDefinitionFields) => setDraftState(fn), []);
    const set = useCallback(<K extends keyof RuleDefinitionFields>(key: K, value: RuleDefinitionFields[K]) => setDraftState((d) => ({ ...d, [key]: value })), []);
    const setGraph = useCallback((graph: WorkflowGraph) => setDraftState((d) => ({ ...d, graph })), []);
    const graph = draft.graph;
    const trigger = triggers.data?.find((t) => t.key === draft.trigger_key);
    const isPublished = rule.data?.status === "PUBLISHED";
    const canSave = id ? p.can("automation.rules.update") : p.can("automation.rules.create");

    const issues = useMemo(() => {
        const list: string[] = [];
        if (!draft.name.trim()) list.push("Give the workflow a name");
        if (!draft.trigger_key) list.push("Choose a trigger");
        return [...list, ...graphIssues(graph, library.data)];
    }, [draft.name, draft.trigger_key, graph, library.data]);
    const problems = useMemo(() => {
        const m = new Map<string, string>();
        if (!draft.trigger_key) m.set(TRIGGER_ID, "Choose a trigger");
        const lib = library.data;
        graph.nodes.forEach((n) => {
            const own = graphIssues({ nodes: [n], edges: [] }, lib).filter((x) => !x.startsWith("The workflow needs"));
            if (own.length) m.set(n.id, own[0]);
        });
        return m;
    }, [graph, library.data, draft.trigger_key]);

    const body = useMemo(() => {
        const b: Partial<RuleDefinitionFields> = { ...draft, description: draft.description || null, module: draft.module || null, conditions: draft.conditions ?? { all: [] }, ...(templateRef && !id ? { template_id: templateRef } : {}) };
        if (!p.can("automation.service_accounts.manage")) delete b.run_as_service_account_id;
        return b;
    }, [draft, templateRef, id, p]);
    const [ready, setReady] = useState(false);
    useEffect(() => { if (loaded) setReady(true); }, [loaded]);
    const autosave = useAutosave({ value: body, enabled: !!id && ready && issues.length === 0, save: (b) => update.mutateAsync({ id: id as string, ...b }) });

    // Add a block: next to the selected block (connected from its first free port), or at a dropped position.
    const addBlock = useCallback((type: string, at?: { x: number; y: number }) => {
        setDraftState((d) => {
            const g = d.graph;
            const nodeId = newNodeId(g, type);
            const block = library.data?.blocks.find((b) => b.key === type);
            const from = !at ? g.nodes.find((n) => n.id === selected) ?? g.nodes.find((n) => n.id === TRIGGER_ID) : undefined;
            const fromBlock = from ? library.data?.blocks.find((b) => b.key === from.type) : undefined;
            const ports = from ? portsOf(from, fromBlock) : [];
            const freePort = ports.find((pt) => !g.edges.some((e) => e.source === from?.id && (e.source_port ?? "out") === pt)) ?? ports[0];
            const siblings = from ? g.edges.filter((e) => e.source === from.id).length : 0;
            const position = at ?? (from?.position ? { x: from.position.x + 300, y: from.position.y + siblings * 150 } : { x: 300, y: 0 });
            const node: GraphNode = { id: nodeId, type, inputs: defaultInputs(block), position };
            const edges = from && freePort ? [...g.edges, { id: newEdgeId(g), source: from.id, ...(freePort !== "out" ? { source_port: freePort } : {}), target: nodeId }] : g.edges;
            setSelected(nodeId);
            return { ...d, graph: { nodes: [...g.nodes, node], edges } };
        });
        setLibraryOpen(false);
    }, [library.data, selected]);

    const updateNode = useCallback((node: GraphNode) => setDraftState((d) => ({ ...d, graph: { ...d.graph, nodes: d.graph.nodes.map((n) => (n.id === node.id ? node : n)) } })), []);
    const removeNode = useCallback((nodeId: string) => {
        if (nodeId === TRIGGER_ID) return;
        setDraftState((d) => ({ ...d, graph: { nodes: d.graph.nodes.filter((n) => n.id !== nodeId), edges: d.graph.edges.filter((e) => e.source !== nodeId && e.target !== nodeId) } }));
        setSelected(null);
    }, []);
    /** Rename a block id: edges and every `steps.<id>.` reference in other blocks follow. */
    const renameNode = useCallback((oldId: string, newId: string): string | null => {
        if (!/^[a-z][a-z0-9_]{0,39}$/.test(newId) || newId === TRIGGER_ID) return "Ids start with a letter and use lowercase letters, digits and _";
        if (graph.nodes.some((n) => n.id === newId)) return "Another block already uses this id";
        const re = new RegExp(`steps\\.${oldId}\\b`, "g");
        setDraftState((d) => ({
            ...d,
            graph: {
                nodes: d.graph.nodes.map((n) => ({ ...(JSON.parse(JSON.stringify(n).replace(re, `steps.${newId}`)) as GraphNode), id: n.id === oldId ? newId : n.id })),
                edges: d.graph.edges.map((e) => ({ ...e, source: e.source === oldId ? newId : e.source, target: e.target === oldId ? newId : e.target })),
            },
        }));
        setSelected(newId);
        return null;
    }, [graph.nodes]);

    if (!canSave) return <div className="p-6"><NoAccessState /></div>;
    if ((id && rule.isPending) || triggers.isPending || library.isPending) return <PageSkeleton />;
    if (rule.error) return <div className="p-6"><ErrorState error={rule.error} onRetry={() => rule.refetch()} /></div>;
    if (triggers.error || library.error) return <div className="p-6"><ErrorState error={triggers.error ?? library.error} /></div>;

    const createWorkflow = () => {
        setErrors(issues);
        if (issues.length) return;
        create.mutate(body, { onSuccess: (r) => navigate(Routes.automation.editWorkflow(r.id), { replace: true }) });
    };
    const done = () => { autosave.flush(); navigate(Routes.automation.workflow(id as string)); };
    const shownErrors = id ? issues : errors;

    const selectedNode = selected ? graph.nodes.find((n) => n.id === selected) : undefined;
    const ctx: FieldContext = {
        variables: selectedNode ? variablesFor(graph, selectedNode.id, library.data, trigger) : [],
        filters: library.data?.filters ?? [],
        library: library.data,
        webhooks: webhooks.data?.data ?? [],
        triggers: triggers.data ?? [],
        triggerFields: trigger?.fields ?? [],
        currentRuleId: id,
    };
    const kindLabel = getDropdownOptionLabel(TriggerKindFormOptions, draft.trigger_kind);
    const triggerTitle = draft.trigger_kind === "EVENT" ? trigger?.name ?? "Choose an event" : draft.trigger_kind === "MANUAL" && draft.trigger_config?.entity_type ? `Button on ${RecordButtonOptions.find((o) => o.id === draft.trigger_config?.entity_type)?.label.toLowerCase() ?? "records"}` : kindLabel;
    const triggerSubtitle = draft.trigger_kind === "EVENT" ? draft.trigger_key || "Trigger" : draft.trigger_kind === "SCHEDULE" ? draft.trigger_config?.cron ?? "" : "Trigger";

    const panel = selectedNode ? (
        selectedNode.id === TRIGGER_ID ? (
            <div className="flex h-full min-h-0 flex-col">
                <div className="border-b border-border p-3">
                    <div className="text-[13px] font-medium text-foreground">Trigger</div>
                    <p className="text-xs text-muted-foreground">What starts the workflow. Its data is <code>{"{{event.payload.…}}"}</code>.</p>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-3">
                    <TriggerPanel draft={draft} setDraft={setDraft} triggers={triggers.data ?? []} inbound={inbound.data ?? []} />
                </div>
            </div>
        ) : (
            <NodePanel
                key={selectedNode.id}
                node={selectedNode}
                block={library.data?.blocks.find((b) => b.key === selectedNode.type)}
                ctx={ctx}
                ruleId={id}
                canExecute={p.can("automation.rules.update")}
                samplePayload={trigger?.sample_payload}
                flush={() => autosave.flushNow()}
                onChange={updateNode}
                onRename={renameNode}
                onRemove={() => removeNode(selectedNode.id)}
                onClose={() => setSelected(null)}
                onTested={(ok) => setTested((m) => new Map(m).set(selectedNode.id, ok ? "ok" : "error"))}
            />
        )
    ) : (
        <div className="space-y-2 p-4 text-[13px] text-muted-foreground">
            <p className="font-medium text-foreground">Build the flow</p>
            <p>Select a block to set it up. Add blocks from the library (click adds after the selected block, or drag onto the canvas), then drag from a port to connect.</p>
            <p>Delete a block or connection with <kbd className="rounded border border-border px-1">Delete</kbd>.</p>
        </div>
    );

    return (
        <div className="flex h-full min-h-0 flex-col">
            <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-background px-3 py-2">
                <Button variant="ghost" size="icon-sm" aria-label="Back" onClick={() => (id ? done() : navigate(Routes.automation.workflows))}><ArrowLeft /></Button>
                <Input value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="Name this workflow" aria-label="Workflow name" maxLength={160} className="h-8 w-full max-w-xs border-transparent bg-transparent text-[15px] font-medium shadow-none hover:border-border focus-visible:border-border" />
                {rule.data && <Badge variant={isPublished ? "success" : "warning"}>{isPublished ? `Live v${rule.data.current_version}` : "Draft"}</Badge>}
                {id && <SaveStatus state={autosave} />}
                <div className="ml-auto flex items-center gap-1.5">
                    <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setLibraryOpen(true)}><PanelLeft /> Blocks</Button>
                    <Button variant="ghost" size="sm" onClick={() => { setGraph(autoLayout(graph)); setFitSignal((n) => n + 1); }} title="Tidy up the layout"><LayoutGrid /> <span className="hidden sm:inline">Tidy</span></Button>
                    <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)}><Settings2 /> <span className="hidden sm:inline">Settings</span></Button>
                    {id ? <Button size="sm" onClick={done}>Done</Button> : <Button size="sm" onClick={createWorkflow} loading={create.isPending}>Create workflow</Button>}
                </div>
            </header>
            {shownErrors.length > 0 && (
                <div role="alert" className="shrink-0 border-b border-danger/30 bg-danger-soft px-4 py-2 text-xs text-danger">
                    <span className="font-medium">{id ? "Not saved until fixed: " : "Fix first: "}</span>
                    {shownErrors.slice(0, 4).join(" · ")}{shownErrors.length > 4 ? ` · +${shownErrors.length - 4} more` : ""}
                </div>
            )}
            {isPublished && <div className="shrink-0 border-b border-border bg-info-soft px-4 py-1.5 text-xs text-info">This workflow is live. Changes are saved as a draft and only run after you publish them from the workflow page.</div>}
            <div className="flex min-h-0 flex-1">
                <aside className="hidden w-64 shrink-0 border-r border-border bg-card lg:block xl:w-72">
                    <BlockLibraryPanel library={library.data} onAdd={(t) => addBlock(t)} />
                </aside>
                <div className="relative min-w-0 flex-1">
                    <WorkflowCanvas
                        graph={graph}
                        library={library.data}
                        triggerTitle={triggerTitle}
                        triggerSubtitle={triggerSubtitle}
                        editable
                        selectedId={selected}
                        onSelect={setSelected}
                        onChange={setGraph}
                        fitSignal={fitSignal}
                        onDropBlock={(type, pos) => addBlock(type, pos)}
                        problems={problems}
                        tested={tested}
                    />
                </div>
                <aside className={cn("w-80 shrink-0 border-l border-border bg-card xl:w-96", selectedNode ? "block" : "hidden md:block")}>
                    {panel}
                </aside>
            </div>
            <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} draft={draft} set={set} />
            <Sheet open={libraryOpen} onOpenChange={setLibraryOpen}>
                <SheetContent side="left" className="w-80 p-0">
                    <SheetHeader className="sr-only"><SheetTitle>Blocks</SheetTitle></SheetHeader>
                    <BlockLibraryPanel library={library.data} onAdd={(t) => addBlock(t)} />
                </SheetContent>
            </Sheet>
        </div>
    );
}

