import { useEffect, useMemo, useRef, useState } from "react";
import { Braces, Plus, Trash2, Variable } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EntityPicker } from "@/components/ui/entity-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useApprovalPolicies, useLookup, useRules } from "@/features/automation/hooks/use-automation";
import type { BlockField, BlockLibrary, CatalogField, ConditionGroup, OutboundWebhook, TriggerEntry } from "@/features/automation/interfaces/automation.interfaces";
import { MemberPicker, OptionMultiPicker } from "@/components/automation/automation-ui";
import { ConditionsEditor } from "./conditions-editor";
import { EventPicker } from "./trigger-panel";
import type { VariableOption } from "../graph-model";

export interface FieldContext {
    variables: VariableOption[];
    filters: BlockLibrary["filters"];
    library: BlockLibrary | undefined;
    webhooks: OutboundWebhook[];
    triggers: TriggerEntry[];
    triggerFields: CatalogField[];
    currentRuleId?: string;
    disabled?: boolean;
}

const isTemplate = (v: unknown) => typeof v === "string" && v.includes("{{");
const short = (v: unknown) => {
    if (v === undefined) return "";
    const s = typeof v === "string" ? v : JSON.stringify(v);
    return s.length > 40 ? `${s.slice(0, 40)}…` : s;
};

/** "Insert variable" popover: trigger fields, earlier blocks' outputs, loop item; filters listed as a hint. */
export function VariablePicker({ ctx, onPick, compact }: { ctx: FieldContext; onPick: (path: string) => void; compact?: boolean }) {
    const [open, setOpen] = useState(false);
    const groups = useMemo(() => {
        const map = new Map<string, VariableOption[]>();
        ctx.variables.forEach((v) => map.set(v.group, [...(map.get(v.group) ?? []), v]));
        return [...map.entries()];
    }, [ctx.variables]);
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button type="button" variant="ghost" size={compact ? "icon-sm" : "sm"} aria-label="Insert variable" title="Insert variable" disabled={ctx.disabled}>
                    <Variable />{!compact && "Variable"}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0" align="end">
                <Command>
                    <CommandInput placeholder="Search variables…" />
                    <CommandList className="max-h-80">
                        <CommandEmpty>No variable found</CommandEmpty>
                        {groups.map(([group, items]) => (
                            <CommandGroup key={group} heading={group}>
                                {items.map((v) => (
                                    <CommandItem key={v.path} value={`${group} ${v.label} ${v.path}`} onSelect={() => { onPick(v.path); setOpen(false); }}>
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-[13px]">{v.label}</div>
                                            <div className="truncate font-mono text-[11px] text-muted-foreground">{v.path}</div>
                                        </div>
                                        {v.example !== undefined && <span className="max-w-24 truncate text-[11px] text-muted-foreground">{short(v.example)}</span>}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        ))}
                    </CommandList>
                    {ctx.filters.length > 0 && (
                        <p className="border-t border-border p-2 text-[11px] text-muted-foreground">
                            Filters: <code>{"{{path | upper}}"}</code> — {ctx.filters.slice(0, 10).map((f) => f.name).join(", ")}…
                        </p>
                    )}
                </Command>
            </PopoverContent>
        </Popover>
    );
}

/** Text input that inserts `{{variable}}` at the cursor. */
export function TemplateInput({ id, value, onChange, ctx, multiline, placeholder, rows = 3 }: { id: string; value: unknown; onChange: (v: string) => void; ctx: FieldContext; multiline?: boolean; placeholder?: string; rows?: number }) {
    const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
    const str = value === undefined || value === null ? "" : typeof value === "string" ? value : JSON.stringify(value);
    const insert = (path: string) => {
        const el = ref.current;
        const token = `{{${path}}}`;
        const start = el?.selectionStart ?? str.length;
        const end = el?.selectionEnd ?? str.length;
        onChange(str.slice(0, start) + token + str.slice(end));
        requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + token.length, start + token.length); });
    };
    return (
        <div className="flex items-start gap-1">
            {multiline ? (
                <Textarea ref={ref} id={id} rows={rows} value={str} placeholder={placeholder} disabled={ctx.disabled} onChange={(e) => onChange(e.target.value)} className="min-w-0 flex-1" />
            ) : (
                <Input ref={ref} id={id} value={str} placeholder={placeholder} disabled={ctx.disabled} onChange={(e) => onChange(e.target.value)} className="min-w-0 flex-1" />
            )}
            <VariablePicker ctx={ctx} onPick={insert} compact />
        </div>
    );
}

