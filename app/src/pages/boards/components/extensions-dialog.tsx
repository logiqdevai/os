import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Pencil, Play, Plus, Puzzle, Terminal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { usePermission } from "@/hooks/use-permission";
import {
    useBoardPluginStarters, useBoardPlugins, useCreateBoardPlugin, useDeleteBoardPlugin, useInstallBoardPluginStarter, useRunBoardPlugin, useRunBoardScript, useUpdateBoardPlugin,
} from "@/features/boards/hooks/use-board-extensions";
import type { BoardPlugin, BoardPluginInputSpec, ScriptRunResult } from "@/features/boards/interfaces/board-extensions.interfaces";
import type { BoardLive } from "../engine/board-live";

const SAMPLE = `// Figma Plugin API: figma, selection, inputs, console
const frame = figma.createFrame();
frame.name = "Hello";
frame.resize(320, 180);
frame.fills = [{ type: "SOLID", color: { r: 0.95, g: 0.96, b: 1 } }];
console.log("Created", frame.id);
frame.id;`;

function RunResult({ result, error }: { result: ScriptRunResult | null | undefined; error: unknown }) {
    if (error) return <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{(error as Error).message}</div>;
    if (!result) return null;
    return (
        <div className="space-y-1.5 rounded-md border p-2 text-xs">
            {result.ok ? <div className="flex items-center gap-1.5 text-[color:var(--chart-2)]"><CheckCircle2 className="size-3.5" />Done in {result.duration_ms} ms · {result.changed.created} created, {result.changed.updated} changed, {result.changed.deleted} deleted</div>
                : <div className="flex items-start gap-1.5 text-destructive"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{result.error?.name}: {result.error?.message}{result.error?.line ? ` (line ${result.error.line})` : ""}</div>}
            {result.logs.length > 0 && <pre className="max-h-40 overflow-auto rounded bg-muted p-2 font-mono text-[11px]">{result.logs.join("\n")}</pre>}
            {result.result !== undefined && result.result !== null && <pre className="max-h-24 overflow-auto rounded bg-muted p-2 font-mono text-[11px]">{JSON.stringify(result.result, null, 2)}</pre>}
        </div>
    );
}

/**
 * Plugins and scripts (21 §20, §28): run the organization's plugins (custom canvas tools with inputs) on this board,
 * run a Figma Plugin API script in a sandbox, and — for managers — create, edit, enable or delete plugins and install
 * starters. Results are layers; the run is audited.
 * @perm run: EDITOR + boards.boards.update (plugins) / boards.scripts.run (scripts) · manage: boards.libraries.manage + boards.scripts.run
 * @api GET /boards/plugins · POST /boards/:id/plugins/:pluginId/run · POST /boards/:id/scripts/run · /boards/plugins CRUD · /boards/plugins/starters
 * @mcp boards_plugins_list · boards_plugin_run · boards_script_run · boards_plugin_upsert
 */
export function ExtensionsDialog({ open, onOpenChange, boardId, live, currentPage, initialPlugin, initialTab = "plugins" }: { open: boolean; onOpenChange: (o: boolean) => void; boardId: string; live: BoardLive | null; currentPage: string; initialPlugin?: string | null; initialTab?: "plugins" | "script" }) {
    const canScripts = usePermission("boards.scripts.run");
    const plugins = useBoardPlugins({}, open);
    const canManage = !!plugins.data?.can_manage;
    const [tab, setTab] = useState("plugins");
    useEffect(() => { if (open) setTab(initialPlugin ? "plugins" : initialTab); }, [open, initialPlugin, initialTab]);
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90dvh] max-w-2xl flex-col">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2"><Puzzle className="size-4" />Plugins</DialogTitle>
                    <DialogDescription>Your organization's canvas tools, and scripts with the Figma Plugin API.</DialogDescription>
                </DialogHeader>
                <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
                    <TabsList className="w-full">
                        <TabsTrigger value="plugins" className="flex-1">Run</TabsTrigger>
                        {canScripts && <TabsTrigger value="script" className="flex-1"><Terminal className="mr-1 size-3.5" />Script</TabsTrigger>}
                    </TabsList>
                    <div className="min-h-0 flex-1 overflow-y-auto pt-3">
                        <TabsContent value="plugins" className="mt-0">
                            {plugins.isPending ? <Skeleton className="h-24" /> : (plugins.data?.items ?? []).filter((p) => p.enabled).length === 0 ? (
                                <p className="py-6 text-center text-sm text-muted-foreground">No plugins yet.{canManage ? " Add them in Boards settings → Plugins." : " Ask an admin to add some."}</p>
                            ) : (plugins.data?.items ?? []).filter((p) => p.enabled).map((p) => <PluginRunner key={p.id} plugin={p} boardId={boardId} live={live} currentPage={currentPage} defaultOpen={p.id === initialPlugin} />)}
                        </TabsContent>
                        {canScripts && <TabsContent value="script" className="mt-0"><ScriptConsole boardId={boardId} live={live} currentPage={currentPage} /></TabsContent>}
                    </div>
                </Tabs>
            </DialogContent>
        </Dialog>
    );
}

