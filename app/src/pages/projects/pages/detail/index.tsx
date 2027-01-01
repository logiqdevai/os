import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, CheckCircle2, FileStack, MoreHorizontal, RotateCcw, Star, Trash2 } from "lucide-react";
import { Page, PageHeader } from "@/components/ui/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorState, PageSkeleton } from "@/components/ui/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { usePermissions } from "@/hooks/use-permission";
import {
    useArchiveProject,
    useCompleteProject,
    useDeleteProject,
    useProject,
    useReopenProject,
    useRestoreProject,
    useSetProjectFavorite,
    useUpdateProject,
} from "@/features/projects/hooks/use-projects";
import { ProjectTabOptions } from "@/config/constants/dropdowns/projects/project-form.options";
import { cn } from "@/lib/utils";
import { HealthBadge, ProjectDot } from "@/components/projects/project-badges";
import { TagEditor } from "@/components/crm/tag-editor";
import { PROJECTS_KEY } from "@/features/projects/hooks/query-keys";
import { SaveAsTemplateDialog } from "./components/save-as-template-dialog";
import { DeleteProjectDialog } from "./components/delete-project-dialog";
import { OverviewTab } from "./components/overview-tab";
import { ProjectTasksTab } from "./components/tasks-tab";
import { MilestonesTab } from "./components/milestones-tab";
import { DeliverablesTab } from "./components/deliverables-tab";
import { RaidTab } from "./components/raid-tab";
import { UpdatesTab } from "./components/updates-tab";
import { MembersTab } from "./components/members-tab";
import { SettingsTab } from "./components/settings-tab";
import { TimelineTab } from "./components/timeline-tab";
import { GovernanceTab } from "./components/governance-tab";
import { CloseoutTab } from "./components/closeout-tab";
import { useSectionFocus } from "./use-section-focus";
import { RunWorkflowButton } from "@/components/automation/run-workflow-button";
import { Routes } from "@/routes/routes";

type Confirm = "complete" | "archive" | "delete" | "template" | null;

/**
 * /projects/:projectId?tab=overview|tasks|timeline|milestones|deliverables|raid|updates|governance|closeout|members|settings — project workspace.
 * @perm VIEW projects.projects.read (+ project scope) · edit projects.projects.update · complete/reopen/archive/delete own keys
 *   · "Make this a template" projects.settings.manage (POST /projects/:id/save-as-template)
 * @api GET/PATCH /projects/:id · child endpoints per tab
 * @states loading · not found / no access (404 for out-of-scope) · per-tab empty and error
 */