/** Record picker backed by GET /automation/lookup (the caller's own permissions), or a variable. */
export function RecordPicker({ id, kind, value, onChange, ctx }: { id: string; kind: string; value: unknown; onChange: (v: unknown) => void; ctx: FieldContext }) {
    const [mode, setMode] = useState<"pick" | "variable">(isTemplate(value) ? "variable" : "pick");
    const [search, setSearch] = useState("");
    const q = useDebouncedValue(search);
    const lookup = useLookup(kind, q, mode === "pick" && !ctx.disabled);
    const items = (lookup.data?.data ?? []).map((r) => ({ id: r.id, label: r.label, hint: r.hint ?? undefined }));
    const str = typeof value === "string" ? value : "";
    return (
        <div className="space-y-1.5">
            {mode === "pick" ? (
                <EntityPicker
                    items={str && !items.some((i) => i.id === str) ? [{ id: str, label: str }, ...items] : items}
                    value={str || null}
                    onChange={(v) => onChange(v ?? undefined)}
                    onSearch={setSearch}
                    placeholder={`Choose a ${kind}`}
                    searchPlaceholder={`Search ${kind}s…`}
                    emptyText={lookup.isError ? "You cannot list these records" : "Nothing found"}
                    loading={lookup.isFetching}
                    disabled={ctx.disabled}
                    ariaLabel={id}
                    className="h-9"
                />
            ) : (
                <TemplateInput id={id} value={value} onChange={onChange} ctx={ctx} placeholder="{{event.entity_id}}" />
            )}
            <button type="button" className="text-xs text-primary hover:underline disabled:opacity-50" disabled={ctx.disabled} onClick={() => setMode(mode === "pick" ? "variable" : "pick")}>
                {mode === "pick" ? "Use a variable instead" : `Pick a ${kind} instead`}
            </button>
        </div>
    );
}

function WorkflowPicker({ id, value, onChange, ctx }: { id: string; value: unknown; onChange: (v: unknown) => void; ctx: FieldContext }) {
    const [search, setSearch] = useState("");
    const rules = useRules({ limit: 100, status: "PUBLISHED", search: useDebouncedValue(search) || undefined });
    const items = (rules.data?.data ?? []).filter((r) => r.id !== ctx.currentRuleId).map((r) => ({ id: r.id, label: r.name, hint: r.trigger_kind === "MANUAL" ? "manual" : r.trigger_kind.toLowerCase() }));
    return (
        <EntityPicker items={items} value={typeof value === "string" ? value : null} onChange={(v) => onChange(v ?? undefined)} onSearch={setSearch} placeholder="Choose a published workflow" loading={rules.isFetching} disabled={ctx.disabled} ariaLabel={id} className="h-9" />
    );
}

type Row = Record<string, unknown>;
/** Small row editor (cases, values, extract fields). */
function RowsEditor({ value, onChange, columns, newRow, disabled, ctx }: { value: unknown; onChange: (v: Row[]) => void; columns: { key: string; label: string; mono?: boolean; template?: boolean; width?: string }[]; newRow: (i: number) => Row; disabled?: boolean; ctx: FieldContext }) {
    const rows = Array.isArray(value) ? (value as Row[]) : [];
    const update = (i: number, key: string, v: unknown) => onChange(rows.map((r, idx) => (idx === i ? { ...r, [key]: v } : r)));
    return (
        <div className="space-y-2">
            {rows.map((r, i) => (
                <div key={i} className="flex items-start gap-1.5">
                    {columns.map((c) =>
                        c.template ? (
                            <div key={c.key} className="min-w-0 flex-1">
                                <TemplateInput id={`row-${i}-${c.key}`} value={r[c.key]} onChange={(v) => update(i, c.key, v)} ctx={ctx} placeholder={c.label} />
                            </div>
                        ) : (
                            <Input key={c.key} aria-label={c.label} placeholder={c.label} value={String(r[c.key] ?? "")} disabled={disabled} className={c.mono ? `font-mono text-xs ${c.width ?? "w-28"}` : "min-w-0 flex-1"} onChange={(e) => update(i, c.key, c.mono ? e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 40) : e.target.value)} />
                        ),
                    )}
                    <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove row" disabled={disabled} onClick={() => onChange(rows.filter((_, idx) => idx !== i))}><Trash2 /></Button>
                </div>
            ))}
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onChange([...rows, newRow(rows.length)])}><Plus /> Add</Button>
        </div>
    );
}