function InputField({ spec, value, onChange }: { spec: BoardPluginInputSpec; value: unknown; onChange: (v: unknown) => void }) {
    if (spec.type === "boolean") return <label className="flex items-center justify-between text-sm">{spec.label}<Switch checked={!!value} onCheckedChange={onChange} /></label>;
    if (spec.type === "select") {
        return (
            <div className="space-y-1"><Label className="text-xs">{spec.label}</Label>
                <Select value={String(value ?? "")} onValueChange={onChange}>
                    <SelectTrigger className="h-8"><SelectValue placeholder="Choose" /></SelectTrigger>
                    <SelectContent>{(spec.options ?? []).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                </Select>
            </div>
        );
    }
    return (
        <div className="space-y-1"><Label className="text-xs">{spec.label}</Label>
            <Input type={spec.type === "number" ? "number" : spec.type === "color" ? "color" : "text"} value={String(value ?? "")} onChange={(e) => onChange(spec.type === "number" ? Number(e.target.value) : e.target.value)} className="h-8" />
        </div>
    );
}

function PluginRunner({ plugin, boardId, live, currentPage, defaultOpen }: { plugin: BoardPlugin; boardId: string; live: BoardLive | null; currentPage: string; defaultOpen?: boolean }) {
    const run = useRunBoardPlugin();
    const [open, setOpen] = useState(!!defaultOpen);
    const [inputs, setInputs] = useState<Record<string, unknown>>(() => Object.fromEntries(plugin.inputs.map((i) => [i.key, i.default ?? (i.type === "boolean" ? false : "")])));
    return (
        <div className="mb-2 rounded-md border">
            <button type="button" className="flex w-full items-center gap-2 p-2.5 text-left" onClick={() => setOpen((o) => !o)}>
                <Puzzle className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{plugin.name}</span>{plugin.description && <span className="block truncate text-xs text-muted-foreground">{plugin.description}</span>}</span>
            </button>
            {open && (
                <div className="space-y-2 border-t p-2.5">
                    {plugin.inputs.map((s) => <InputField key={s.key} spec={s} value={inputs[s.key]} onChange={(v) => setInputs((m) => ({ ...m, [s.key]: v }))} />)}
                    <Button size="sm" className="w-full" disabled={run.isPending} onClick={() => run.mutate({ boardId, pluginId: plugin.id, inputs, page: currentPage || undefined, selection: live?.selectedIds() })}>
                        {run.isPending ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}Run
                    </Button>
                    <RunResult result={run.data} error={run.error} />
                </div>
            )}
        </div>
    );
}

function ScriptConsole({ boardId, live, currentPage }: { boardId: string; live: BoardLive | null; currentPage: string }) {
    const run = useRunBoardScript();
    const [code, setCode] = useState(SAMPLE);
    return (
        <div className="space-y-2">
            <Textarea value={code} onChange={(e) => setCode(e.target.value)} rows={12} spellCheck={false} className="font-mono text-xs" aria-label="Script"
                onKeyDown={(e) => { e.stopPropagation(); if ((e.ctrlKey || e.metaKey) && e.key === "Enter") run.mutate({ boardId, code, page: currentPage || undefined, selection: live?.selectedIds() }); }} />
            <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">Runs in a sandbox on the server (time and memory limited). Ctrl+Enter runs.</span>
                <Button size="sm" disabled={!code.trim() || run.isPending} onClick={() => run.mutate({ boardId, code, page: currentPage || undefined, selection: live?.selectedIds() })}>{run.isPending ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}Run</Button>
            </div>
            <RunResult result={run.data} error={run.error} />
        </div>
    );
}

/**
 * Organization plugins (21 §28) in Boards settings: create, edit, enable/disable, delete, install starters.
 * @perm boards.libraries.manage + boards.scripts.run (can_manage from the list)
 * @api GET/POST /boards/plugins · PATCH/DELETE /boards/plugins/:pluginId · GET /boards/plugins/starters · POST /boards/plugins/starters/:key/install
 * @mcp boards_plugins_list · boards_plugin_upsert
 */
export function PluginsSettings() {
    const plugins = useBoardPlugins({});
    if (plugins.isPending) return <Skeleton className="h-24" />;
    if (!plugins.data?.can_manage) return <p className="text-sm text-muted-foreground">You can run plugins on boards. Managing them needs the permissions to manage libraries and run scripts.</p>;
    return <PluginManager items={plugins.data.items} />;
}

function PluginManager({ items }: { items: BoardPlugin[] }) {
    const starters = useBoardPluginStarters();
    const install = useInstallBoardPluginStarter();
    const update = useUpdateBoardPlugin();
    const del = useDeleteBoardPlugin();
    const [editing, setEditing] = useState<BoardPlugin | "new" | null>(null);
    const [deleting, setDeleting] = useState<BoardPlugin | null>(null);
    if (editing) return <PluginEditor plugin={editing === "new" ? null : editing} onDone={() => setEditing(null)} />;
    return (
        <div className="space-y-3">
            <div className="flex justify-end"><Button size="sm" onClick={() => setEditing("new")}><Plus className="size-4" />New plugin</Button></div>
            <ul className="divide-y rounded-md border">
                {items.length === 0 && <li className="p-3 text-center text-sm text-muted-foreground">No plugins yet.</li>}
                {items.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 p-2.5 text-sm">
                        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="block text-xs text-muted-foreground">v{p.version} · {p.placement === "TOOLBAR" ? "Toolbar" : "Menu"}</span></span>
                        <Switch checked={p.enabled} onCheckedChange={(v) => update.mutate({ pluginId: p.id, enabled: v })} aria-label={`Enable ${p.name}`} />
                        <Button variant="ghost" size="icon" className="size-8" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil className="size-4" /></Button>
                        <Button variant="ghost" size="icon" className="size-8" aria-label={`Delete ${p.name}`} onClick={() => setDeleting(p)}><Trash2 className="size-4" /></Button>
                    </li>
                ))}
            </ul>
            {(starters.data?.length ?? 0) > 0 && (
                <div>
                    <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Starters</div>
                    <ul className="divide-y rounded-md border">
                        {starters.data!.map((s) => (
                            <li key={s.key} className="flex items-center gap-2 p-2.5 text-sm">
                                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{s.name}</span><span className="block truncate text-xs text-muted-foreground">{s.description}</span></span>
                                <Button variant="outline" size="sm" disabled={install.isPending} onClick={() => install.mutate({ key: s.key })}>Install</Button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <ConfirmationDialog isOpen={!!deleting} onClose={() => setDeleting(null)} onConfirm={async () => { if (deleting) await del.mutateAsync(deleting.id); setDeleting(null); }}
                title="Delete plugin?" description={`“${deleting?.name}” is removed for everyone in your organization.`} confirmText="Delete" variant="destructive" isLoading={del.isPending} />
        </div>
    );
}

function PluginEditor({ plugin, onDone }: { plugin: BoardPlugin | null; onDone: () => void }) {
    const create = useCreateBoardPlugin();
    const update = useUpdateBoardPlugin();
    const [name, setName] = useState(plugin?.name ?? "");
    const [description, setDescription] = useState(plugin?.description ?? "");
    const [placement, setPlacement] = useState(plugin?.placement ?? "MENU");
    const [code, setCode] = useState(plugin?.code ?? SAMPLE);
    const [inputsJson, setInputsJson] = useState(JSON.stringify(plugin?.inputs ?? [], null, 2));
    const [enabled, setEnabled] = useState(plugin?.enabled ?? true);
    let inputs: BoardPluginInputSpec[] | null = null;
    try { const v = JSON.parse(inputsJson) as unknown; inputs = Array.isArray(v) ? (v as BoardPluginInputSpec[]) : null; } catch { inputs = null; }
    const busy = create.isPending || update.isPending;
    const save = async () => {
        if (!inputs) return;
        const dto = { name: name.trim(), description: description.trim() || null, placement, code, inputs, enabled };
        if (plugin) await update.mutateAsync({ pluginId: plugin.id, ...dto });
        else await create.mutateAsync(dto);
        onDone();
    };
    return (
        <div className="space-y-2.5">
            <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1"><Label htmlFor="pl-name">Name</Label><Input id="pl-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></div>
                <div className="space-y-1"><Label>Placement</Label>
                    <Select value={placement} onValueChange={(v) => setPlacement(v as typeof placement)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="MENU">Board menu</SelectItem><SelectItem value="TOOLBAR">Toolbar</SelectItem></SelectContent>
                    </Select>
                </div>
            </div>
            <div className="space-y-1"><Label htmlFor="pl-desc">Description</Label><Input id="pl-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} /></div>
            <div className="space-y-1"><Label htmlFor="pl-code">Code (Figma Plugin API)</Label><Textarea id="pl-code" value={code} onChange={(e) => setCode(e.target.value)} rows={10} spellCheck={false} className="font-mono text-xs" onKeyDown={(e) => e.stopPropagation()} /></div>
            <div className="space-y-1">
                <Label htmlFor="pl-inputs">Inputs (JSON: key, label, type text|number|boolean|color|select, options, default)</Label>
                <Textarea id="pl-inputs" value={inputsJson} onChange={(e) => setInputsJson(e.target.value)} rows={4} spellCheck={false} className="font-mono text-xs" onKeyDown={(e) => e.stopPropagation()} />
                {!inputs && <p className="text-xs text-destructive">Inputs must be a JSON array.</p>}
            </div>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={enabled} onCheckedChange={(v) => setEnabled(!!v)} />Enabled</label>
            <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={onDone}>Cancel</Button>
                <Button disabled={!name.trim() || !code.trim() || !inputs || busy} onClick={() => void save()}>{busy && <Loader2 className="size-4 animate-spin" />}Save</Button>
            </div>
        </div>
    );
}
