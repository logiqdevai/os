import { useEffect, useMemo, useState } from "react";
import { FlaskConical, Pin, PinOff, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTestNode, useToolBlock } from "@/features/automation/hooks/use-automation";
import type { BlockEntry, BlockField, GraphNode, JsonSchema, NodeTestResult, ToolBlockDetail } from "@/features/automation/interfaces/automation.interfaces";
import { JsonBlock, MemberPicker } from "@/components/automation/automation-ui";
import { blockInfo, portLabel, TOOL_PREFIX } from "../graph-model";
import { BlockFieldInput, JsonInput, RecordPicker, TemplateInput, VariablePicker, type FieldContext } from "./block-fields";
import { iconFor } from "./block-node";

interface Props {
    node: GraphNode;
    block: BlockEntry | undefined;
    ctx: FieldContext;
    ruleId: string | undefined;
    canExecute: boolean;
    samplePayload: Record<string, unknown> | undefined;
    /** Save the draft now so the server tests what is on screen. */
    flush: () => Promise<unknown> | void;
    onChange: (node: GraphNode) => void;
    onRename: (oldId: string, newId: string) => string | null;
    onRemove: () => void;
    onClose: () => void;
    onTested: (ok: boolean) => void;
}

/** Settings of the selected block: inputs (from its fields, or a tool's JSON schema), error handling, and "Test step". */
export function NodePanel({ node, block, ctx, ruleId, canExecute, samplePayload, flush, onChange, onRename, onRemove, onClose, onTested }: Props) {
    const info = blockInfo(node.type, ctx.library);
    const isTool = node.type.startsWith(TOOL_PREFIX);
    const tool = useToolBlock(isTool ? node.type.slice(TOOL_PREFIX.length) : null);
    const Icon = iconFor(node.type);
    const setInput = (key: string, value: unknown) => onChange({ ...node, inputs: { ...node.inputs, [key]: value } });
    const [idDraft, setIdDraft] = useState(node.id);
    const [idError, setIdError] = useState<string | null>(null);
    useEffect(() => { setIdDraft(node.id); setIdError(null); }, [node.id]);

    const visibleFields = (block?.fields ?? []).filter((f) => !f.show_when || f.show_when.values.includes(node.inputs[f.show_when.key]));

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-start gap-2 border-b border-border p-3">
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium text-foreground">{info.name}</div>
                    {info.description && <p className="line-clamp-3 text-xs text-muted-foreground">{info.description}</p>}
                    <div className="mt-1 flex flex-wrap gap-1">
                        {info.destructive && <Badge variant="danger">Destructive / customer-facing</Badge>}
                        {!info.can_use && <Badge variant="warning" title={block?.required_permissions.join(", ")}>Needs permission</Badge>}
                    </div>
                </div>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Close block settings" onClick={onClose}><X /></Button>
            </div>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
                <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                        <Label htmlFor="node-name">Name</Label>
                        <Input id="node-name" value={node.name ?? ""} placeholder={info.name} maxLength={120} disabled={ctx.disabled} onChange={(e) => onChange({ ...node, name: e.target.value || undefined })} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="node-id">Id</Label>
                        <Input
                            id="node-id"
                            className="font-mono text-xs"
                            value={idDraft}
                            disabled={ctx.disabled}
                            onChange={(e) => setIdDraft(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 40))}
                            onBlur={() => { if (idDraft !== node.id) { const err = onRename(node.id, idDraft); setIdError(err); if (err) setIdDraft(node.id); } }}
                        />
                    </div>
                </div>
                {idError ? <p className="-mt-2 text-xs text-danger">{idError}</p> : <p className="-mt-2 text-xs text-muted-foreground">Later blocks use <code>{`{{steps.${node.id}.output}}`}</code>.</p>}

                {isTool ? (
                    tool.isPending ? <p className="text-[13px] text-muted-foreground">Loading inputs…</p>
                        : tool.error ? <p className="text-[13px] text-danger">This tool is not available to you.</p>
                            : tool.data && <ToolFields detail={tool.data} inputs={node.inputs} setInput={setInput} ctx={ctx} />
                ) : (
                    visibleFields.map((f: BlockField) => <BlockFieldInput key={f.key} id={`${node.id}-${f.key}`} field={f} value={node.inputs[f.key]} onChange={(v) => setInput(f.key, v)} ctx={ctx} />)
                )}

                <div className="space-y-3 border-t border-border pt-4">
                    <div className="space-y-1.5">
                        <Label>If this block fails</Label>
                        <Select value={node.on_error ?? "stop"} onValueChange={(v) => onChange({ ...node, on_error: v as GraphNode["on_error"] })} disabled={ctx.disabled}>
                            <SelectTrigger aria-label="If this block fails"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                <SelectItem value="stop">Stop the run (retry, then dead-letter)</SelectItem>
                                <SelectItem value="continue">Continue on the normal path</SelectItem>
                                <SelectItem value="route">Follow the “On error” path</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                        <Label htmlFor="node-disabled">Skip this block (disabled)</Label>
                        <Switch id="node-disabled" checked={!!node.disabled} disabled={ctx.disabled} onCheckedChange={(v) => onChange({ ...node, disabled: v || undefined })} />
                    </div>
                </div>

                <TestSection node={node} ruleId={ruleId} readOnly={isTool ? !!tool.data?.read_only : block?.category === "logic" || block?.category === "data"} canExecute={canExecute} samplePayload={samplePayload} flush={flush} onChange={onChange} onTested={onTested} />

                <Button type="button" variant="ghost" className="w-full text-danger" disabled={ctx.disabled} onClick={onRemove}><Trash2 /> Delete block</Button>
            </div>
        </div>
    );
}

