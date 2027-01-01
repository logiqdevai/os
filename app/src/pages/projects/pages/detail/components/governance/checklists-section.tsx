import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ListChecks, ListPlus, MoreHorizontal, Pencil, Plus, SquarePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Section } from "@/components/ui/page";
import { ProgressBar } from "@/components/ui/progress-bar";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { usePermissions } from "@/hooks/use-permission";
import { useGovernance, useGovernanceDelete, useGovernancePatch, useGovernancePost } from "@/features/projects/hooks/use-projects";
import type { ChecklistPhase, ProjectChecklist, ProjectChecklistItem } from "@/features/projects/interfaces/projects.interfaces";
import { ChecklistPhaseFormOptions } from "@/config/constants/dropdowns/projects/project-form.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";

/**
 * Phase checklists (05 §92). Required items that are still open block project completion.
 * @perm VIEW projects.projects.read · edit / tick projects.projects.update · item → task tasks.tasks.create
 * @api /projects/:id/checklists · /checklists/:cid/items · POST /checklists/:cid/items/:iid/task
 */
/** Optimistic checklist change: rewrite the items and recount progress, so ticks, adds and deletes show at once. */
const withItems = (fn: (items: ProjectChecklistItem[]) => ProjectChecklistItem[]) => (c: ProjectChecklist): ProjectChecklist => {
    const items = fn(c.items);
    return {
        ...c,
        items,
        progress: {
            ...c.progress,
            total: items.length,
            done: items.filter((i) => i.is_completed).length,
            required_open: items.filter((i) => i.is_required && !i.is_completed).length,
        },
    };
};

