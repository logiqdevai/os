import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ListEditor, listUid, type ListEditorItem } from "@/components/ui/list-editor";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCreateProjectTemplate, useProjectTypes, usePublishProjectTemplateVersion, useUpdateProjectTemplate } from "@/features/projects/hooks/use-projects";
import type { ProjectTemplate, TemplateStructure } from "@/features/projects/interfaces/projects.interfaces";
import { TaskPriorityFormOptions } from "@/config/constants/dropdowns/tasks/task-form.options";
import type { TaskPriority } from "@/features/tasks/interfaces/tasks.interfaces";
import { PriorityGlyph } from "@/pages/tasks/components/task-badges";

type MilestoneRow = ListEditorItem & { key: string; name: string; offset: string; customer_visible: boolean; is_billing_milestone: boolean; description?: string };
type TaskRow = ListEditorItem & { title: string; milestone_key: string; offset: string; priority: TaskPriority; estimate_points?: number; description?: string };
type ItemRow = ListEditorItem & { title: string; is_required: boolean };
type ChecklistRow = ListEditorItem & { name: string; phase?: string; items: ItemRow[] };

interface FormState {
    name: string;
    description: string;
    typeId: string;
    milestones: MilestoneRow[];
    tasks: TaskRow[];
    checklists: ChecklistRow[];
}

const NONE = "__none";
const toOffset = (s: string) => (s.trim() === "" || Number.isNaN(Number(s)) ? undefined : Math.round(Number(s)));
const fromOffset = (n: number | undefined) => (n === undefined || n === null ? "" : String(n));

function toForm(t: ProjectTemplate | null): FormState {
    const s: TemplateStructure = t?.current_version?.structure ?? {};
    return {
        name: t?.name ?? "",
        description: t?.description ?? "",
        typeId: t?.type?.id ?? NONE,
        milestones: (s.milestones ?? []).map((m, i) => ({
            uid: listUid(), key: m.key ?? `m${i + 1}`, name: m.name, offset: fromOffset(m.offset_days), description: m.description,
            customer_visible: m.customer_visible ?? true, is_billing_milestone: !!m.is_billing_milestone,
        })),
        tasks: (s.tasks ?? []).map((x) => ({
            uid: listUid(), title: x.title, milestone_key: x.milestone_key ?? NONE, offset: fromOffset(x.offset_days),
            priority: (x.priority as TaskPriority) ?? "NONE", estimate_points: x.estimate_points, description: x.description,
        })),
        checklists: (s.checklists ?? []).map((c) => ({
            uid: listUid(), name: c.name, phase: c.phase,
            items: (c.items ?? []).map((it) => (typeof it === "string" ? { uid: listUid(), title: it, is_required: false } : { uid: listUid(), title: it.title, is_required: !!it.is_required })),
        })),
    };
}

/** Form rows → API structure. Empty rows are dropped; workstreams / deliverables of the current version are kept as they are. */
function toStructure(f: FormState, base: TemplateStructure | undefined): TemplateStructure {
    const milestones = f.milestones.filter((m) => m.name.trim());
    const keys = new Set(milestones.map((m) => m.key));
    return {
        milestones: milestones.map((m) => ({ key: m.key, name: m.name.trim(), description: m.description, offset_days: toOffset(m.offset), customer_visible: m.customer_visible, is_billing_milestone: m.is_billing_milestone })),
        workstreams: base?.workstreams ?? [],
        deliverables: (base?.deliverables ?? []).map((d) => ({ ...d, milestone_key: d.milestone_key && keys.has(d.milestone_key) ? d.milestone_key : undefined })),
        tasks: f.tasks.filter((t) => t.title.trim()).map((t) => ({
            title: t.title.trim(), description: t.description, priority: t.priority, estimate_points: t.estimate_points,
            milestone_key: t.milestone_key !== NONE && keys.has(t.milestone_key) ? t.milestone_key : undefined, offset_days: toOffset(t.offset),
        })),
        checklists: f.checklists.filter((c) => c.name.trim()).map((c) => ({
            name: c.name.trim(), phase: c.phase, items: c.items.filter((i) => i.title.trim()).map((i) => ({ title: i.title.trim(), is_required: i.is_required })),
        })),
    };
}

function DayInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
    return (
        <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Day</span>
            <Input type="number" inputMode="numeric" className="h-8 w-20" placeholder="—" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
        </div>
    );
}