/** Inputs of an MCP tool block, from the tool's JSON schema (record / member pickers where the field name says so). */
function ToolFields({ detail, inputs, setInput, ctx }: { detail: ToolBlockDetail; inputs: Record<string, unknown>; setInput: (k: string, v: unknown) => void; ctx: FieldContext }) {
    const props = Object.entries(detail.input_schema.properties ?? {});
    const required = new Set(detail.input_schema.required ?? []);
    if (!props.length) return <p className="text-[13px] text-muted-foreground">This action takes no inputs.</p>;
    const ordered = [...props.filter(([k]) => required.has(k)), ...props.filter(([k]) => !required.has(k))];
    return (
        <div className="space-y-4">
            {ordered.map(([key, schema]) => (
                <SchemaField key={key} name={key} schema={schema} required={required.has(key)} hint={detail.hints[key]} value={inputs[key]} onChange={(v) => setInput(key, v)} ctx={ctx} />
            ))}
        </div>
    );
}

function typeOf(s: JsonSchema): string {
    if (s.anyOf?.length) return typeOf(s.anyOf.find((x) => x.type !== "null") ?? s.anyOf[0]);
    return Array.isArray(s.type) ? (s.type.find((t) => t !== "null") ?? "string") : (s.type ?? "string");
}

function SchemaField({ name, schema, required, hint, value, onChange, ctx }: { name: string; schema: JsonSchema; required: boolean; hint?: ToolBlockDetail["hints"][string]; value: unknown; onChange: (v: unknown) => void; ctx: FieldContext }) {
    const id = `tool-${name}`;
    const t = typeOf(schema);
    const enumValues = schema.enum ?? schema.anyOf?.find((x) => x.enum)?.enum;
    const label = (
        <Label htmlFor={id} className="font-mono text-xs">
            {name}
            {required && <span className="text-danger"> *</span>}
        </Label>
    );
    const help = schema.description && <p className="text-xs text-muted-foreground">{schema.description}</p>;
    const wrap = (control: React.ReactNode) => <div className="space-y-1.5">{label}{control}{help}</div>;
    const isTpl = typeof value === "string" && value.includes("{{");

    if (hint?.record) return wrap(<RecordPicker id={id} kind={hint.record} value={value} onChange={onChange} ctx={ctx} />);
    if (hint?.member && !isTpl) return wrap(<div className="flex gap-1"><div className="min-w-0 flex-1"><MemberPicker id={id} value={typeof value === "string" && value ? [value] : []} onChange={(ids) => onChange(ids[0])} disabled={ctx.disabled} /></div><VariablePicker ctx={ctx} compact onPick={(p) => onChange(`{{${p}}}`)} /></div>);
    if (enumValues?.length && !isTpl) {
        return wrap(
            <Select value={value === undefined ? "__none" : String(value)} onValueChange={(v) => onChange(v === "__none" ? undefined : v)} disabled={ctx.disabled}>
                <SelectTrigger id={id}><SelectValue /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="__none">Not set</SelectItem>
                    {enumValues.map((v) => <SelectItem key={String(v)} value={String(v)}>{String(v)}</SelectItem>)}
                </SelectContent>
            </Select>,
        );
    }
    if (t === "boolean" && !isTpl) {
        return (
            <div className="flex items-center justify-between gap-3">
                <div>{label}{help}</div>
                <Select value={value === undefined ? "__none" : String(value)} onValueChange={(v) => onChange(v === "__none" ? undefined : v === "true")} disabled={ctx.disabled}>
                    <SelectTrigger id={id} className="w-28"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="__none">Not set</SelectItem>
                        <SelectItem value="true">Yes</SelectItem>
                        <SelectItem value="false">No</SelectItem>
                    </SelectContent>
                </Select>
            </div>
        );
    }
    if (t === "number" || t === "integer") {
        return wrap(isTpl
            ? <TemplateInput id={id} value={value} onChange={onChange} ctx={ctx} />
            : <div className="flex gap-1"><Input id={id} type="number" value={value === undefined ? "" : String(value)} disabled={ctx.disabled} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} /><VariablePicker ctx={ctx} compact onPick={(p) => onChange(`{{${p}}}`)} /></div>);
    }
    if (t === "object" || t === "array") return <JsonInput id={id} label={label} help={help} value={value} onChange={onChange} ctx={ctx} placeholder={t === "array" ? "[ ]" : "{ }"} />;
    return wrap(<TemplateInput id={id} value={value} onChange={onChange} ctx={ctx} multiline={(schema.maxLength ?? 0) > 500} />);
}