/** One input of a built-in or curated block, rendered from its field definition. */
export function BlockFieldInput({ id, field, value, onChange, ctx }: { id: string; field: BlockField; value: unknown; onChange: (v: unknown) => void; ctx: FieldContext }) {
    const label = (
        <Label htmlFor={id}>
            {field.label}
            {field.required && <span className="text-danger"> *</span>}
        </Label>
    );
    const help = field.help && <p className="text-xs text-muted-foreground">{field.help}</p>;
    const str = value === undefined || value === null ? "" : String(value);
    const wrap = (control: React.ReactNode) => <div className="space-y-1.5">{label}{control}{help}</div>;
    const d = ctx.disabled;

    switch (field.type) {
        case "textarea":
            return wrap(<TemplateInput id={id} value={value} onChange={onChange} ctx={ctx} multiline placeholder={field.placeholder} />);
        case "number":
            return wrap(isTemplate(value)
                ? <TemplateInput id={id} value={value} onChange={onChange} ctx={ctx} />
                : <div className="flex gap-1"><Input id={id} type="number" inputMode="numeric" value={str} placeholder={field.placeholder} disabled={d} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} /><VariablePicker ctx={ctx} compact onPick={(p) => onChange(`{{${p}}}`)} /></div>);
        case "boolean":
            return <div className="flex items-center justify-between gap-3">{label}<Switch id={id} checked={!!value} disabled={d} onCheckedChange={onChange} /></div>;
        case "select":
            return wrap(
                <Select value={str || "__none"} onValueChange={(v) => onChange(v === "__none" ? undefined : v)} disabled={d}>
                    <SelectTrigger id={id}><SelectValue /></SelectTrigger>
                    <SelectContent>
                        {!field.required && <SelectItem value="__none">Not set</SelectItem>}
                        {field.required && !str && <SelectItem value="__none">Choose…</SelectItem>}
                        {field.options?.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
                    </SelectContent>
                </Select>,
            );
        case "member":
            return wrap(isTemplate(value)
                ? <TemplateInput id={id} value={value} onChange={onChange} ctx={ctx} />
                : <div className="flex gap-1"><div className="min-w-0 flex-1"><MemberPicker id={id} value={str ? [str] : []} onChange={(ids) => onChange(ids[0])} disabled={d} /></div><VariablePicker ctx={ctx} compact onPick={(p) => onChange(`{{${p}}}`)} /></div>);
        case "members":
            return wrap(<MemberPicker id={id} multiple value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} placeholder="Choose members" disabled={d} />);
        case "record":
            return wrap(<RecordPicker id={id} kind={field.record ?? "record"} value={value} onChange={onChange} ctx={ctx} />);
        case "event":
            return wrap(<EventPicker value={str} onChange={onChange} options={ctx.triggers.filter((t) => t.kind === "EVENT")} />);
        case "workflow":
            return wrap(<WorkflowPicker id={id} value={value} onChange={onChange} ctx={ctx} />);
        case "tools":
            return wrap(
                <OptionMultiPicker
                    id={id}
                    options={(ctx.library?.tools ?? []).filter((t) => t.can_use).map((t) => ({ id: t.tool, name: t.name, hint: t.read_only ? "read" : t.is_destructive ? "sensitive" : undefined }))}
                    value={Array.isArray(value) ? (value as string[]) : []}
                    onChange={onChange}
                    placeholder="Choose the tools the agent may call"
                    searchPlaceholder="Search tools…"
                    disabled={d}
                />,
            );
        case "cases":
            return wrap(<RowsEditor value={value} onChange={onChange} ctx={ctx} disabled={d} columns={[{ key: "key", label: "key", mono: true, width: "w-20" }, { key: "label", label: "Label" }, { key: "value", label: "Matches value", template: true }]} newRow={(i) => ({ key: `c${i + 1}`, label: "", value: "" })} />);
        case "fields_map":
            return wrap(<RowsEditor value={value} onChange={onChange} ctx={ctx} disabled={d} columns={[{ key: "key", label: "name", mono: true }, { key: "value", label: "Value", template: true }]} newRow={(i) => ({ key: `value_${i + 1}`, value: "" })} />);
        case "extract_fields":
            return wrap(<RowsEditor value={value} onChange={onChange} ctx={ctx} disabled={d} columns={[{ key: "key", label: "field", mono: true }, { key: "description", label: "What to extract" }]} newRow={(i) => ({ key: `field_${i + 1}`, description: "" })} />);
        case "webhook":
            return wrap(
                <>
                    <Select value={str || "__none"} onValueChange={(v) => onChange(v === "__none" ? "" : v)} disabled={d}>
                        <SelectTrigger id={id}><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="__none">Choose an endpoint</SelectItem>
                            {ctx.webhooks.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                    {!ctx.webhooks.length && <p className="text-xs text-muted-foreground">No outbound endpoints yet — add one under Webhooks.</p>}
                </>,
            );
        case "json":
            return <JsonInput id={id} label={label} help={help} value={value} onChange={onChange} placeholder={field.placeholder} ctx={ctx} />;
        case "approval_policy":
            return wrap(<PolicySelect id={id} value={str} onChange={onChange} disabled={d} />);
        case "conditions":
            return wrap(<ConditionsEditor value={(value as ConditionGroup) ?? { all: [] }} onChange={onChange} fields={ctx.triggerFields} paths={ctx.variables.map((v) => v.path)} disabled={d} />);
        default:
            return wrap(<TemplateInput id={id} value={value} onChange={onChange} ctx={ctx} placeholder={field.placeholder} />);
    }
}