export default function ProjectDetailPage() {
    const { projectId } = useParams();
    const navigate = useNavigate();
    const [sp, setSp] = useSearchParams();
    const tab = sp.get("tab") ?? "overview";
    useSectionFocus(tab);
    const project = useProject(projectId);
    const p = usePermissions();
    const update = useUpdateProject();
    const favorite = useSetProjectFavorite();
    const complete = useCompleteProject();
    const reopen = useReopenProject();
    const archive = useArchiveProject();
    const restore = useRestoreProject();
    const remove = useDeleteProject();
    const [confirm, setConfirm] = useState<Confirm>(null);

    if (project.isPending) return <PageSkeleton />;
    if (project.error) return <Page><PageHeader title="Project" back={{ to: Routes.projects.root, label: "Projects" }} /><ErrorState error={project.error} onRetry={() => project.refetch()} /></Page>;
    const d = project.data;
    const closed = !!d.completed_at || d.status?.category === "CANCELLED";
    const canEdit = p.can("projects.projects.update") && !d.archived_at;
    const setTab = (t: string) => setSp((prev) => { const n = new URLSearchParams(prev); if (t === "overview") n.delete("tab"); else n.set("tab", t); return n; }, { replace: true });
    const tabs = ProjectTabOptions.filter((t) => t.id !== "settings" || p.can("projects.projects.update"));

    return (
        <Page>
            <PageHeader
                back={{ to: Routes.projects.root, label: "Projects" }}
                documentTitle={d.name}
                title={<span className="flex items-center gap-2"><ProjectDot color={d.color} className="size-2.5" />{d.name}</span>}
                description={[d.code, d.company?.name ?? "Internal project", d.type?.name].filter(Boolean).join(" · ")}
                meta={
                    <>
                        <HealthBadge health={d.health} />
                        {d.archived_at && <Badge variant="warning">Archived</Badge>}
                        {d.deals?.map((deal) => (
                            p.can("crm.deals.read")
                                ? <Link key={deal.id} to={Routes.crm.deal(deal.id)} className="text-xs text-muted-foreground hover:text-foreground hover:underline">Deal: {deal.name}</Link>
                                : <span key={deal.id} className="text-xs text-muted-foreground">Deal: {deal.name}</span>
                        ))}
                        {/* @api PUT /taggings (entity_type PROJECT) · @perm projects.projects.update to change, tags offered = project tags + tags for any record */}
                        <TagEditor entityType="PROJECT" entityId={d.id} tags={d.tags} canEdit={canEdit} queryRoot={PROJECTS_KEY} />
                    </>
                }
                actions={
                    <>
                        <RunWorkflowButton entityType="PROJECT" entityId={d.id} size="sm" />
                        <Button variant="ghost" size="icon" aria-label={d.is_favorite ? "Unstar project" : "Star project"} onClick={() => favorite.mutate({ id: d.id, favorite: !d.is_favorite })}>
                            <Star className={cn(d.is_favorite && "fill-current text-warning")} />
                        </Button>
                        <Select
                            value={d.status?.id ?? ""}
                            disabled={!canEdit}
                            onValueChange={(status_id) => update.mutate({ id: d.id, status_id, optimistic: { status: d.allowed_statuses.find((s) => s.id === status_id) ?? d.status } })}
                        >
                            <SelectTrigger className="h-8 w-44" aria-label="Project status"><SelectValue placeholder="Set status" /></SelectTrigger>
                            <SelectContent>{d.allowed_statuses.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                        </Select>
                        {!closed && p.can("projects.projects.complete") && !d.archived_at && (
                            <Button variant="outline" onClick={() => setConfirm("complete")}><CheckCircle2 /> Complete</Button>
                        )}
                        {(p.can("projects.projects.reopen") && closed) || p.can("projects.projects.archive") || p.can("projects.projects.delete") || p.can("projects.settings.manage") ? (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    {p.can("projects.settings.manage") && <DropdownMenuItem onSelect={() => setConfirm("template")}><FileStack /> Make this a template</DropdownMenuItem>}
                                    {closed && p.can("projects.projects.reopen") && <DropdownMenuItem onSelect={() => reopen.mutate({ id: d.id })}><RotateCcw /> Reopen</DropdownMenuItem>}
                                    {p.can("projects.projects.archive") && (d.archived_at
                                        ? <DropdownMenuItem onSelect={() => restore.mutate(d.id)}><ArchiveRestore /> Restore</DropdownMenuItem>
                                        : <DropdownMenuItem onSelect={() => setConfirm("archive")}><Archive /> Archive</DropdownMenuItem>)}
                                    {p.can("projects.projects.delete") && (
                                        <>
                                            <DropdownMenuSeparator />
                                            <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setConfirm("delete")}><Trash2 /> Delete</DropdownMenuItem>
                                        </>
                                    )}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        ) : null}
                    </>
                }
            />

            <Tabs value={tab} onValueChange={setTab}>
                <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
                    <TabsList className="h-9 w-max justify-start">
                        {tabs.map((t) => <TabsTrigger key={t.id} value={t.id} className="text-[13px]">{t.label}</TabsTrigger>)}
                    </TabsList>
                </div>
                <TabsContent value="overview" className="mt-4"><OverviewTab project={d} onTab={setTab} /></TabsContent>
                <TabsContent value="tasks" className="mt-4"><ProjectTasksTab project={d} /></TabsContent>
                <TabsContent value="timeline" className="mt-4"><TimelineTab project={d} /></TabsContent>
                <TabsContent value="milestones" className="mt-4"><MilestonesTab projectId={d.id} /></TabsContent>
                <TabsContent value="deliverables" className="mt-4"><DeliverablesTab projectId={d.id} /></TabsContent>
                <TabsContent value="raid" className="mt-4"><RaidTab projectId={d.id} /></TabsContent>
                <TabsContent value="updates" className="mt-4"><UpdatesTab project={d} /></TabsContent>
                <TabsContent value="governance" className="mt-4"><GovernanceTab project={d} /></TabsContent>
                <TabsContent value="closeout" className="mt-4"><CloseoutTab project={d} /></TabsContent>
                <TabsContent value="members" className="mt-4"><MembersTab project={d} /></TabsContent>
                {p.can("projects.projects.update") && <TabsContent value="settings" className="mt-4"><SettingsTab project={d} /></TabsContent>}
            </Tabs>

            <SaveAsTemplateDialog open={confirm === "template"} onOpenChange={(o) => !o && setConfirm(null)} project={d} />
            <ConfirmationDialog
                isOpen={confirm === "complete"}
                onClose={() => setConfirm(null)}
                title={`Complete ${d.name}?`}
                description={d.summary.tasks.open ? `${d.summary.tasks.open} tasks are still open. Blocking gates and required checklist items must be done first (see Closeout).` : "The project moves to Completed. Blocking gates and required checklist items must be done first."}
                confirmText="Complete project"
                isLoading={complete.isPending}
                onConfirm={() => complete.mutate(d.id, { onSuccess: () => setConfirm(null) })}
            />
            <ConfirmationDialog
                isOpen={confirm === "archive"}
                onClose={() => setConfirm(null)}
                title={`Archive ${d.name}?`}
                description="Archived projects are hidden from lists and pickers. Tasks and history are kept."
                confirmText="Archive"
                variant="destructive"
                onConfirm={() => { archive.mutate(d.id); setConfirm(null); }}
            />
            <DeleteProjectDialog
                isOpen={confirm === "delete"}
                onClose={() => setConfirm(null)}
                projectName={d.name}
                taskCount={d.summary.tasks.all}
                onConfirm={(tasks) => { remove.mutate({ id: d.id, tasks }); navigate(Routes.projects.root); }}
            />
        </Page>
    );
}
