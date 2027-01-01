import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useSearchParams } from "react-router-dom";
import { ArrowDownUp, Columns3, List, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ActiveFilters, FilterMenu, type FilterDef } from "@/components/ui/filter-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTaskLabels, useTaskPeople, useTaskTypes, useWorkflows } from "@/features/tasks/hooks/use-tasks";
import { TaskDueFilterOptions, TaskGroupByOptions, TaskPriorityFormOptions, TaskStatusCategoryFormOptions } from "@/config/constants/dropdowns/tasks/task-form.options";
import { PersonAvatarImage } from "@/components/ui/member-avatar";
import { personName } from "@/lib/format";
import { getDropdownOptionLabel } from "@/lib/dropdown-option-label.utils";
import { cn } from "@/lib/utils";
import type { TaskPriority, TaskStatusCategory } from "@/features/tasks/interfaces/tasks.interfaces";
import type { TaskGroupBy } from "./task-list";
import { LabelDot, PriorityGlyph, StatusIcon, TaskTypeIcon } from "@/components/tasks/task-badges";
import { TaskAnyFilterOption, TaskOrderOptions, TaskPropertyOptions, TaskFilterOptions } from "@/config/constants/dropdowns/tasks/task-view.options";

export type TaskLayout = "list" | "board";

/** Filters that are multi-valued (comma separated in the URL) vs single-valued. */
const MULTI = ["status_category", "priority", "label_id"] as const;
const SINGLE = ["assignee", "team_id", "type_id", "due", "project_id"] as const;
export const TASK_FILTER_KEYS: string[] = [...MULTI, ...SINGLE];
/** URL params that are display settings or navigation, never sent to the API as filters. */
export const TASK_DISPLAY_KEYS = ["layout", "group", "order", "dir", "hide", "closed", "archived", "sub", "sv", "project_name", "page", "q"];

/**
 * URL-backed view state of the unified Tasks page (Linear-style): layout, grouping, ordering, visible properties and filters.
 * Everything lives in the query string, so saved views (which store the URL query) keep it all.
 */
export function useTaskViewState() {
    const [sp, setSp] = useSearchParams();
    const layout: TaskLayout = sp.get("layout") === "board" ? "board" : "list";
    const group = (sp.get("group") as TaskGroupBy | null) ?? "status";
    const order = sp.get("order") ?? "priority";
    const dir = sp.get("dir") === "asc" ? "asc" : "desc";
    const showClosed = sp.get("closed") === "1";
    /** Archived view: archived tasks only (list layout), restored from the row menu or the bulk bar. */
    const archived = sp.get("archived") === "1";
    /** Sub-tasks are nested under their parent by default; `sub=0` lists top-level tasks only. */
    const showSubtasks = sp.get("sub") !== "0";
    const hiddenRaw = sp.get("hide") ?? "";
    const hidden = useMemo(() => new Set(hiddenRaw.split(",").filter(Boolean)), [hiddenRaw]);
    const setParam = useCallback((key: string, value: string | null) => setSp((prev) => {
        const n = new URLSearchParams(prev);
        if (value) n.set(key, value);
        else n.delete(key);
        n.delete("page");
        return n;
    }, { replace: true }), [setSp]);
    const toggleHidden = (key: string) => {
        const n = new Set(hidden);
        if (n.has(key)) n.delete(key);
        else n.add(key);
        setParam("hide", [...n].join(",") || null);
    };
    const clearFilters = () => setSp((prev) => {
        const n = new URLSearchParams(prev);
        TASK_FILTER_KEYS.forEach((k) => n.delete(k));
        n.delete("project_name");
        n.delete("page");
        return n;
    }, { replace: true });
    const activeFilters = TASK_FILTER_KEYS.filter((k) => sp.get(k));
    /** Query for GET /tasks and /tasks/board: filters only. */
    const filterQuery = useMemo(() => {
        const q: Record<string, string> = {};
        sp.forEach((v, k) => { if (TASK_FILTER_KEYS.includes(k) && v) q[k] = v; });
        return q;
    }, [sp]);
    return { sp, layout, group, order, dir, showClosed, archived, showSubtasks, hidden, setParam, toggleHidden, clearFilters, activeFilters, filterQuery };
}
export type TaskViewState = ReturnType<typeof useTaskViewState>;

