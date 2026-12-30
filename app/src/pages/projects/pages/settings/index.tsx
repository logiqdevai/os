import { useState } from "react";
import { ColorPicker } from "@/components/ui/color-picker";
import { useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, FileStack, Pencil, Plus, Tags } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SaveStatus } from "@/components/ui/save-status";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { TagsManager } from "@/components/ui/tags-manager";
import { usePermission } from "@/hooks/use-permission";
import { useCreateTag, useDeleteTag, useTags, useUpdateTag } from "@/features/crm/tags/hooks/use-tags";
import { useAutosave } from "@/hooks/use-autosave";
import {
    useArchiveProjectStatus,
    useArchiveProjectType,
    useCreateProjectStatus,
    useCreateProjectType,
    useProjectStatuses,
    useProjectTemplates,
    useProjectTypes,
    useUpdateProjectStatus,
    useUpdateProjectTemplate,
    useUpdateProjectType,
} from "@/features/projects/hooks/use-projects";
import type { ProjectStatus, ProjectStatusCategory, ProjectTemplate, ProjectType } from "@/features/projects/interfaces/projects.interfaces";
import { ProjectStatusCategoryFormOptions } from "@/config/constants/dropdowns/projects/project-form.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { ProjectStatusBadge } from "../../components/project-badges";
import { TemplateDialog } from "../../components/template-dialog";
import { TrashRetentionCard } from "@/pages/trash/components/trash-retention-card";

/**
 * /projects/settings?tab=statuses|types|templates|tags|trash — project setup.
 * @perm projects.settings.manage · tags tab platform.tags.manage · trash period projects.trash.manage (read-only otherwise)
 * @api /project-statuses · /project-types · /project-templates · /tags?entity_type=PROJECT
 * @audit status, type, template or tag changed · template version published
 */
export default function ProjectSettingsPage() {
    const [sp, setSp] = useSearchParams();
    const tab = sp.get("tab") ?? "statuses";
    const canTags = usePermission("platform.tags.manage");
    return (
        <Page width="wide">
            <PageHeader title="Project setup" description="Lifecycle statuses, project types, templates and tags for your organization." />
            <Tabs value={tab} onValueChange={(t) => setSp({ tab: t }, { replace: true })}>
                <TabsList>
                    <TabsTrigger value="statuses">Statuses</TabsTrigger>
                    <TabsTrigger value="types">Types</TabsTrigger>
                    <TabsTrigger value="templates">Templates</TabsTrigger>
                    {canTags && <TabsTrigger value="tags">Tags</TabsTrigger>}
                    <TabsTrigger value="trash">Trash</TabsTrigger>
                </TabsList>
                <TabsContent value="statuses" className="mt-4"><StatusesSection /></TabsContent>
                <TabsContent value="types" className="mt-4"><TypesSection /></TabsContent>
                <TabsContent value="templates" className="mt-4"><TemplatesSection /></TabsContent>
                {canTags && <TabsContent value="tags" className="mt-4"><ProjectTagsSection /></TabsContent>}
                <TabsContent value="trash" className="mt-4 max-w-2xl"><TrashRetentionCard module="PROJECTS" /></TabsContent>
            </Tabs>
        </Page>
    );
}

/** "Show archived" toggle used by the status and type lists. */
function ShowArchivedSwitch({ checked, onCheckedChange }: { checked: boolean; onCheckedChange: (v: boolean) => void }) {
    return <label className="flex items-center gap-2 text-[13px] text-muted-foreground"><Switch checked={checked} onCheckedChange={onCheckedChange} /> Show archived</label>;
}

