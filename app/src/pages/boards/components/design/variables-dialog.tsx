import { useEffect, useState } from "react";
import { Braces, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { BoardVariableTypeOptions } from "@/config/constants/dropdowns/boards/boards-design.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { cn } from "@/lib/utils";
import type { BoardLive } from "@/pages/boards/engine/board-live";
import { recordEdit, useLiveVersion, type Rgba } from "./design-utils";
import { ColorField, NumberField, TextField } from "./fields";

type VarType = "COLOR" | "FLOAT" | "STRING" | "BOOLEAN";
type Variable = { id: string; name: string; type: VarType; collectionId: string; valuesByMode: Record<string, unknown>; description: string; hiddenFromPublishing: boolean };
type Collection = { id: string; name: string; modes: { modeId: string; name: string }[]; defaultModeId: string; variableIds: string[] };
type VarEd = {
    getCollections(): Collection[];
    getVariablesForCollection(id: string): Variable[];
    addCollection(c: Collection): void;
    removeCollection(id: string): void;
    renameCollection(id: string, name: string): void;
    addVariable(v: Variable): void;
    removeVariable(id: string): void;
    renameVariable(id: string, name: string): void;
    updateVariableValue(id: string, modeId: string, value: unknown): void;
    addMode(collectionId: string, name?: string): string | undefined;
    removeMode(collectionId: string, modeId: string): void;
    renameMode(collectionId: string, modeId: string, name: string): void;
    getVariable(id: string): Variable | undefined;
};

const uid = (p: string) => `${p}:${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
const DEFAULTS: Record<VarType, unknown> = { COLOR: { r: 0.2, g: 0.4, b: 1, a: 1 }, FLOAT: 0, STRING: "", BOOLEAN: false };

/**
 * Local variables (21 §7): collections with modes (Light / Dark, brands), variables of four types with a value per mode.
 * Fills, strokes and numbers bind to them in the design panel; frames pick a mode. Every change is one undo step and
 * syncs live. Read-only people see the table without inputs.
 */
export function VariablesDialog({ live, open, onOpenChange, canEdit }: { live: BoardLive; open: boolean; onOpenChange: (o: boolean) => void; canEdit: boolean }) {
    useLiveVersion(open ? live : null);
    const ed = live.editor as unknown as VarEd;
    const collections = open ? ed.getCollections() : [];
    const [active, setActive] = useState<string | null>(null);
    useEffect(() => { if (open && (!active || !collections.some((c) => c.id === active))) setActive(collections[0]?.id ?? null); }, [open, collections, active]);
    const col = collections.find((c) => c.id === active) ?? null;
    const vars = col ? ed.getVariablesForCollection(col.id) : [];

    const addCollection = () => recordEdit(live, "Add collection", () => {
        const modeId = uid("mode");
        const c: Collection = { id: uid("collection"), name: collections.length ? `Collection ${collections.length + 1}` : "Tokens", modes: [{ modeId, name: "Default" }], defaultModeId: modeId, variableIds: [] };
        ed.addCollection(c);
        setActive(c.id);
    });
    const addVariable = (type: VarType) => {
        if (!col) return;
        recordEdit(live, "Add variable", () => ed.addVariable({
            id: uid("variable"), name: `${getDropdownOptionLabel(BoardVariableTypeOptions, type).toLowerCase()}-${vars.length + 1}`, type, collectionId: col.id,
            valuesByMode: Object.fromEntries(col.modes.map((m) => [m.modeId, structuredClone(DEFAULTS[type])])), description: "", hiddenFromPublishing: false,
        }));
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex h-[min(42rem,90dvh)] max-w-4xl flex-col gap-0 p-0">
                <DialogHeader className="border-b px-4 py-3">
                    <DialogTitle className="flex items-center gap-2 text-base"><Braces className="size-4" />Local variables</DialogTitle>
                    <DialogDescription className="text-xs">Design tokens with a value per mode. Bind them from the Fill, Stroke and number fields; frames choose a mode.</DialogDescription>
                </DialogHeader>
                <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
                    <div className="flex shrink-0 gap-1 overflow-x-auto border-b p-2 sm:w-48 sm:flex-col sm:overflow-x-visible sm:border-b-0 sm:border-r">
                        {collections.map((c) => (
                            <button key={c.id} type="button" onClick={() => setActive(c.id)} className={cn("shrink-0 truncate rounded-md px-2 py-1.5 text-left text-sm", c.id === active ? "bg-accent font-medium" : "hover:bg-accent/60")}>
                                {c.name} <span className="text-xs text-muted-foreground">{c.variableIds.length}</span>
                            </button>
                        ))}
                        {canEdit && <Button variant="ghost" size="sm" className="shrink-0 justify-start text-xs" onClick={addCollection}><Plus className="size-3.5" />Collection</Button>}
                    </div>
                    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                        {!col ? (
                            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
                                <Braces className="size-8" />No variables yet.
                                {canEdit && <Button size="sm" onClick={addCollection}><Plus className="size-4" />Create a collection</Button>}
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
                                    {canEdit ? <TextField label="Collection name" value={col.name} onCommit={(v) => v.trim() && recordEdit(live, "Rename collection", () => ed.renameCollection(col.id, v.trim()))} className="w-48" /> : <span className="text-sm font-medium">{col.name}</span>}
                                    <div className="ml-auto flex gap-1">
                                        {canEdit && <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => recordEdit(live, "Add mode", () => ed.addMode(col.id, col.modes.length === 1 ? "Dark" : `Mode ${col.modes.length + 1}`))}><Plus className="size-3.5" />Mode</Button>}
                                        {canEdit && (
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild><Button size="sm" className="h-7 text-xs"><Plus className="size-3.5" />Variable</Button></DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">{BoardVariableTypeOptions.map((t) => <DropdownMenuItem key={t.id} onClick={() => addVariable(t.id)}>{t.label}</DropdownMenuItem>)}</DropdownMenuContent>
                                            </DropdownMenu>
                                        )}
                                        {canEdit && <Button variant="ghost" size="icon" className="size-7" aria-label="Delete collection" onClick={() => recordEdit(live, "Delete collection", () => ed.removeCollection(col.id))}><Trash2 className="size-3.5" /></Button>}
                                    </div>
                                </div>
                                <ScrollArea className="min-h-0 flex-1">
                                    <table className="w-full min-w-[32rem] text-xs">
                                        <thead className="sticky top-0 z-10 bg-background">
                                            <tr className="border-b text-left text-muted-foreground">
                                                <th className="w-52 px-3 py-2 font-medium">Name</th>
                                                {col.modes.map((m) => (
                                                    <th key={m.modeId} className="px-2 py-1.5 font-medium">
                                                        <div className="flex items-center gap-1">
                                                            {canEdit ? <TextField label={`Mode ${m.name}`} value={m.name} onCommit={(v) => v.trim() && recordEdit(live, "Rename mode", () => ed.renameMode(col.id, m.modeId, v.trim()))} /> : m.name}
                                                            {canEdit && col.modes.length > 1 && <Button variant="ghost" size="icon" className="size-6 shrink-0" aria-label={`Delete mode ${m.name}`} onClick={() => recordEdit(live, "Delete mode", () => ed.removeMode(col.id, m.modeId))}><Trash2 className="size-3" /></Button>}
                                                        </div>
                                                    </th>
                                                ))}
                                                <th className="w-8" />
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {vars.length === 0 && <tr><td colSpan={col.modes.length + 2} className="px-3 py-6 text-center text-muted-foreground">No variables in this collection.</td></tr>}
                                            {vars.map((v) => (
                                                <tr key={v.id} className="border-b last:border-0">
                                                    <td className="px-3 py-1.5">
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="shrink-0 rounded bg-muted px-1 text-[10px] text-muted-foreground">{getDropdownOptionLabel(BoardVariableTypeOptions, v.type)}</span>
                                                            {canEdit ? <TextField label="Variable name" value={v.name} onCommit={(n) => n.trim() && recordEdit(live, "Rename variable", () => ed.renameVariable(v.id, n.trim()))} /> : <span className="truncate">{v.name}</span>}
                                                        </div>
                                                    </td>
                                                    {col.modes.map((m) => <td key={m.modeId} className="px-2 py-1.5"><ValueCell live={live} v={v} modeId={m.modeId} canEdit={canEdit} /></td>)}
                                                    <td className="pr-2">{canEdit && <Button variant="ghost" size="icon" className="size-6" aria-label={`Delete ${v.name}`} onClick={() => recordEdit(live, "Delete variable", () => ed.removeVariable(v.id))}><Trash2 className="size-3" /></Button>}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </ScrollArea>
                            </>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function ValueCell({ live, v, modeId, canEdit }: { live: BoardLive; v: Variable; modeId: string; canEdit: boolean }) {
    const ed = live.editor as unknown as VarEd;
    const value = v.valuesByMode[modeId];
    const set = (val: unknown) => recordEdit(live, "Change variable", () => ed.updateVariableValue(v.id, modeId, val));
    if (value && typeof value === "object" && "type" in (value as object) && (value as { type: string }).type === "VARIABLE_ALIAS") {
        const target = ed.getVariable((value as { id: string }).id);
        return <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5"><Braces className="size-3" />{target?.name ?? "Alias"}</span>;
    }
    if (!canEdit) return <span className="text-muted-foreground">{typeof value === "object" ? JSON.stringify(value).slice(0, 24) : String(value ?? "")}</span>;
    if (v.type === "COLOR") return <ColorField label={`${v.name} color`} color={(value as Rgba) ?? (DEFAULTS.COLOR as Rgba)} opacity={(value as Rgba)?.a ?? 1} onChange={(c) => set({ ...c, a: (value as Rgba)?.a ?? 1 })} onOpacity={(o) => set({ ...((value as Rgba) ?? DEFAULTS.COLOR), a: o })} />;
    if (v.type === "FLOAT") return <NumberField label="#" value={typeof value === "number" ? value : 0} onCommit={set} />;
    if (v.type === "BOOLEAN") return <Checkbox checked={value === true} onCheckedChange={(c) => set(!!c)} aria-label={v.name} />;
    return <TextField label={v.name} value={typeof value === "string" ? value : ""} onCommit={set} />;
}
