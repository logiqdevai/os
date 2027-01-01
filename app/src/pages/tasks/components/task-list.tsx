import { useMemo, useState, type ReactNode } from "react";
import { Archive, ArchiveRestore, ChevronDown, ChevronRight, CircleDot, Plus, ListTodo, Trash2, UserRound, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { MemberAvatar, MemberAvatarStack } from "@/components/ui/member-avatar";
import { EntityPicker } from "@/components/ui/entity-picker";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/states";
import { Pagination } from "@/components/ui/pagination";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { usePermissions } from "@/hooks/use-permission";
import { toast } from "@/hooks/use-toast";
import { useBulkTasks, useTaskPeople } from "@/features/tasks/hooks/use-tasks";
import type { Paginated, Task, TaskPriority } from "@/features/tasks/interfaces/tasks.interfaces";
import { TaskPriorityFormOptions, TaskStatusCategoryFormOptions } from "@/config/constants/dropdowns/tasks/task-form.options";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { formatDate, personName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LabelChip, PriorityGlyph, PriorityIcon, StatusIcon, SubtaskProgress, TaskRepeatMarker, TaskTypeIcon } from "@/components/tasks/task-badges";
import { TaskSheet } from "./task-sheet";
import { useQuickCreate } from "./quick-create";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { todayIso } from "@/lib/datetime-input";

export type TaskGroupBy = "status" | "priority" | "project" | "assignee" | "none";

interface TaskListProps {
    query: { data?: Paginated<Task>; isPending: boolean; isFetching: boolean; error: unknown; refetch: () => unknown };
    groupBy?: TaskGroupBy;
    onPageChange?: (page: number) => void;
    empty: { title: string; description?: string; action?: ReactNode };
    /** Hide the project column (inside a project). */
    hideProject?: boolean;
    /** Hidden row properties (keys of TaskProperties). */
    hidden?: Set<string>;
    /** Rows are archived tasks: the bulk bar restores instead of archiving. */
    archived?: boolean;
}

const CATEGORY_ORDER = ["IN_PROGRESS", "IN_REVIEW", "BLOCKED", "TODO", "BACKLOG", "DONE", "CANCELLED"];
const PRIORITY_ORDER: TaskPriority[] = ["URGENT", "HIGH", "MEDIUM", "LOW", "NONE"];

interface TreeRow { task: Task; depth: number; children: number }

/**
 * Sub-tasks nest under their parent when the parent is in the same group; the others stay top-level rows. Rows keep the
 * list order at every level; the descendants of collapsed parents are left out.
 */
function treeRows(tasks: Task[], closed: Set<string>): { rows: TreeRow[]; nested: boolean } {
    const ids = new Set(tasks.map((t) => t.id));
    const kids = new Map<string, Task[]>();
    for (const t of tasks) {
        if (!t.parent_task_id || !ids.has(t.parent_task_id) || t.parent_task_id === t.id) continue;
        kids.set(t.parent_task_id, [...(kids.get(t.parent_task_id) ?? []), t]);
    }
    const rows: TreeRow[] = [];
    const seen = new Set<string>();
    const walk = (t: Task, depth: number) => {
        if (seen.has(t.id)) return;
        seen.add(t.id);
        const children = kids.get(t.id) ?? [];
        rows.push({ task: t, depth, children: children.length });
        if (!closed.has(t.id)) children.forEach((c) => walk(c, depth + 1));
        else children.forEach((c) => markSeen(c));
    };
    const markSeen = (t: Task) => { if (seen.has(t.id)) return; seen.add(t.id); (kids.get(t.id) ?? []).forEach(markSeen); };
    for (const t of tasks) if (!t.parent_task_id || !ids.has(t.parent_task_id)) walk(t, 0);
    // Anything left (a parent loop in the data) is shown flat rather than dropped.
    for (const t of tasks) if (!seen.has(t.id)) walk(t, 0);
    return { rows, nested: kids.size > 0 };
}

/**
 * Linear-style task rows (div grid, not a table): grouping, multi-select with a bulk bar, side peek on click.
 * Rows collapse to two-line cards below `sm`.
 * @perm bulk tasks.bulk.execute · bulk archive / restore tasks.tasks.archive (checked per task)
 */
export function TaskList({ query, groupBy = "status", onPageChange, empty, hideProject, hidden, archived }: TaskListProps) {
    const show = (key: string) => !hidden?.has(key);
    const p = usePermissions();
    const canBulk = p.can("tasks.bulk.execute");
    const canCreate = p.can("tasks.tasks.create");
    const quick = useQuickCreate();
    const [selected, setSelected] = useState<string[]>([]);
    const [peek, setPeek] = useState<string | null>(null);
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    /** Parent tasks whose sub-tasks are folded away. */
    const [closedParents, setClosedParents] = useState<Set<string>>(new Set());
    const toggleIn = (set: (f: (s: Set<string>) => Set<string>) => void, key: string) => set((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
    const tasks = useMemo(() => query.data?.data ?? [], [query.data]);

    const groups = useMemo(() => {
        if (groupBy === "none") return [{ key: "all", label: "", sort: 0, icon: null as ReactNode, tasks }];
        const map = new Map<string, { key: string; label: string; sort: number; icon?: ReactNode; tasks: Task[] }>();
        for (const t of tasks) {
            let key = "none";
            let label = "";
            let sort = 99;
            let icon: ReactNode = null;
            if (groupBy === "status") {
                key = t.status?.category ?? "TODO";
                label = getDropdownOptionLabel(TaskStatusCategoryFormOptions, key);
                sort = CATEGORY_ORDER.indexOf(key);
                icon = <StatusIcon category={t.status?.category} />;
            } else if (groupBy === "priority") {
                key = t.priority;
                label = getDropdownOptionLabel(TaskPriorityFormOptions, t.priority);
                sort = PRIORITY_ORDER.indexOf(t.priority);
                icon = <PriorityGlyph priority={t.priority} />;
            } else if (groupBy === "project") {
                key = t.project?.id ?? "none";
                label = t.project?.name ?? "No project";
                sort = t.project ? 0 : 1;
            } else if (groupBy === "assignee") {
                // Grouped by the first assignee; the row itself shows everyone.
                const first = t.assignees[0];
                key = first?.id ?? "none";
                label = first ? personName(first.user) : "Unassigned";
                sort = first ? 0 : 1;
                icon = <MemberAvatar person={first?.user} size="xs" />;
            }
            if (!map.has(key)) map.set(key, { key, label, sort, icon, tasks: [] });
            map.get(key)!.tasks.push(t);
        }
        return [...map.values()].sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label));
    }, [tasks, groupBy]);

    if (query.isPending) return <div className="px-4 py-2 md:px-6"><ListSkeleton rows={8} /></div>;
    if (query.error) return <div className="px-4 py-2 md:px-6"><ErrorState error={query.error} onRetry={() => query.refetch()} /></div>;
    if (!tasks.length) return <div className="px-4 py-2 md:px-6"><EmptyState card icon={ListTodo} title={empty.title} description={empty.description} action={empty.action} /></div>;

    const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    const today = todayIso();
    const pg = query.data?.pagination;

    return (
        <div className="space-y-3 pb-4">
            <div className={cn(query.isFetching && "opacity-80")}>
                {groups.map((g) => (
                    <div key={g.key}>
                        {groupBy !== "none" && (
                            <div className="flex h-10 items-center gap-2 bg-secondary/50 px-4 text-[13px] font-medium text-foreground md:px-6">
                                <button
                                    type="button"
                                    aria-label={collapsed.has(g.key) ? `Expand ${g.label}` : `Collapse ${g.label}`}
                                    aria-expanded={!collapsed.has(g.key)}
                                    className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
                                    onClick={() => toggleIn(setCollapsed, g.key)}
                                >
                                    <ChevronDown className={cn("size-3.5 transition-transform", collapsed.has(g.key) && "-rotate-90")} />
                                </button>
                                {canBulk && (
                                    <Checkbox
                                        aria-label={`Select all in ${g.label}`}
                                        checked={g.tasks.every((t) => selected.includes(t.id))}
                                        onCheckedChange={(v) => setSelected((s) => (v ? [...new Set([...s, ...g.tasks.map((t) => t.id)])] : s.filter((id) => !g.tasks.some((t) => t.id === id))))}
                                    />
                                )}
                                {g.icon}
                                {g.label}
                                <span className="font-normal text-muted-foreground tabular">{g.tasks.length}</span>
                                {canCreate && (
                                    <Button variant="ghost" size="icon-sm" className="ml-auto size-6 text-muted-foreground" aria-label={`New task in ${g.label}`} onClick={() => quick.open(groupBy === "status" ? { status_id: g.tasks[0]?.status_id ?? undefined } : {})}>
                                        <Plus className="size-4" />
                                    </Button>
                                )}
                            </div>
                        )}
                        <TaskTreeRows
                            tasks={g.tasks}
                            hiddenGroup={collapsed.has(g.key)}
                            closedParents={closedParents}
                            render={({ task: t, depth, children }, nested) => {
                                const overdue = !!t.due_date && t.due_date.slice(0, 10) < today && t.status?.category !== "DONE" && t.status?.category !== "CANCELLED";
                                const open = !closedParents.has(t.id);
                                return (
                                    <li
                                        key={t.id}
                                        className={cn("group flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-1 px-4 py-1.5 outline-none hover:bg-accent/50 focus-visible:bg-accent/60 md:px-6 sm:flex-nowrap", selected.includes(t.id) && "bg-info-soft/40")}
                                        onClick={(e) => { if ((e.target as HTMLElement).closest("button,[role=checkbox],a")) return; setPeek(t.identifier); }}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter") setPeek(t.identifier);
                                            if (children && ((e.key === "ArrowRight" && !open) || (e.key === "ArrowLeft" && open))) toggleIn(setClosedParents, t.id);
                                        }}
                                        tabIndex={0}
                                    >
                                        {canBulk && <Checkbox aria-label={`Select ${t.identifier}`} checked={selected.includes(t.id)} onCheckedChange={() => toggle(t.id)} className={cn(!selected.length && "sm:opacity-0 sm:group-hover:opacity-100")} />}
                                        {show("priority") && <PriorityIcon priority={t.priority} />}
                                        {show("id") && <span className="w-16 shrink-0 text-[13px] text-muted-foreground tabular">{t.identifier}</span>}
                                        {nested && (
                                            <span className="flex shrink-0 items-center" style={{ paddingLeft: `${Math.min(depth, 6) * 1.5}rem` }}>
                                                {children > 0 ? (
                                                    <button
                                                        type="button"
                                                        aria-label={open ? `Collapse sub-tasks of ${t.identifier}` : `Expand sub-tasks of ${t.identifier}`}
                                                        aria-expanded={open}
                                                        className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
                                                        onClick={() => toggleIn(setClosedParents, t.id)}
                                                    >
                                                        <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />
                                                    </button>
                                                ) : (
                                                    <span className="grid size-5 place-items-center" aria-hidden>
                                                        {depth > 0 && <span className="size-2.5 -translate-y-1 translate-x-0.5 rounded-bl-sm border-b border-l border-muted-foreground/50" />}
                                                    </span>
                                                )}
                                            </span>
                                        )}
                                        {show("status") && <StatusIcon category={t.status?.category} color={t.status?.color} />}
                                        {show("type") && t.type && <span className="inline-flex" title={t.type.name}><TaskTypeIcon type={t.type} /><span className="sr-only">{t.type.name}</span></span>}
                                        <TaskRepeatMarker task={t} />
                                        <span className="flex min-w-0 flex-1 basis-40 items-center gap-2">
                                            <span className={cn("min-w-0 truncate text-[13px] text-foreground", t.status?.category === "DONE" && "text-muted-foreground")}>{t.title}</span>
                                            {show("subtasks") && <SubtaskProgress progress={t.subtask_progress} />}
                                        </span>
                                        <span className="ml-auto hidden items-center gap-1 md:flex">{show("labels") && t.labels.slice(0, 2).map((l) => <LabelChip key={l.id} label={l} />)}</span>
                                        {!hideProject && show("project") && t.project && <span className="hidden max-w-36 truncate text-xs text-muted-foreground lg:inline">{t.project.name}</span>}
                                        {show("due") && t.due_date && <span className={cn("shrink-0 text-xs tabular", overdue ? "text-danger" : "text-muted-foreground")}>{formatDate(t.due_date, "MMM d")}</span>}
                                        {show("subtasks") && !t.subtask_progress && t._count.subtasks > 0 && <span className="hidden text-xs text-muted-foreground sm:inline">{t._count.subtasks} sub</span>}
                                        {show("assignee") && <MemberAvatarStack people={t.assignees} size="xs" />}
                                    </li>
                                );
                            }}
                        />
                    </div>
                ))}
            </div>
            {pg && pg.total_pages > 1 && onPageChange && (
                <div className="flex flex-col items-center justify-between gap-2 px-4 sm:flex-row md:px-6">
                    <span className="text-xs text-muted-foreground tabular">{pg.total} tasks</span>
                    <Pagination currentPage={pg.page} totalPages={pg.total_pages} onPageChange={onPageChange} />
                </div>
            )}
            {canBulk && selected.length > 0 && <BulkBar ids={selected} archived={archived} onDone={() => setSelected([])} />}
            <TaskSheet taskKey={peek} onClose={() => setPeek(null)} />
        </div>
    );
}