function StatusesSection() {
    const [showArchived, setShowArchived] = useState(false);
    const statuses = useProjectStatuses(showArchived);
    const rows = statuses.data?.filter((s) => (showArchived ? !!s.archived_at : !s.archived_at));
    const archive = useArchiveProjectStatus();
    const [editing, setEditing] = useState<ProjectStatus | null>(null);
    const [open, setOpen] = useState(false);
    const [removing, setRemoving] = useState<ProjectStatus | null>(null);
    const columns: DataTableColumn<ProjectStatus>[] = [
        { key: "name", header: "Status", cell: (s) => <div className="flex items-center gap-2"><ProjectStatusBadge status={s} />{s.is_default && <span className="text-xs text-muted-foreground">Default</span>}</div> },
        { key: "category", header: "Category", hideBelow: "sm", cell: (s) => getDropdownOptionLabel(ProjectStatusCategoryFormOptions, s.category) },
        { key: "transitions", header: "Can move to", hideBelow: "lg", cell: (s) => (s.allowed_transitions.length ? s.allowed_transitions.join(", ") : <span className="text-ash">Any status</span>) },
        { key: "count", header: "Projects", className: "tabular text-right", headerClassName: "text-right", cell: (s) => s._count?.projects ?? 0 },
        {
            key: "actions", header: <span className="sr-only">Actions</span>, className: "w-20",
            cell: (s) => (
                <div className="flex justify-end gap-1">
                    {s.archived_at ? (
                        <Button variant="ghost" size="icon-sm" aria-label={`Restore ${s.name}`} onClick={() => archive.mutate(s.id)}><ArchiveRestore /></Button>
                    ) : (
                        <>
                            <Button variant="ghost" size="icon-sm" aria-label={`Edit ${s.name}`} onClick={() => { setEditing(s); setOpen(true); }}><Pencil /></Button>
                            <Button variant="ghost" size="icon-sm" aria-label={`Archive ${s.name}`} disabled={s.is_default} onClick={() => setRemoving(s)}><Archive /></Button>
                        </>
                    )}
                </div>
            ),
        },
    ];
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <ShowArchivedSwitch checked={showArchived} onCheckedChange={setShowArchived} />
                <Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}><Plus /> Add status</Button>
            </div>
            <DataTable columns={columns} data={rows} rowKey={(s) => s.id} loading={statuses.isFetching} error={statuses.error} onRetry={() => statuses.refetch()} empty={{ title: showArchived ? "No archived statuses" : "No statuses" }} />
            <StatusDialog open={open} onOpenChange={setOpen} status={editing} all={(statuses.data ?? []).filter((s) => !s.archived_at)} />
            <ConfirmationDialog
                isOpen={!!removing}
                onClose={() => setRemoving(null)}
                title={`Archive status ${removing?.name}?`}
                description={`${removing?._count?.projects ? `${removing._count.projects} project${removing._count.projects === 1 ? " uses" : "s use"} it and keep it; it can no longer be picked for other projects.` : "It can no longer be picked for projects."} Restore it from “Show archived”.`}
                confirmText="Archive"
                variant="destructive"
                onConfirm={() => { if (removing) archive.mutate(removing.id); setRemoving(null); }}
            />
        </div>
    );
}