/**
 * Filter definitions of the task views for the shared {@link FilterMenu}: status, priority and labels are multi-select
 * (comma separated in the URL), the others single-select. `omit` drops filters a page fixes itself (My tasks: assignee).
 */
function useTaskFilterDefs(omit: string[] = []): FilterDef[] {
    const workflows = useWorkflows();
    const labels = useTaskLabels();
    const types = useTaskTypes();
    const [peopleSearch, setPeopleSearch] = useState("");
    const people = useTaskPeople(useDebouncedValue(peopleSearch));
    const teams = (workflows.data ?? []).filter((w) => w.team).map((w) => w.team!);
    const title = (key: string) => getDropdownOptionLabel(TaskFilterOptions, key);
    const defs: FilterDef[] = [
        { key: "status_category", label: title("status_category"), multiple: true, options: TaskStatusCategoryFormOptions.map((o) => ({ ...o, icon: <StatusIcon category={o.id as TaskStatusCategory} /> })) },
        { key: "priority", label: title("priority"), multiple: true, options: TaskPriorityFormOptions.map((o) => ({ ...o, icon: <PriorityGlyph priority={o.id as TaskPriority} /> })) },
        {
            key: "assignee",
            label: title("assignee"),
            onSearch: setPeopleSearch,
            searchPlaceholder: "Search people…",
            options: [ANY, { id: "me", label: "Assigned to me" }, { id: "none", label: "Unassigned" }, ...(people.data ?? []).map((m) => ({ id: m.id, label: personName(m.user), icon: <PersonAvatarImage person={m.user} size="xs" /> }))],
        },
        { key: "team_id", label: title("team_id"), options: [ANY, ...teams.map((t) => ({ id: t.id, label: t.name })), { id: "none", label: "No team" }] },
        { key: "type_id", label: title("type_id"), options: [ANY, ...(types.data ?? []).map((t) => ({ id: t.id, label: t.name, icon: <TaskTypeIcon type={t} /> }))] },
        { key: "label_id", label: title("label_id"), multiple: true, options: (labels.data ?? []).filter((l) => !l.archived_at).map((l) => ({ id: l.id, label: l.name, icon: <LabelDot color={l.color} /> })) },
        { key: "due", label: title("due"), options: TaskDueFilterOptions },
    ];
    return defs.filter((d) => !omit.includes(d.key));
}
const ANY = TaskAnyFilterOption;

/** Current filter values of the view for the shared filter components. */
const filterValues = (view: TaskViewState): Record<string, string | undefined> => view.filterQuery;
const changeFilter = (view: TaskViewState) => (key: string, value: string) => view.setParam(key, value && value !== "all" ? value : null);

/** The shared Filter menu with the task filters (values live in the URL). */
export function TaskFilterMenu({ view, omit }: { view: TaskViewState; omit?: string[] }) {
    const defs = useTaskFilterDefs([...(omit ?? []), "project_id"]);
    return <FilterMenu filters={defs} values={filterValues(view)} onChange={changeFilter(view)} onClear={view.clearFilters} />;
}

/** Removable chips for the active filters (shared {@link ActiveFilters}), the project picked in the toolbar included. */
export function TaskFilterChips({ view, projectName, omit }: { view: TaskViewState; projectName?: string; omit?: string[] }) {
    const defs = useTaskFilterDefs(omit);
    const projectId = view.filterQuery.project_id;
    const chips: FilterDef[] = [
        ...defs,
        { key: "project_id", label: getDropdownOptionLabel(TaskFilterOptions, "project_id"), options: projectId ? [{ id: projectId, label: projectId === "none" ? "No project" : projectName ?? "Project" }] : [] },
    ];
    return (
        <ActiveFilters
            className="mb-0 border-b border-border px-4 py-2 md:px-6"
            filters={chips}
            values={filterValues(view)}
            onRemove={(key) => { view.setParam(key, null); if (key === "project_id") view.setParam("project_name", null); }}
            onClear={view.clearFilters}
        />
    );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
            <span className="text-xs text-muted-foreground">{label}</span>
            {children}
        </div>
    );
}