/** The rows of one group as a tree (sub-tasks indented under their parent, folded with the parent's chevron). */
function TaskTreeRows({ tasks, hiddenGroup, closedParents, render }: { tasks: Task[]; hiddenGroup: boolean; closedParents: Set<string>; render: (row: TreeRow, nested: boolean) => ReactNode }) {
    const { rows, nested } = useMemo(() => treeRows(tasks, closedParents), [tasks, closedParents]);
    return <ul className={cn(hiddenGroup && "hidden")}>{rows.map((r) => render(r, nested))}</ul>;
}

/** Sticky bulk action bar. @api POST /tasks/bulk */
function BulkBar({ ids, archived, onDone }: { ids: string[]; archived?: boolean; onDone: () => void }) {
    const bulk = useBulkTasks();
    const [search, setSearch] = useState("");
    const people = useTaskPeople(useDebouncedValue(search));
    const [archiving, setArchiving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const canDelete = usePermissions().can("tasks.tasks.delete");
    // Optimistic: rows change (or disappear when archived) at once and the selection clears. Only partial failures are
    // worth a toast; a full failure is toasted globally. mutateAsync so the toast survives this bar unmounting.
    const run = (body: { patch?: Record<string, unknown>; action?: string; optimistic?: Record<string, unknown> }) => {
        bulk.mutateAsync({ task_ids: ids, ...body }).then((r) => {
            if (r.failed.length) toast({ variant: "destructive", title: `${r.failed.length} of ${r.failed.length + r.updated} tasks could not be changed`, description: "Permission or workflow rules refused them." });
        }, () => undefined);
        setArchiving(false);
        setDeleting(false);
        onDone();
    };
    return (
        <div className="sticky bottom-4 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center gap-2 rounded-lg border border-border bg-popover p-2 shadow-pop">
            <span className="px-2 text-[13px] font-medium">{ids.length} selected</span>
            <EntityPicker
                items={TaskPriorityFormOptions.map((o) => ({ id: o.id, label: o.label, icon: <PriorityGlyph priority={o.id} /> }))}
                value={null}
                onChange={(v) => v && run({ patch: { priority: v } })}
                trigger={<Button variant="outline" size="sm"><CircleDot /> Priority</Button>}
                ariaLabel="Set priority"
            />
            <EntityPicker
                items={(people.data ?? []).map((m) => ({ id: m.id, label: personName(m.user), icon: <MemberAvatar person={m.user} size="xs" /> }))}
                value={null}
                onSearch={setSearch}
                noneLabel="Unassign all"
                onChange={(v) => run({ patch: { assignee_ids: v ? [v] : [] }, optimistic: { assignees: (people.data ?? []).filter((m) => m.id === v) } })}
                trigger={<Button variant="outline" size="sm"><UserRound /> Assign</Button>}
                ariaLabel="Assign"
            />
            {archived
                ? <Button variant="outline" size="sm" onClick={() => run({ action: "restore" })}><ArchiveRestore /> Restore</Button>
                : <Button variant="outline" size="sm" onClick={() => setArchiving(true)}><Archive /> Archive</Button>}
            {canDelete && <Button variant="outline" size="sm" className="text-danger hover:text-danger" onClick={() => setDeleting(true)}><Trash2 /> Delete</Button>}
            <Button variant="ghost" size="icon-sm" aria-label="Clear selection" onClick={onDone}><X /></Button>
            <ConfirmationDialog
                isOpen={deleting}
                onClose={() => setDeleting(false)}
                title={`Move ${ids.length} ${ids.length === 1 ? "task" : "tasks"} to the trash?`}
                description="You can restore them from the Tasks trash. After the trash period they are deleted permanently with their comments, checklists and links."
                confirmText="Move to trash"
                variant="destructive"
                onConfirm={() => run({ action: "delete" })}
            />
            <ConfirmationDialog
                isOpen={archiving}
                onClose={() => setArchiving(false)}
                title={`Archive ${ids.length} tasks?`}
                description="Archived tasks are hidden from lists and boards. You can restore them later."
                confirmText="Archive"
                variant="destructive"
                onConfirm={() => run({ action: "archive" })}
            />
        </div>
    );
}