export function ChecklistsSection({ projectId, readOnly }: { projectId: string; readOnly: boolean }) {
    const p = usePermissions();
    const checklists = useGovernance<ProjectChecklist[]>(projectId, "checklists");
    const toggle = useGovernancePatch("Could not update the item");
    const addItem = useGovernancePost("Could not add the item");
    const removeItem = useGovernanceDelete("Could not delete the item");
    const removeList = useGovernanceDelete("Could not delete the checklist");
    // The task link appears on the item once it is created (no toast).
    const makeTask = useGovernancePost("Could not create the task");
    const patchItem = (c: ProjectChecklist, i: ProjectChecklistItem, dto: Partial<ProjectChecklistItem>) =>
        toggle.mutate({
            id: projectId, path: `checklists/${c.id}/items/${i.id}`, dto,
            patch: { id: c.id, value: withItems((items) => items.map((x) => (x.id === i.id ? { ...x, ...dto } : x))) },
        });
    const canEdit = p.can("projects.projects.update") && !readOnly;
    const canTask = p.can("tasks.tasks.create") && !readOnly;
    const [creating, setCreating] = useState(false);
    const [deleting, setDeleting] = useState<ProjectChecklist | null>(null);
    const [drafts, setDrafts] = useState<Record<string, { title: string; required: boolean }>>({});

    const add = (c: ProjectChecklist) => {
        const d = drafts[c.id];
        if (!d?.title.trim()) return;
        const title = d.title.trim();
        const temp = { id: `temp-${Date.now()}`, title, is_required: d.required, is_completed: false, task_id: null, task: null } as unknown as ProjectChecklistItem;
        // Appears at once (temporary id, replaced by the refresh); the input clears immediately for the next item.
        addItem.mutate({ id: projectId, path: `checklists/${c.id}/items`, dto: { title, is_required: d.required }, patch: { id: c.id, value: withItems((items) => [...items, temp]) } });
        setDrafts((x) => ({ ...x, [c.id]: { title: "", required: d.required } }));
    };

    return (
        <Section
            id="project-checklists"
            title="Checklists"
            description="Kickoff, QA, launch, handover and closeout checks. Required items block completion."
            actions={canEdit && <Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus /> New checklist</Button>}
        >
            {checklists.isPending ? <ListSkeleton rows={3} /> : checklists.error ? <ErrorState error={checklists.error} onRetry={() => checklists.refetch()} /> : !checklists.data.length ? (
                <div className="rounded-lg border border-border bg-card"><EmptyState compact icon={ListChecks} title="No checklists" description="Add a launch or closeout checklist so nothing is forgotten." /></div>
            ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                    {checklists.data.map((c) => {
                        const pct = c.progress.total ? Math.round((c.progress.done / c.progress.total) * 100) : 0;
                        const draft = drafts[c.id] ?? { title: "", required: false };
                        return (
                            <div key={c.id} id={`project-checklist-${c.id}`} className="scroll-mt-4 rounded-lg border border-border bg-card">
                                <div className="flex items-start gap-2 border-b border-border-soft p-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-medium text-foreground">{c.name}</span>
                                            {c.phase && <Badge variant="neutral">{getDropdownOptionLabel(ChecklistPhaseFormOptions, c.phase)}</Badge>}
                                            {c.progress.required_open > 0 && <Badge variant="warning">{c.progress.required_open} required open</Badge>}
                                        </div>
                                        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                                            <ProgressBar value={pct} tone={pct === 100 ? "success" : "default"} className="max-w-40" />
                                            <span className="tabular">{c.progress.done}/{c.progress.total}</span>
                                        </div>
                                    </div>
                                    {canEdit && (
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${c.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setDeleting(c)}><Trash2 /> Delete checklist</DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    )}
                                </div>
                                <ul className="divide-y divide-border-soft">
                                    {c.items.map((i) => (
                                        <li key={i.id} id={`project-checklist-item-${i.id}`} className="flex items-center gap-2.5 px-3 py-2">
                                            <Checkbox
                                                id={`ci-${i.id}`}
                                                checked={i.is_completed}
                                                disabled={!canEdit || i.id.startsWith("temp-")}
                                                onCheckedChange={(v) => patchItem(c, i, { is_completed: v === true })}
                                                aria-label={i.title}
                                            />
                                            <label htmlFor={`ci-${i.id}`} className={cn("min-w-0 flex-1 text-[13px]", i.is_completed ? "text-muted-foreground line-through" : "text-foreground")}>{i.title}</label>
                                            {i.is_required && <Badge variant={i.is_completed ? "neutral" : "warning"}>Required</Badge>}
                                            {i.task && <Link to={Routes.tasks.task(i.task.identifier)} className="font-mono text-xs text-info hover:underline">{i.task.identifier}</Link>}
                                            {(canEdit || (canTask && !i.task_id)) && !i.id.startsWith("temp-") && (
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${i.title}`}><MoreHorizontal /></Button></DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        {canTask && !i.task_id && (
                                                            <DropdownMenuItem onSelect={() => makeTask.mutate({ id: projectId, path: `checklists/${c.id}/items/${i.id}/task` })}>
                                                                <SquarePlus /> Create task
                                                            </DropdownMenuItem>
                                                        )}
                                                        {canEdit && (
                                                            <>
                                                                <DropdownMenuItem onSelect={() => patchItem(c, i, { is_required: !i.is_required })}>
                                                                    <ListChecks /> {i.is_required ? "Make optional" : "Make required"}
                                                                </DropdownMenuItem>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => removeItem.mutate({ id: projectId, path: `checklists/${c.id}/items/${i.id}`, patch: { id: c.id, value: withItems((items) => items.filter((x) => x.id !== i.id)) } })}><Trash2 /> Delete item</DropdownMenuItem>
                                                            </>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            )}
                                        </li>
                                    ))}
                                    {!c.items.length && <li className="px-3 py-3 text-xs text-muted-foreground">No items yet.</li>}
                                </ul>
                                {canEdit && (
                                    <form className="flex flex-col gap-2 border-t border-border-soft p-2.5 sm:flex-row sm:items-center" onSubmit={(e) => { e.preventDefault(); add(c); }}>
                                        <Input className="h-8 flex-1" placeholder="Add an item…" value={draft.title} aria-label={`New item for ${c.name}`} onChange={(e) => setDrafts((x) => ({ ...x, [c.id]: { ...draft, title: e.target.value } }))} />
                                        <div className="flex items-center gap-2">
                                            <Switch id={`req-${c.id}`} checked={draft.required} onCheckedChange={(v) => setDrafts((x) => ({ ...x, [c.id]: { ...draft, required: v } }))} />
                                            <Label htmlFor={`req-${c.id}`} className="text-xs font-normal">Required</Label>
                                            <Button type="submit" size="sm" variant="outline" disabled={!draft.title.trim()}><ListPlus /> Add</Button>
                                        </div>
                                    </form>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
            <NewChecklistDialog projectId={projectId} open={creating} onOpenChange={setCreating} />
            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title={`Move “${deleting?.name}” to the trash?`}
                description="The checklist and its items go to the Projects trash and stop blocking completion. You can restore them until the trash period ends. Linked tasks are kept."
                confirmText="Delete checklist"
                variant="destructive"
                onConfirm={() => { if (deleting) removeList.mutate({ id: projectId, path: `checklists/${deleting.id}`, removeId: deleting.id }); setDeleting(null); }}
            />
        </Section>
    );
}

type DraftItem = { key: string; title: string; is_required: boolean };

/** New checklist: name, phase and items added one by one (each editable, removable and required or optional). */
function NewChecklistDialog({ projectId, open, onOpenChange }: { projectId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
    const create = useGovernancePost("Could not add the checklist");
    const [name, setName] = useState("");
    const [phase, setPhase] = useState<ChecklistPhase>("launch");
    const [items, setItems] = useState<DraftItem[]>([]);
    const [draft, setDraft] = useState<{ title: string; is_required: boolean }>({ title: "", is_required: false });
    const [editing, setEditing] = useState<{ key: string; title: string } | null>(null);
    useEffect(() => {
        if (open) {
            setName("");
            setPhase("launch");
            setItems([]);
            setDraft({ title: "", is_required: false });
            setEditing(null);
        }
    }, [open]);
    const addDraft = () => {
        const title = draft.title.trim();
        if (!title) return;
        setItems((x) => [...x, { key: `${Date.now()}-${x.length}`, title, is_required: draft.is_required }]);
        // Keeps the Required choice for the next item, so a run of required items is quick to add.
        setDraft((d) => ({ ...d, title: "" }));
    };
    const update = (key: string, patch: Partial<DraftItem>) => setItems((x) => x.map((i) => (i.key === key ? { ...i, ...patch } : i)));
    const saveEdit = () => {
        if (!editing) return;
        const title = editing.title.trim();
        if (title) update(editing.key, { title });
        setEditing(null);
    };
    const submit = () => {
        if (!name.trim()) return;
        // An item typed but not yet added is kept too.
        const pending = draft.title.trim() ? [...items, { key: "pending", title: draft.title.trim(), is_required: draft.is_required }] : items;
        create.mutate({ id: projectId, path: "checklists", dto: { name: name.trim(), phase, items: pending.map(({ title, is_required }) => ({ title, is_required })) } }, { onSuccess: () => onOpenChange(false) });
    };
    const count = items.length + (draft.title.trim() ? 1 : 0);
    return (
        <Dialog open={open} onOpenChange={(o) => !create.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-lg">
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
                    <DialogHeader>
                        <DialogTitle>New checklist</DialogTitle>
                        <DialogDescription>Add the items one by one. Required items must be ticked before the project can complete.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
                        <div className="space-y-1.5">
                            <Label htmlFor="cl-name">Name</Label>
                            <Input id="cl-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Launch checklist" maxLength={200} />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Phase</Label>
                            <Select value={phase} onValueChange={(v) => setPhase(v as ChecklistPhase)}>
                                <SelectTrigger aria-label="Phase"><SelectValue /></SelectTrigger>
                                <SelectContent>{ChecklistPhaseFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="cl-new-item">Items</Label>
                        <div className="rounded-md border border-border">
                            {items.length > 0 && (
                                <ul className="max-h-64 divide-y divide-border-soft overflow-y-auto">
                                    {items.map((i) => (
                                        <li key={i.key} className="flex items-center gap-2 px-2.5 py-1.5">
                                            {editing?.key === i.key ? (
                                                <Input
                                                    className="h-8 flex-1"
                                                    autoFocus
                                                    value={editing.title}
                                                    maxLength={300}
                                                    aria-label="Item title"
                                                    onChange={(e) => setEditing({ key: i.key, title: e.target.value })}
                                                    onBlur={saveEdit}
                                                    onKeyDown={(e) => {
                                                        if (e.key === "Enter") { e.preventDefault(); saveEdit(); }
                                                        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setEditing(null); }
                                                    }}
                                                />
                                            ) : (
                                                <span className="min-w-0 flex-1 truncate text-[13px] text-foreground" title={i.title}>{i.title}</span>
                                            )}
                                            <div className="flex items-center gap-1.5">
                                                <Switch id={`cl-req-${i.key}`} checked={i.is_required} onCheckedChange={(v) => update(i.key, { is_required: v })} aria-label={`${i.title} is required`} />
                                                <Label htmlFor={`cl-req-${i.key}`} className="text-xs font-normal text-muted-foreground">Required</Label>
                                            </div>
                                            {editing?.key !== i.key && (
                                                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Edit ${i.title}`} onClick={() => setEditing({ key: i.key, title: i.title })}><Pencil /></Button>
                                            )}
                                            <Button type="button" variant="ghost" size="icon-sm" className="text-danger hover:text-danger" aria-label={`Remove ${i.title}`} onClick={() => { setItems((x) => x.filter((y) => y.key !== i.key)); if (editing?.key === i.key) setEditing(null); }}><Trash2 /></Button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            <div className={cn("flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center", items.length > 0 && "border-t border-border-soft")}>
                                <Input
                                    id="cl-new-item"
                                    className="h-8 flex-1"
                                    placeholder={items.length ? "Add another item…" : "DNS switched"}
                                    value={draft.title}
                                    maxLength={300}
                                    onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addDraft(); } }}
                                />
                                <div className="flex items-center gap-2">
                                    <Switch id="cl-new-req" checked={draft.is_required} onCheckedChange={(v) => setDraft((d) => ({ ...d, is_required: v }))} />
                                    <Label htmlFor="cl-new-req" className="text-xs font-normal">Required</Label>
                                    <Button type="button" size="sm" variant="outline" onClick={addDraft} disabled={!draft.title.trim()}><ListPlus /> Add</Button>
                                </div>
                            </div>
                        </div>
                        {!items.length && <p className="text-xs text-muted-foreground">Press Enter to add an item. You can also add items after creating the checklist.</p>}
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={create.isPending}>Cancel</Button>
                        <Button type="submit" loading={create.isPending} disabled={!name.trim()}>Create checklist{count ? ` (${count})` : ""}</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
