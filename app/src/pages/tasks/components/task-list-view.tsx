import { Archive, Columns3, List, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Page } from "@/components/ui/page";
import { Button } from "@/components/ui/button";
import { TableToolbar } from "@/components/ui/data-table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Can } from "@/components/access/can";
import { useListParams } from "@/hooks/use-list-params";
import { useTasks, useWorkflows } from "@/features/tasks/hooks/use-tasks";
import { ProjectPicker } from "@/components/tasks/task-pickers";
import { SavedViewsMenu } from "@/components/crm/saved-views-menu";
import { TaskList, type TaskGroupBy } from "./task-list";
import { TaskBoard, NO_TEAM } from "./task-board";
import { useQuickCreate } from "./quick-create";
import { TaskDisplayMenu, TaskFilterChips, TaskFilterMenu, useTaskViewState } from "./task-view-controls";

interface TaskListViewProps {
    title: string;
    /** Query the page always sends (My tasks: `{ mine: true }`). */
    fixed?: Record<string, unknown>;
    /** Filters the page fixes itself, left out of the Filter menu. */
    omitFilters?: string[];
    /** Groupings that make no sense on the page (My tasks: assignee). */
    omitGroups?: TaskGroupBy[];
    /** Show the saved views menu (saved views of entity TASK open /tasks/all). */
    savedViews?: boolean;
    /** Empty state when nothing is filtered and the list is not the archive. */
    emptyTitle: string;
    emptyDescription?: string;
}

/**
 * The task views of /tasks and /tasks/all (Linear-style): header with the layout switch, one toolbar (search, saved views, shared
 * Filter menu, project picker, board team, Display menu), active filter chips, then the nested list or the board.
 * Everything lives in the URL: `layout`, `group`, `order`, `dir`, `hide`, `closed`, `archived`, `sub` and the filters.
 * @perm VIEW tasks.tasks.read · create tasks.tasks.create · bulk tasks.bulk.execute · move (board) tasks.tasks.update · restore tasks.tasks.archive
 * @api GET /tasks · GET /tasks/board · POST /tasks/:id/move
 */
export function TaskListView({ title, fixed, omitFilters, omitGroups, savedViews, emptyTitle, emptyDescription }: TaskListViewProps) {
    const { params, setPage, search, setSearch } = useListParams({ limit: 100 });
    const view = useTaskViewState();
    const workflows = useWorkflows();
    const quick = useQuickCreate();
    const board = view.layout === "board" && !view.archived;
    const teams = (workflows.data ?? []).filter((w) => w.team).map((w) => w.team!);
    const boardTeam = view.filterQuery.team_id ?? teams[0]?.id ?? NO_TEAM;
    const projectName = view.sp.get("project_name") ?? undefined;

    // Filters + search go to the API; the closed-task default and the sub-task switch are display settings.
    const base: Record<string, unknown> = { ...view.filterQuery, ...fixed };
    if (params.search) base.search = params.search;
    if (view.archived) base.archived = true;
    else if (!view.showClosed && !view.filterQuery.status_category) base.open = true;
    if (!view.showSubtasks) base.parent_task_id = "none";
    const listQuery = { ...base, page: params.page, limit: params.limit, order_by: view.order, order_direction: view.dir };
    const tasks = useTasks(listQuery, !board);
    const filtered = view.activeFilters.length > 0 || !!search;

    return (
        <Page className={cn("max-w-none p-0 md:p-0", board && "flex h-full flex-col")}>
            <header className="flex h-12 items-center gap-3 border-b border-border px-4 md:px-6">
                <h1 className="text-[13px] font-medium text-foreground">{title}</h1>
                {view.archived && (
                    <span className="inline-flex h-6 items-center gap-1 rounded-md border border-border bg-secondary pl-2 pr-0.5 text-xs text-foreground">
                        <Archive className="size-3.5 text-muted-foreground" aria-hidden /> Archived
                        <button type="button" aria-label="Leave the archived view" className="grid size-5 place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => view.setParam("archived", null)}><X className="size-3" /></button>
                    </span>
                )}
                <div className="flex items-center gap-0.5" role="tablist" aria-label="Layout">
                    {([["list", "List", List], ["board", "Board", Columns3]] as const).map(([id, name, Icon]) => (
                        <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={view.layout === id}
                            onClick={() => view.setParam("layout", id === "list" ? null : id)}
                            className={cn("flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground", view.layout === id && "bg-accent font-medium text-foreground")}
                        >
                            <Icon className="size-3.5" /> {name}
                        </button>
                    ))}
                </div>
                <div className="ml-auto">
                    <Can permission="tasks.tasks.create"><Button size="sm" onClick={() => quick.open({ team_id: view.filterQuery.team_id, project_id: view.filterQuery.project_id })}><Plus /> New task</Button></Can>
                </div>
            </header>
            <TableToolbar className="mb-0 border-b border-border px-4 py-1.5 md:px-6" search={search} onSearch={setSearch} placeholder="Search by title or WEB-142…">
                {savedViews && <SavedViewsMenu entityType="TASK" onSearch={setSearch} allLabel="All tasks" layout={view.layout} />}
                <TaskFilterMenu view={view} omit={omitFilters} />
                <div className="w-full sm:w-40">
                    <ProjectPicker value={view.filterQuery.project_id ?? null} currentName={projectName} onChange={(v) => { view.setParam("project_id", v); view.setParam("project_name", null); }} />
                </div>
                {board && (
                    <Select value={boardTeam} onValueChange={(v) => view.setParam("team_id", v)}>
                        <SelectTrigger className="h-8 w-40" aria-label="Board team"><SelectValue placeholder="Team" /></SelectTrigger>
                        <SelectContent>
                            {teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}{t.task_key ? ` · ${t.task_key}` : ""}</SelectItem>)}
                            <SelectItem value={NO_TEAM}>No team</SelectItem>
                        </SelectContent>
                    </Select>
                )}
                <TaskDisplayMenu view={view} omitGroups={omitGroups} />
            </TableToolbar>
            <TaskFilterChips view={view} projectName={projectName} omit={omitFilters} />
            {board ? (
                <TaskBoard
                    team={boardTeam}
                    query={{ ...base, team_id: undefined, open: undefined }}
                    projectId={view.filterQuery.project_id}
                    hidden={view.hidden}
                />
            ) : (
                <TaskList
                    query={tasks}
                    groupBy={omitGroups?.includes(view.group) ? "status" : view.group}
                    hidden={view.hidden}
                    archived={view.archived}
                    onPageChange={setPage}
                    empty={{
                        title: filtered ? "No tasks match these filters" : view.archived ? "No archived tasks" : emptyTitle,
                        description: filtered ? undefined : emptyDescription,
                        action: view.activeFilters.length ? <Button size="sm" variant="outline" onClick={view.clearFilters}>Clear filters</Button> : undefined,
                    }}
                />
            )}
        </Page>
    );
}