function SectionHeading({ title, hint }: { title: string; hint: string }) {
    return (
        <div>
            <h3 className="text-[13px] font-medium text-foreground">{title}</h3>
            <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
    );
}

/**
 * New / edit project template (05 §36–37): structured lists for milestones, starter tasks and checklists (add, edit in
 * place, reorder, remove). Editing the content publishes a new immutable version; projects keep the version they used.
 * @perm projects.settings.manage · @api POST /project-templates · PATCH /project-templates/:id · POST /project-templates/:id/versions
 */
export function TemplateDialog({ open, onOpenChange, template }: { open: boolean; onOpenChange: (o: boolean) => void; template: ProjectTemplate | null }) {
    const types = useProjectTypes();
    const create = useCreateProjectTemplate();
    const update = useUpdateProjectTemplate();
    const publish = usePublishProjectTemplateVersion();
    const [form, setForm] = useState<FormState>(() => toForm(template));
    const [key, setKey] = useState<string | null>(null);
    const current = `${open}-${template?.id ?? "new"}-${template?.current_version?.id ?? ""}`;
    if (key !== current) {
        setKey(current);
        setForm(toForm(template));
    }
    const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
    const pending = create.isPending || publish.isPending;
    const milestoneOptions = form.milestones.filter((m) => m.name.trim());

    const save = async () => {
        const structure = toStructure(form, template?.current_version?.structure);
        const meta = { name: form.name.trim(), description: form.description.trim() || undefined, type_id: form.typeId !== NONE ? form.typeId : undefined };
        if (!template) {
            create.mutate({ ...meta, structure }, { onSuccess: () => onOpenChange(false) });
            return;
        }
        const metaChanged = meta.name !== template.name || (meta.description ?? null) !== (template.description ?? null) || (meta.type_id ?? null) !== (template.type?.id ?? null);
        if (metaChanged) update.mutate({ id: template.id, ...meta, type_id: meta.type_id ?? null });
        const before = JSON.stringify(toStructure(toForm(template), template.current_version?.structure));
        if (JSON.stringify(structure) !== before) await publish.mutateAsync({ id: template.id, structure, change_summary: "Edited in project setup" });
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
            <DialogContent className="flex max-h-[92vh] flex-col gap-0 p-0 sm:max-w-2xl">
                <DialogHeader className="border-b border-border px-5 py-4">
                    <DialogTitle>{template ? "Edit template" : "New template"}</DialogTitle>
                    <DialogDescription>
                        {template ? `Saving content changes publishes v${(template.current_version?.version_number ?? 1) + 1}. Existing projects are not changed.` : "Days count from the project's planned start. Versions are immutable: editing later publishes a new version."}
                    </DialogDescription>
                </DialogHeader>
                <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5"><Label htmlFor="tpl-name">Name</Label><Input id="tpl-name" autoFocus value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Mobile app (12 weeks)" /></div>
                        <div className="space-y-1.5">
                            <Label>Type</Label>
                            <Select value={form.typeId} onValueChange={(v) => set("typeId", v)}>
                                <SelectTrigger aria-label="Type"><SelectValue /></SelectTrigger>
                                <SelectContent><SelectItem value={NONE}>No type</SelectItem>{types.data?.filter((t) => !t.archived_at || t.id === form.typeId).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className="space-y-1.5"><Label htmlFor="tpl-desc">Description</Label><Input id="tpl-desc" value={form.description} onChange={(e) => set("description", e.target.value)} /></div>

                    <section className="space-y-2">
                        <SectionHeading title="Milestones" hint="Each milestone is dated this many days after the project start." />
                        <ListEditor<MilestoneRow>
                            label="Milestones"
                            items={form.milestones}
                            onChange={(v) => set("milestones", v)}
                            create={() => ({ key: `m_${listUid()}`, name: "", offset: "", customer_visible: true, is_billing_milestone: false })}
                            addLabel="Add milestone"
                            emptyText="No milestones yet"
                            itemLabel={(m, i) => m.name || `milestone ${i + 1}`}
                            renderItem={(m, { update: u, autoFocus }) => (
                                <div className="space-y-2">
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                        <Input className="h-8 flex-1" autoFocus={autoFocus} placeholder="Milestone name" aria-label="Milestone name" value={m.name} onChange={(e) => u({ name: e.target.value })} />
                                        <DayInput label="Days from start" value={m.offset} onChange={(offset) => u({ offset })} />
                                    </div>
                                    <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                                        <label className="flex items-center gap-1.5"><Checkbox checked={m.customer_visible} onCheckedChange={(v) => u({ customer_visible: v === true })} /> Visible to customer</label>
                                        <label className="flex items-center gap-1.5"><Checkbox checked={m.is_billing_milestone} onCheckedChange={(v) => u({ is_billing_milestone: v === true })} /> Billing milestone</label>
                                    </div>
                                </div>
                            )}
                        />
                    </section>

                    <section className="space-y-2">
                        <SectionHeading title="Starter tasks" hint="Created in the project; the due date is this many days after the start." />
                        <ListEditor<TaskRow>
                            label="Starter tasks"
                            items={form.tasks}
                            onChange={(v) => set("tasks", v)}
                            create={() => ({ title: "", milestone_key: NONE, offset: "", priority: "NONE" })}
                            addLabel="Add task"
                            emptyText="No starter tasks"
                            itemLabel={(t, i) => t.title || `task ${i + 1}`}
                            renderItem={(t, { update: u, autoFocus }) => (
                                <div className="space-y-2">
                                    <Input className="h-8" autoFocus={autoFocus} placeholder="Task title" aria-label="Task title" value={t.title} onChange={(e) => u({ title: e.target.value })} />
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Select value={t.priority} onValueChange={(v) => u({ priority: v as TaskPriority })}>
                                            <SelectTrigger className="h-8 w-36" aria-label="Priority"><SelectValue /></SelectTrigger>
                                            <SelectContent>{TaskPriorityFormOptions.map((o) => <SelectItem key={o.id} value={o.id}><span className="flex items-center gap-2"><PriorityGlyph priority={o.id} />{o.label}</span></SelectItem>)}</SelectContent>
                                        </Select>
                                        <Select value={milestoneOptions.some((m) => m.key === t.milestone_key) ? t.milestone_key : NONE} onValueChange={(v) => u({ milestone_key: v })}>
                                            <SelectTrigger className="h-8 w-44" aria-label="Milestone"><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value={NONE}>No milestone</SelectItem>
                                                {milestoneOptions.map((m) => <SelectItem key={m.key} value={m.key}>{m.name}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                        <DayInput label="Due days from start" value={t.offset} onChange={(offset) => u({ offset })} />
                                    </div>
                                </div>
                            )}
                        />
                    </section>

                    <section className="space-y-2">
                        <SectionHeading title="Checklists" hint="Phase checklists (e.g. launch); required items block project completion." />
                        <ListEditor<ChecklistRow>
                            label="Checklists"
                            items={form.checklists}
                            onChange={(v) => set("checklists", v)}
                            create={() => ({ name: "", items: [] })}
                            addLabel="Add checklist"
                            emptyText="No checklists"
                            itemLabel={(c, i) => c.name || `checklist ${i + 1}`}
                            renderItem={(c, { update: u, autoFocus }) => (
                                <div className="space-y-2">
                                    <Input className="h-8" autoFocus={autoFocus} placeholder="Checklist name (e.g. Launch checklist)" aria-label="Checklist name" value={c.name} onChange={(e) => u({ name: e.target.value })} />
                                    <ListEditor<ItemRow>
                                        label={`${c.name || "Checklist"} items`}
                                        items={c.items}
                                        onChange={(items) => u({ items })}
                                        create={() => ({ title: "", is_required: false })}
                                        addLabel="Add item"
                                        itemLabel={(it, i) => it.title || `item ${i + 1}`}
                                        renderItem={(it, { update: ui, autoFocus: af }) => (
                                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                                <Input className="h-8 flex-1" autoFocus={af} placeholder="Item" aria-label="Checklist item" value={it.title} onChange={(e) => ui({ title: e.target.value })} />
                                                <label className="flex items-center gap-1.5 text-xs text-muted-foreground"><Checkbox checked={it.is_required} onCheckedChange={(v) => ui({ is_required: v === true })} /> Required</label>
                                            </div>
                                        )}
                                    />
                                </div>
                            )}
                        />
                    </section>
                </div>
                <DialogFooter className="border-t border-border px-5 py-3">
                    <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
                    <Button disabled={!form.name.trim()} loading={pending} onClick={() => void save()}>{template ? "Save" : "Create template"}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