/** Reusable approval policy (20 §4); "none" falls back to the single approver field. */
function PolicySelect({ id, value, onChange, disabled }: { id: string; value: string; onChange: (v: unknown) => void; disabled?: boolean }) {
    const policies = useApprovalPolicies({ limit: 200 });
    const rows = policies.data?.data ?? [];
    return (
        <>
            <Select value={value || "__none"} onValueChange={(v) => onChange(v === "__none" ? undefined : v)} disabled={disabled}>
                <SelectTrigger id={id}><SelectValue placeholder={policies.isPending ? "Loading…" : undefined} /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="__none">No policy — one approver</SelectItem>
                    {rows.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
            </Select>
            {policies.isError && <p className="text-xs text-danger">Policies could not be loaded.</p>}
        </>
    );
}

/** JSON text area that emits parsed values (keeps the text while it is invalid). Templates inside strings are allowed. */
export function JsonInput({ id, label, help, value, onChange, placeholder, ctx }: { id: string; label: React.ReactNode; help: React.ReactNode; value: unknown; onChange: (v: unknown) => void; placeholder?: string; ctx: FieldContext }) {
    const [text, setText] = useState(() => (value === undefined || value === null ? "" : typeof value === "string" ? value : JSON.stringify(value, null, 2)));
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        if (value === undefined || value === null) return;
        try {
            if (JSON.stringify(JSON.parse(text || "null")) !== JSON.stringify(value) && text !== value) setText(typeof value === "string" ? value : JSON.stringify(value, null, 2));
        } catch {
            /* keep the user's invalid draft */
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value]);
    const emit = (t: string) => {
        setText(t);
        if (!t.trim()) { setError(null); onChange(undefined); return; }
        // A whole-value template ({{steps.x.output.items}}) passes through as a string.
        if (/^\s*\{\{[^{}]+\}\}\s*$/.test(t)) { setError(null); onChange(t.trim()); return; }
        try {
            onChange(JSON.parse(t));
            setError(null);
        } catch {
            setError("Not valid JSON yet");
        }
    };
    return (
        <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
                {label}
                <VariablePicker ctx={ctx} compact onPick={(p) => emit(text.trim() ? `${text}"{{${p}}}"` : `{{${p}}}`)} />
            </div>
            <Textarea id={id} rows={4} className="font-mono text-xs" value={text} placeholder={placeholder ?? "{ } or {{steps.x.output}}"} disabled={ctx.disabled} onChange={(e) => emit(e.target.value)} />
            {error ? <p className="text-xs text-danger">{error}</p> : help}
            {!error && !help && <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><Braces className="size-3" /> JSON, or one variable for a whole list / object.</p>}
        </div>
    );
}
