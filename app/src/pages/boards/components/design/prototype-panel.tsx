import { Flag, MousePointerClick, Play, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
    BoardPrototypeActionOptions, BoardPrototypeDirectionOptions, BoardPrototypeEasingOptions, BoardPrototypeTransitionOptions, BoardPrototypeTriggerOptions,
} from "@/config/constants/dropdowns/boards/boards-design.options";
import type { BoardLive } from "@/pages/boards/engine/board-live";
import { selectedNodes, useLiveVersion } from "./design-utils";
import { NumberField, Section, TextField } from "./fields";
import { flowName, flowsOf, interactionsOf, newInteraction, screenOf, screensOf, setFlowStart, setInteractions, setSpeakerNotes, speakerNotes, type Interaction } from "./prototype";

/**
 * Prototype tab (21 §7): interactions on the selected layer (trigger → action → destination with a transition), flow
 * starting points and speaker notes on frames, and Present (prototype player or slides).
 * @perm edit: EDITOR · present: VIEWER
 */
export function PrototypePanel({ live, canEdit, currentPage, onPresent }: { live: BoardLive; canEdit: boolean; currentPage: string; onPresent: (mode: "prototype" | "slides", startId?: string) => void }) {
    useLiveVersion(live);
    const nodes = selectedNodes(live);
    const one = nodes.length === 1 ? nodes[0] : null;
    const screens = screensOf(live, currentPage);
    const flows = flowsOf(live, currentPage);
    const screen = one ? screenOf(live, one) : null;
    const list = one ? interactionsOf(one) : [];
    const update = (i: number, patch: (x: Interaction) => Interaction) => one && setInteractions(live, one.id, list.map((x, j) => (j === i ? patch(x) : x)));

    return (
        <fieldset disabled={!canEdit} className="min-w-0">
            <Section title="Present">
                <div className="grid grid-cols-2 gap-1.5">
                    <Button size="sm" className="h-8 text-xs" disabled={!screens.length} onClick={() => onPresent("prototype", flows[0]?.id ?? screen?.id)}><Play className="size-3.5" />Prototype</Button>
                    <Button size="sm" variant="outline" className="h-8 text-xs" disabled={!screens.length} onClick={() => onPresent("slides", screen?.id)}>Slides</Button>
                </div>
                {!screens.length && <p className="text-xs text-muted-foreground">Add frames to this page to prototype or present them.</p>}
                {flows.length > 0 && (
                    <div className="space-y-0.5">
                        <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Flows</div>
                        {flows.map((f) => (
                            <button key={f.id} type="button" disabled={false} className="flex w-full items-center gap-2 rounded px-1 py-1 text-left text-xs hover:bg-accent" onClick={() => onPresent("prototype", f.id)}>
                                <Flag className="size-3.5 shrink-0 text-[color:var(--chart-2)]" /><span className="truncate">{f.name}</span><Play className="ml-auto size-3 text-muted-foreground" />
                            </button>
                        ))}
                    </div>
                )}
            </Section>
            {!one ? (
                <p className="p-3 text-xs text-muted-foreground">Select a layer to add interactions, or a frame to make it a flow start and add speaker notes.</p>
            ) : (
                <>
                    {screen && screen.id === one.id && (
                        <Section title="Frame">
                            {flowName(one) ? (
                                <div className="flex items-center gap-1">
                                    <Flag className="size-3.5 shrink-0 text-[color:var(--chart-2)]" />
                                    <TextField label="Flow name" value={flowName(one) ?? ""} onCommit={(v) => setFlowStart(live, one.id, v.trim() || null)} />
                                    <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label="Remove flow start" onClick={() => setFlowStart(live, one.id, null)}><Trash2 className="size-3.5" /></Button>
                                </div>
                            ) : <Button variant="outline" size="sm" className="h-7 w-full text-xs" onClick={() => setFlowStart(live, one.id, `Flow ${flows.length + 1}`)}><Flag className="size-3.5" />Add flow starting point</Button>}
                            <Textarea defaultValue={speakerNotes(one)} key={one.id} onBlur={(e) => e.target.value !== speakerNotes(one) && setSpeakerNotes(live, one.id, e.target.value)} placeholder="Speaker notes (shown while presenting slides)" rows={3} className="text-xs" aria-label="Speaker notes" />
                        </Section>
                    )}
                    <Section title="Interactions" onAdd={() => setInteractions(live, one.id, [...list, newInteraction(screens.find((s) => s.id !== screen?.id)?.id ?? null)])} addLabel="Add interaction">
                        {list.length === 0 && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><MousePointerClick className="size-3.5" />No interactions. Click + to make this layer go somewhere.</p>}
                        {list.map((it, i) => {
                            const needsDest = ["NAVIGATE", "OPEN_OVERLAY", "SWAP_OVERLAY", "SCROLL_TO"].includes(it.action.type);
                            const directional = ["MOVE_IN", "PUSH", "SLIDE_IN"].includes(it.transition.type);
                            return (
                                <div key={it.id} className="space-y-1.5 rounded-md border p-1.5">
                                    <div className="flex items-center gap-1">
                                        <Pick label="Trigger" value={it.trigger.type} options={BoardPrototypeTriggerOptions} onChange={(v) => update(i, (x) => ({ ...x, trigger: { ...x.trigger, type: v as Interaction["trigger"]["type"] } }))} />
                                        <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label="Remove interaction" onClick={() => setInteractions(live, one.id, list.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /></Button>
                                    </div>
                                    {it.trigger.type === "AFTER_DELAY" && <NumberField label="Delay" suffix="ms" value={it.trigger.delay_ms ?? 800} min={0} max={60000} decimals={0} onCommit={(v) => update(i, (x) => ({ ...x, trigger: { ...x.trigger, delay_ms: v } }))} />}
                                    {it.trigger.type === "ON_KEY" && <TextField label="Key" value={it.trigger.key ?? ""} placeholder="Key (e.g. ArrowRight, Enter, a)" onCommit={(v) => update(i, (x) => ({ ...x, trigger: { ...x.trigger, key: v.trim() } }))} />}
                                    <Pick label="Action" value={it.action.type} options={BoardPrototypeActionOptions} onChange={(v) => update(i, (x) => ({ ...x, action: { ...x.action, type: v as Interaction["action"]["type"] } }))} />
                                    {needsDest && (
                                        <Pick label="Destination" value={it.action.destination_id ?? ""} placeholder="Choose a frame" options={screens.filter((s) => s.id !== screen?.id || it.action.type === "SCROLL_TO").map((s) => ({ id: s.id, label: s.name }))}
                                            onChange={(v) => update(i, (x) => ({ ...x, action: { ...x.action, destination_id: v } }))} />
                                    )}
                                    {it.action.type === "OPEN_URL" && <TextField label="Link" value={it.action.url ?? ""} placeholder="https://…" onCommit={(v) => update(i, (x) => ({ ...x, action: { ...x.action, url: v.trim() } }))} />}
                                    {needsDest && it.action.type !== "SCROLL_TO" && (
                                        <>
                                            <div className="grid grid-cols-2 gap-1.5">
                                                <Pick label="Animation" value={it.transition.type} options={BoardPrototypeTransitionOptions} onChange={(v) => update(i, (x) => ({ ...x, transition: { ...x.transition, type: v as Interaction["transition"]["type"] } }))} />
                                                {directional ? <Pick label="Direction" value={it.transition.direction ?? "LEFT"} options={BoardPrototypeDirectionOptions} onChange={(v) => update(i, (x) => ({ ...x, transition: { ...x.transition, direction: v as "LEFT" } }))} /> : <span />}
                                            </div>
                                            {it.transition.type !== "INSTANT" && (
                                                <div className="grid grid-cols-2 gap-1.5">
                                                    <Pick label="Easing" value={it.transition.easing} options={BoardPrototypeEasingOptions} onChange={(v) => update(i, (x) => ({ ...x, transition: { ...x.transition, easing: v } }))} />
                                                    <NumberField label="ms" value={it.transition.duration_ms} min={0} max={5000} decimals={0} onCommit={(v) => update(i, (x) => ({ ...x, transition: { ...x.transition, duration_ms: v } }))} />
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            );
                        })}
                        {list.length > 0 && <Button variant="ghost" size="sm" className="h-7 w-full text-xs" onClick={() => setInteractions(live, one.id, [...list, newInteraction(null)])}><Plus className="size-3.5" />Another interaction</Button>}
                    </Section>
                </>
            )}
        </fieldset>
    );
}

function Pick({ label, value, options, onChange, placeholder }: { label: string; value: string; options: { id: string; label: string }[]; onChange: (v: string) => void; placeholder?: string }) {
    return (
        <Select value={value || undefined} onValueChange={onChange}>
            <SelectTrigger className="h-7 min-w-0 flex-1 text-xs" aria-label={label}><SelectValue placeholder={placeholder ?? label} /></SelectTrigger>
            <SelectContent>{options.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
        </Select>
    );
}