/** Run this one block with sample data (reads always; writes only with "Really run"), show the result, pin it as sample output. */
function TestSection({ node, ruleId, readOnly, canExecute, samplePayload, flush, onChange, onTested }: { node: GraphNode; ruleId: string | undefined; readOnly: boolean; canExecute: boolean; samplePayload: Record<string, unknown> | undefined; flush: () => Promise<unknown> | void; onChange: (n: GraphNode) => void; onTested: (ok: boolean) => void }) {
    const test = useTestNode();
    const [payload, setPayload] = useState(() => JSON.stringify(samplePayload ?? {}, null, 2));
    const [payloadError, setPayloadError] = useState<string | null>(null);
    const [execute, setExecute] = useState(false);
    const [result, setResult] = useState<NodeTestResult | null>(null);
    useEffect(() => { setResult(null); setExecute(false); }, [node.id]);
    const pinned = node.sample !== undefined;
    const output = useMemo(() => result?.output, [result]);

    if (!ruleId) return <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">Create the workflow to test blocks with sample data.</p>;

    const run = async () => {
        let parsed: Record<string, unknown> = {};
        try { parsed = payload.trim() ? JSON.parse(payload) : {}; setPayloadError(null); } catch { setPayloadError("Sample event payload is not valid JSON"); return; }
        await flush();
        test.mutate(
            { id: ruleId, nodeId: node.id, payload: parsed, execute },
            {
                onSuccess: (r) => { setResult(r); onTested(r.ok); },
                onError: (e) => { setResult({ ok: false, port: null, output: null, error: { code: "request_failed", message: (e as Error).message } }); onTested(false); },
            },
        );
    };

    return (
        <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-3">
            <div className="flex items-center gap-2 text-[13px] font-medium text-foreground"><FlaskConical className="size-4" /> Test this block</div>
            <div className="space-y-1.5">
                <Label htmlFor="test-payload" className="text-xs">Sample event payload</Label>
                <Textarea id="test-payload" rows={3} className="font-mono text-xs" value={payload} onChange={(e) => setPayload(e.target.value)} />
                {payloadError && <p className="text-xs text-danger">{payloadError}</p>}
                <p className="text-[11px] text-muted-foreground">Earlier blocks use their pinned sample output.</p>
            </div>
            {!readOnly && (
                <div className="flex items-center justify-between gap-3">
                    <div>
                        <Label htmlFor="test-execute" className="text-xs">Really run it</Label>
                        <p className="text-[11px] text-muted-foreground">{canExecute ? "Off: shows what it would do. On: creates / changes data as you." : "Needs automation.rules.update."}</p>
                    </div>
                    <Switch id="test-execute" checked={execute} disabled={!canExecute} onCheckedChange={setExecute} />
                </div>
            )}
            <div className="flex gap-2">
                <Button type="button" size="sm" onClick={run} loading={test.isPending}><FlaskConical /> Test step</Button>
                {pinned && <Button type="button" size="sm" variant="ghost" onClick={() => onChange({ ...node, sample: undefined })}><PinOff /> Unpin sample</Button>}
            </div>
            {result && (
                <div className="space-y-2">
                    {result.ok ? (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <Badge variant="success">OK</Badge>
                            {result.port && result.port !== "out" && <span className="text-muted-foreground">Path: <strong className="text-foreground">{portLabel(result.port, node) || result.port}</strong></span>}
                        </div>
                    ) : (
                        <p className="text-xs text-danger" role="alert">{result.error?.message ?? "The block failed"}</p>
                    )}
                    {result.ok && <JsonBlock value={output} maxHeight="max-h-60" />}
                    {result.ok && output !== undefined && output !== null && (
                        <Button type="button" size="sm" variant="outline" onClick={() => onChange({ ...node, sample: output })}><Pin /> Pin as sample output</Button>
                    )}
                </div>
            )}
            {!result && pinned && (
                <div className="space-y-1">
                    <p className="text-[11px] text-muted-foreground">Pinned sample output (used by the variable picker and later tests):</p>
                    <JsonBlock value={node.sample} maxHeight="max-h-40" />
                </div>
            )}
        </div>
    );
}