/** New status (explicit "Add status") or edit one (autosaves; "Done" closes). */
function StatusDialog({ open, onOpenChange, status, all }: { open: boolean; onOpenChange: (o: boolean) => void; status: ProjectStatus | null; all: ProjectStatus[] }) {
    const create = useCreateProjectStatus();
    const update = useUpdateProjectStatus({ inline: true });
    const [name, setName] = useState("");
    const [category, setCategory] = useState<ProjectStatusCategory>("IN_PROGRESS");
    const [color, setColor] = useState("info");
    const [isDefault, setIsDefault] = useState(false);
    const [transitions, setTransitions] = useState<string[]>([]);
    const [key, setKey] = useState<string | null>(null);
    const [dirty, setDirty] = useState(false);
    const touch = <T,>(set: (v: T) => void) => (v: T) => { setDirty(true); set(v); };
    const current = `${open}-${status?.id ?? "new"}`;
    if (key !== current) {
        setKey(current);
        setDirty(false);
        setName(status?.name ?? "");
        setCategory(status?.category ?? "IN_PROGRESS");
        setColor(status?.color ?? "info");
        setIsDefault(status?.is_default ?? false);
        setTransitions(status?.allowed_transitions ?? []);
    }
    const pending = create.isPending;
    const dto = { name: name.trim(), category, color, is_default: isDefault, allowed_transitions: transitions };
    // While the dialog loads a status the values equal the server's, so only real edits are saved.
    const autosave = useAutosave({ value: dto, enabled: open && !!status && !!dto.name && dirty, save: (v) => update.mutateAsync({ id: status!.id, ...v }) });
    const close = () => { if (status && dto.name) autosave.flush(); onOpenChange(false); };
    const save = () => {
        if (status) return close();
        create.mutate(dto, { onSuccess: () => onOpenChange(false) });
    };
    return (
        <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : !pending && close())}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{status ? "Edit status" : "New status"}</DialogTitle>
                    <DialogDescription>The category drives reports and automation; the name is yours.</DialogDescription>
                    {status && <SaveStatus state={autosave} />}
                </DialogHeader>
                <div className="space-y-4">
                    <div className="space-y-1.5"><Label htmlFor="ps-name">Name</Label><Input id="ps-name" autoFocus value={name} onChange={(e) => touch(setName)(e.target.value)} placeholder="In delivery" /></div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label>Category</Label>
                            <Select value={category} onValueChange={(v) => touch(setCategory)(v as ProjectStatusCategory)}>
                                <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
                                <SelectContent>{ProjectStatusCategoryFormOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label>Color</Label>
                            <ColorPicker label="Color" value={color} onChange={touch(setColor)} />
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <Label>Can move to (none selected = any status)</Label>
                        <div className="flex flex-wrap gap-1.5">
                            {all.filter((s) => s.id !== status?.id).map((s) => {
                                const on = transitions.includes(s.slug);
                                return (
                                    <button key={s.id} type="button" aria-pressed={on} onClick={() => touch(setTransitions)(on ? transitions.filter((t) => t !== s.slug) : [...transitions, s.slug])}>
                                        <Badge variant={on ? "info" : "outline"}>{s.name}</Badge>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    <div className="flex items-center justify-between rounded-md border border-border p-3"><span className="text-[13px]">Default for new projects</span><Switch checked={isDefault} onCheckedChange={touch(setIsDefault)} aria-label="Default status" /></div>
                </div>
                <DialogFooter>
                    {status ? (
                        <Button onClick={close}>Done</Button>
                    ) : (
                        <>
                            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
                            <Button onClick={save} disabled={!name.trim()} loading={pending}>Add status</Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function TypesSection() {
    const [showArchived, setShowArchived] = useState(false);
    const types = useProjectTypes(showArchived);
    const typeRows = types.data?.filter((t) => (showArchived ? !!t.archived_at : !t.archived_at));
    const archive = useArchiveProjectType();
    const create = useCreateProjectType();
    const update = useUpdateProjectType({ inline: true });
    const [editing, setEditing] = useState<ProjectType | null>(null);
    const [open, setOpen] = useState(false);
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [dirty, setDirty] = useState(false);
    const [removing, setRemoving] = useState<ProjectType | null>(null);
    const openDialog = (t: ProjectType | null) => { setEditing(t); setName(t?.name ?? ""); setDescription(t?.description ?? ""); setDirty(false); setOpen(true); };
    const columns: DataTableColumn<ProjectType>[] = [
        { key: "name", header: "Type", cell: (t) => <div className="min-w-0"><div className="font-medium text-foreground">{t.name} {t.is_default && <span className="text-xs font-normal text-muted-foreground">· Default</span>}</div>{t.description && <div className="truncate text-xs text-muted-foreground">{t.description}</div>}</div> },
        { key: "count", header: "Projects", className: "tabular text-right", headerClassName: "text-right", cell: (t) => t._count?.projects ?? 0 },
        {
            key: "actions", header: <span className="sr-only">Actions</span>, className: "w-20",
            cell: (t) => (
                <div className="flex justify-end gap-1">
                    {!t.archived_at && <Button variant="ghost" size="icon-sm" aria-label={`Edit ${t.name}`} onClick={() => openDialog(t)}><Pencil /></Button>}
                    <Button variant="ghost" size="icon-sm" aria-label={`${t.archived_at ? "Restore" : "Archive"} ${t.name}`} onClick={() => (t.archived_at ? archive.mutate(t.id) : setRemoving(t))}>{t.archived_at ? <ArchiveRestore /> : <Archive />}</Button>
                </div>
            ),
        },
    ];
    const pending = create.isPending;
    // Editing a type autosaves (no Save button); creating keeps "Add type".
    const typeDto = { name: name.trim(), description: description || undefined };
    const autosave = useAutosave({
        value: typeDto,
        enabled: open && !!editing && !!typeDto.name && dirty,
        save: (v) => update.mutateAsync({ id: editing!.id, ...v }),
    });
    const close = () => { if (editing && typeDto.name) autosave.flush(); setOpen(false); };
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <ShowArchivedSwitch checked={showArchived} onCheckedChange={setShowArchived} />
                <Button size="sm" onClick={() => openDialog(null)}><Plus /> Add type</Button>
            </div>
            <DataTable columns={columns} data={typeRows} rowKey={(t) => t.id} loading={types.isFetching} error={types.error} onRetry={() => types.refetch()} empty={{ icon: Tags, title: showArchived ? "No archived project types" : "No project types" }} />
            <Dialog open={open} onOpenChange={(o) => (o ? setOpen(o) : !pending && close())}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{editing ? "Edit type" : "New project type"}</DialogTitle>
                        <DialogDescription>Types group projects and pick a default template.</DialogDescription>
                        {editing && <SaveStatus state={autosave} />}
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="space-y-1.5"><Label htmlFor="pt-name">Name</Label><Input id="pt-name" autoFocus value={name} onChange={(e) => { setDirty(true); setName(e.target.value); }} /></div>
                        <div className="space-y-1.5"><Label htmlFor="pt-desc">Description</Label><Textarea id="pt-desc" rows={2} value={description} onChange={(e) => { setDirty(true); setDescription(e.target.value); }} /></div>
                    </div>
                    <DialogFooter>
                        {editing ? (
                            <Button onClick={close}>Done</Button>
                        ) : (
                            <>
                                <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
                                <Button disabled={!name.trim()} loading={pending} onClick={() => create.mutate(typeDto, { onSuccess: () => setOpen(false) })}>Add type</Button>
                            </>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <ConfirmationDialog
                isOpen={!!removing}
                onClose={() => setRemoving(null)}
                title={`Archive type ${removing?.name}?`}
                description={removing?._count?.projects ? `${removing._count.projects} project${removing._count.projects === 1 ? " keeps" : "s keep"} this type. You can restore it from “Show archived”.` : "It can no longer be picked for new projects. You can restore it from “Show archived”."}
                confirmText="Archive"
                variant="destructive"
                onConfirm={() => { if (removing) archive.mutate(removing.id); setRemoving(null); }}
            />
        </div>
    );
}

/** Templates (05 §36–37): structured editor in TemplateDialog; row click edits (publishes a new version). */
function TemplatesSection() {
    const [showInactive, setShowInactive] = useState(false);
    const templates = useProjectTemplates(showInactive);
    const rows = templates.data?.filter((t) => (showInactive ? !t.is_active : t.is_active));
    const update = useUpdateProjectTemplate();
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState<ProjectTemplate | null>(null);
    const [removing, setRemoving] = useState<ProjectTemplate | null>(null);
    const openDialog = (t: ProjectTemplate | null) => { setEditing(t); setOpen(true); };
    const columns: DataTableColumn<ProjectTemplate>[] = [
        { key: "name", header: "Template", cell: (t) => <div className="min-w-0"><div className="font-medium text-foreground">{t.name}</div>{t.description && <div className="truncate text-xs text-muted-foreground">{t.description}</div>}</div> },
        { key: "type", header: "Type", hideBelow: "md", cell: (t) => t.type?.name ?? "—" },
        {
            key: "content", header: "Content", hideBelow: "sm",
            cell: (t) => {
                const s = t.current_version?.structure;
                return [`${s?.milestones?.length ?? 0} milestones`, `${s?.tasks?.length ?? 0} tasks`, `${s?.checklists?.length ?? 0} checklists`].join(" · ");
            },
        },
        { key: "version", header: "Version", className: "tabular", cell: (t) => `v${t.current_version?.version_number ?? 1}` },
        { key: "used", header: "Projects", className: "tabular text-right", headerClassName: "text-right", cell: (t) => t._count?.projects ?? 0 },
        {
            key: "actions", header: <span className="sr-only">Actions</span>, className: "w-20",
            cell: (t) => (
                <div className="flex justify-end gap-1">
                    {t.is_active ? (
                        <>
                            <Button variant="ghost" size="icon-sm" aria-label={`Edit ${t.name}`} onClick={() => openDialog(t)}><Pencil /></Button>
                            <Button variant="ghost" size="icon-sm" aria-label={`Deactivate ${t.name}`} onClick={() => setRemoving(t)}><Archive /></Button>
                        </>
                    ) : (
                        <Button variant="ghost" size="icon-sm" aria-label={`Reactivate ${t.name}`} onClick={() => update.mutate({ id: t.id, is_active: true })}><ArchiveRestore /></Button>
                    )}
                </div>
            ),
        },
    ];
    return (
        <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[13px] text-muted-foreground">Start projects from a template, or use “Make this a template” on any project.</p>
                <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-[13px] text-muted-foreground"><Switch checked={showInactive} onCheckedChange={setShowInactive} /> Show deactivated</label>
                    <Button size="sm" onClick={() => openDialog(null)}><Plus /> New template</Button>
                </div>
            </div>
            <DataTable
                columns={columns}
                data={rows}
                rowKey={(t) => t.id}
                loading={templates.isFetching}
                error={templates.error}
                onRetry={() => templates.refetch()}
                empty={showInactive ? { icon: FileStack, title: "No deactivated templates" } : { icon: FileStack, title: "No templates", description: "Create a template here, or open a project and choose “Make this a template”." }}
            />
            <TemplateDialog open={open} onOpenChange={setOpen} template={editing} />
            <ConfirmationDialog
                isOpen={!!removing}
                onClose={() => setRemoving(null)}
                title={`Deactivate template ${removing?.name}?`}
                description="It can no longer be picked for new projects. Projects already created from it are not changed. Reactivate it from “Show deactivated”."
                confirmText="Deactivate"
                variant="destructive"
                onConfirm={() => { if (removing) update.mutate({ id: removing.id, is_active: false }); setRemoving(null); }}
            />
        </div>
    );
}

/** Tags that can be put on projects (organization tags restricted to projects, plus tags for any record). */
function ProjectTagsSection() {
    const tags = useTags("PROJECT");
    const create = useCreateTag();
    const update = useUpdateTag();
    const del = useDeleteTag();
    return (
        <TagsManager
            description="Tags for labelling and filtering projects. New tags here are only offered on projects."
            tags={tags.data}
            loading={tags.isPending}
            error={tags.error}
            onRetry={() => tags.refetch()}
            creating={create.isPending}
            onCreate={(v, done) => create.mutate({ ...v, entity_types: ["PROJECT"] }, { onSuccess: done })}
            onUpdate={(id, v) => update.mutate({ id, ...v })}
            onDelete={(id) => del.mutate(id)}
        />
    );
}