/** Linear-style Display menu: layout (list / board), grouping, ordering, completed tasks and visible properties. */
export function TaskDisplayMenu({ view, omitGroups = [] }: { view: TaskViewState; omitGroups?: TaskGroupBy[] }) {
    const board = view.layout === "board";
    return (
        <Popover>
            <PopoverTrigger asChild>
                <Button variant="ghost" size="sm" className="h-7 text-muted-foreground" aria-label="Display options"><SlidersHorizontal /> Display</Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 space-y-3 p-3">
                <div className="grid grid-cols-2 gap-1 rounded-full bg-secondary p-0.5" role="radiogroup" aria-label="Layout">
                    {([["list", "List", List], ["board", "Board", Columns3]] as const).map(([id, name, Icon]) => (
                        <button
                            key={id}
                            type="button"
                            role="radio"
                            aria-checked={view.layout === id}
                            onClick={() => view.setParam("layout", id === "list" ? null : id)}
                            className={cn("flex h-7 items-center justify-center gap-1.5 rounded-full text-[13px] text-muted-foreground transition-colors hover:text-foreground", view.layout === id && "bg-card font-medium text-foreground")}
                        >
                            <Icon className="size-4" /> {name}
                        </button>
                    ))}
                </div>
                <Row label="Grouping">
                    {board ? <span className="text-[13px] text-foreground">Status columns</span> : (
                        <Select value={view.group} onValueChange={(v) => view.setParam("group", v === "status" ? null : v)}>
                            <SelectTrigger className="h-8" aria-label="Grouping"><SelectValue /></SelectTrigger>
                            <SelectContent>{TaskGroupByOptions.filter((o) => !omitGroups.includes(o.id as TaskGroupBy)).map((o) => <SelectItem key={o.id} value={o.id}>{o.label.replace("Group by ", "").replace(/^./, (c) => c.toUpperCase())}</SelectItem>)}</SelectContent>
                        </Select>
                    )}
                </Row>
                <Row label="Ordering">
                    {board ? <span className="text-[13px] text-foreground">Manual (drag)</span> : (
                        <div className="flex gap-1">
                            <Select value={view.order} onValueChange={(v) => view.setParam("order", v === "priority" ? null : v)}>
                                <SelectTrigger className="h-8" aria-label="Ordering"><SelectValue /></SelectTrigger>
                                <SelectContent>{TaskOrderOptions.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
                            </Select>
                            <Button variant="outline" size="icon-sm" className="size-8 shrink-0" aria-label={view.dir === "asc" ? "Ascending" : "Descending"} onClick={() => view.setParam("dir", view.dir === "asc" ? null : "asc")}>
                                <ArrowDownUp className={cn(view.dir === "asc" && "rotate-180")} />
                            </Button>
                        </div>
                    )}
                </Row>
                <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="show-closed" className="text-[13px] font-normal">Show completed tasks</Label>
                    <Switch id="show-closed" checked={view.showClosed} onCheckedChange={(v) => view.setParam("closed", v ? "1" : null)} />
                </div>
                <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="show-subtasks" className="text-[13px] font-normal">Show sub-tasks</Label>
                    <Switch id="show-subtasks" checked={view.showSubtasks} onCheckedChange={(v) => view.setParam("sub", v ? null : "0")} />
                </div>
                <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="show-archived" className="text-[13px] font-normal">Archived tasks only</Label>
                    <Switch id="show-archived" checked={view.archived} onCheckedChange={(v) => view.setParam("archived", v ? "1" : null)} />
                </div>
                <div>
                    <div className="mb-1.5 text-xs text-muted-foreground">Properties</div>
                    <div className="flex flex-wrap gap-1.5">
                        {TaskPropertyOptions.map((p) => {
                            const on = !view.hidden.has(p.key);
                            return (
                                <button
                                    key={p.key}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() => view.toggleHidden(p.key)}
                                    className={cn("h-6 rounded-md border px-2 text-xs transition-colors", on ? "border-border-strong bg-accent text-foreground" : "border-border text-muted-foreground hover:text-foreground")}
                                >
                                    {p.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </PopoverContent>
        </Popover>
    );
}
