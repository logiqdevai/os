import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarDays, MoreHorizontal, Tag } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePermission } from "@/hooks/use-permission";
import { useSessionData } from "@/features/session/hooks/use-session";
import { useCreateTask, useTaskLabels, useTaskTypes, useWorkflows } from "@/features/tasks/hooks/use-tasks";
import { taskFormSchema, type TaskFormValues } from "@/features/tasks/validation-schemas/tasks.schema";
import type { CreateTaskDto, TaskDetail, TaskPriority, TaskRecordLink } from "@/features/tasks/interfaces/tasks.interfaces";
import { getApiErrorMessage } from "@/lib/api-error";
import { AssigneesPicker, LabelsPicker, PriorityPicker, ProjectPicker, StatusPicker, TypePicker } from "./task-pickers";
import { LabelChip } from "./task-badges";

const NO_TEAM = "__none";

export interface TaskCreateDefaults {
    /** Prefilled fields (e.g. an AI draft from a message). */
    title?: string;
    description?: string;
    priority?: TaskPriority;
    assignee_ids?: string[];
    team_id?: string | null;
    project_id?: string | null;
    project_name?: string | null;
    parent_task_id?: string | null;
    status_id?: string | null;
    cycle_id?: string | null;
    milestone_id?: string | null;
    /** CRM records the new task serves (e.g. a follow-up created from a contact page). */
    links?: TaskRecordLink[];
}

interface TaskCreateFormProps {
    defaults?: TaskCreateDefaults;
    onCreated?: (task: TaskDetail) => void;
    onCancel?: () => void;
    /** Show the "create more" toggle (dialog). */
    allowCreateMore?: boolean;
    autoFocus?: boolean;
    /** `modal`: Linear-style layout for the quick-create dialog (team chip header, borderless fields, pill properties). */
    variant?: "default" | "modal";
    /**
     * Creates the task another way (e.g. from a message, so it is linked to it) instead of POST /tasks. Gets the same body;
     * errors are shown in the form. `onCreated` is not called: the caller handles the result.
     */
    onSubmit?: (dto: TaskSubmitBody) => Promise<unknown>;
}

/** Body handed to `onSubmit`: POST /tasks fields, with "No team" / no project as explicit nulls. */
export type TaskSubmitBody = Omit<CreateTaskDto, "team_id" | "project_id"> & { team_id: string | null; project_id: string | null };

/**
 * Task create form (quick create dialog and /tasks/new). Ctrl/⌘+Enter submits.
 * @perm tasks.tasks.create · assigning someone else needs tasks.tasks.assign
 * @api POST /tasks
 */
export function TaskCreateForm({ defaults, onCreated, onCancel, allowCreateMore, autoFocus = true, variant = "default", onSubmit }: TaskCreateFormProps) {
    const session = useSessionData();
    const me = session?.active_organization?.membership_id ?? null;
    const canAssign = usePermission("tasks.tasks.assign");
    const workflows = useWorkflows();
    const labels = useTaskLabels();
    const types = useTaskTypes();
    const create = useCreateTask();
    const [createMore, setCreateMore] = useState(false);
    const [customPending, setCustomPending] = useState(false);
    const [customError, setCustomError] = useState<string | null>(null);
    const pending = create.isPending || customPending;

    const firstTeam = workflows.data?.find((w) => w.team?.task_key)?.team?.id ?? NO_TEAM;
    const initial = useMemo<TaskFormValues>(() => ({
        title: defaults?.title ?? "", description: defaults?.description ?? "", team_id: defaults?.team_id ?? firstTeam, status_id: defaults?.status_id ?? undefined,
        priority: defaults?.priority ?? "NONE", assignee_ids: defaults?.assignee_ids ?? [], project_id: defaults?.project_id ?? null, due_date: "", estimate_points: "", label_ids: [],
        // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the assignee ids, so a new (equal) array never resets typing
    }), [defaults?.title, defaults?.description, defaults?.priority, defaults?.assignee_ids?.join(","), defaults?.team_id, defaults?.status_id, defaults?.project_id, firstTeam]);
    const form = useForm<TaskFormValues>({ resolver: zodResolver(taskFormSchema), defaultValues: initial });
    useEffect(() => { form.reset(initial); }, [initial, form]);

    const teamId = form.watch("team_id");
    const workflow = workflows.data?.find((w) => (w.team?.id ?? NO_TEAM) === teamId);
    const statuses = useMemo(() => workflow?.statuses ?? [], [workflow]);
    const statusId = form.watch("status_id");
    useEffect(() => {
        if (statuses.length && !statuses.some((s) => s.id === statusId)) {
            form.setValue("status_id", (statuses.find((s) => s.is_default) ?? statuses.find((s) => s.category === "TODO") ?? statuses[0]).id);
        }
    }, [statuses, statusId, form]);
    // The type starts on the organization's default type once the types load (null = the member chose "No type").
    const typeId = form.watch("type_id");
    const defaultTypeId = types.data?.find((t) => t.is_default)?.id;
    useEffect(() => {
        if (typeId === undefined && defaultTypeId) form.setValue("type_id", defaultTypeId);
    }, [typeId, defaultTypeId, form]);

    const submit = form.handleSubmit(async (v) => {
        const dto: CreateTaskDto = {
        title: v.title,
        description: v.description || undefined,
        team_id: v.team_id !== NO_TEAM ? v.team_id : undefined,
        status_id: v.status_id,
        type_id: v.type_id,
        priority: v.priority,
        assignee_ids: v.assignee_ids.length ? v.assignee_ids : undefined,
        project_id: v.project_id ?? undefined,
        parent_task_id: defaults?.parent_task_id ?? undefined,
        cycle_id: defaults?.cycle_id ?? undefined,
        milestone_id: defaults?.milestone_id ?? undefined,
        due_date: v.due_date || undefined,
        estimate_points: v.estimate_points ? Number(v.estimate_points) : undefined,
        label_ids: v.label_ids.length ? v.label_ids : undefined,
        links: defaults?.links?.length ? defaults.links : undefined,
        };
        if (onSubmit) {
            setCustomError(null);
            setCustomPending(true);
            try { await onSubmit({ ...dto, team_id: v.team_id !== NO_TEAM ? v.team_id : null, project_id: v.project_id ?? null }); } catch (e) { setCustomError(getApiErrorMessage(e)); } finally { setCustomPending(false); }
            return;
        }
        create.mutate(
            dto,
            {
                onSuccess: (task) => {
                    // The quick-create dialog stays open for the next task; the page form hands over to onCreated.
                    if (createMore || variant === "modal") {
                        form.reset({ ...v, title: "", description: "" });
                        if (variant === "modal") { onCreated?.(task); setTimeout(() => form.setFocus("title"), 0); }
                    } else onCreated?.(task);
                },
            },
        );
    });

    const selectedLabels = (labels.data ?? []).filter((l) => form.watch("label_ids").includes(l.id));

    if (variant === "modal") {
        const pill = "h-7 w-auto rounded-full border-0 bg-secondary px-2.5 text-[13px] font-normal text-foreground hover:bg-accent";
        const pickerPill = cn(pill, "[&>svg:last-child]:hidden");
        const teamLabel = workflow?.team?.task_key ?? workflow?.team?.name ?? "No team";
        return (
            <Form {...form}>
                <form onSubmit={submit} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit(); } }} className="flex flex-col">
                    <div className="flex items-center gap-2 px-4 pb-1 pr-12 pt-3.5">
                        <FormField control={form.control} name="team_id" render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                                <SelectTrigger className={cn(pill, "gap-1 font-medium [&>svg]:hidden")} aria-label="Team"><SelectValue>{teamLabel}</SelectValue></SelectTrigger>
                                <SelectContent>
                                    {(workflows.data ?? []).map((w) => (
                                        <SelectItem key={w.team?.id ?? NO_TEAM} value={w.team?.id ?? NO_TEAM}>{w.team ? `${w.team.name}${w.team.task_key ? ` · ${w.team.task_key}` : ""}` : "No team"}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )} />
                        <span className="text-muted-foreground">›</span>
                        <span className="text-[13px] font-medium text-foreground">New task</span>
                    </div>
                    <div className="space-y-2 px-5 pt-2">
                        <FormField control={form.control} name="title" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="sr-only">Title</FormLabel>
                                <FormControl><Input autoFocus={autoFocus} className="h-10 rounded-none border-0 bg-transparent px-0 text-xl font-medium focus-visible:ring-0" placeholder="Task title" {...field} /></FormControl>
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="description" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="sr-only">Description</FormLabel>
                                <RichTextEditor bare value={field.value} onChange={field.onChange} rows={5} placeholder="Add description…" aria-label="Description" />
                            </FormItem>
                        )} />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 px-4 pb-3 pt-4">
                        <FormField control={form.control} name="status_id" render={({ field }) => (
                            <StatusPicker className={pickerPill} statuses={statuses} value={field.value} onChange={(v) => field.onChange(v ?? undefined)} />
                        )} />
                        <FormField control={form.control} name="priority" render={({ field }) => (
                            <PriorityPicker className={pickerPill} value={field.value} onChange={field.onChange} />
                        )} />
                        <FormField control={form.control} name="type_id" render={({ field }) => (
                            <TypePicker className={pickerPill} value={field.value} onChange={field.onChange} />
                        )} />
                        <FormField control={form.control} name="assignee_ids" render={({ field }) => (
                            canAssign
                                ? <AssigneesPicker className={pickerPill} value={field.value} onChange={field.onChange} />
                                : <Button type="button" variant="secondary" className={pill} onClick={() => field.onChange(field.value.length ? [] : me ? [me] : [])}>{field.value.length ? "Assigned to me" : "Assign to me"}</Button>
                        )} />
                        <FormField control={form.control} name="project_id" render={({ field }) => (
                            <ProjectPicker className={pickerPill} value={field.value} onChange={field.onChange} currentName={defaults?.project_name} />
                        )} />
                        <FormField control={form.control} name="label_ids" render={({ field }) => (
                            <LabelsPicker value={field.value} onChange={field.onChange} trigger={<Button type="button" variant="secondary" className={pill}><Tag /> {field.value.length ? `${field.value.length} labels` : "Labels"}</Button>} />
                        )} />
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button type="button" variant="secondary" size="icon-sm" className="size-7 rounded-full border-0 bg-secondary text-muted-foreground hover:bg-accent" aria-label="More properties"><MoreHorizontal /></Button>
                            </PopoverTrigger>
                            <PopoverContent align="start" className="w-64 space-y-2 p-3">
                                <FormField control={form.control} name="due_date" render={({ field }) => (
                                    <label className="relative flex items-center">
                                        <CalendarDays className="pointer-events-none absolute left-2 size-4 text-ash" />
                                        <Input type="date" aria-label="Due date" className="h-8 pl-8" {...field} />
                                    </label>
                                )} />
                                <FormField control={form.control} name="estimate_points" render={({ field }) => (
                                    <Input aria-label="Estimate (points)" placeholder="Estimate (points)" inputMode="decimal" className="h-8" {...field} />
                                )} />
                            </PopoverContent>
                        </Popover>
                    </div>
                    {customError && <p role="alert" className="px-5 text-[13px] text-danger">{customError}</p>}
                    <div className="flex items-center justify-end gap-4 px-4 pb-4 pt-1">
                        <Button type="submit" loading={pending}>Create task</Button>
                    </div>
                </form>
            </Form>
        );
    }

    return (
        <Form {...form}>
            <form onSubmit={submit} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit(); } }} className="space-y-4">
                <FormField control={form.control} name="title" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="sr-only">Title</FormLabel>
                        <FormControl><Input autoFocus={autoFocus} className="h-10 border-0 bg-transparent px-0 text-base font-medium shadow-none focus-visible:ring-0" placeholder="Task title" {...field} /></FormControl>
                        <FormMessage />
                    </FormItem>
                )} />
                <FormField control={form.control} name="description" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="sr-only">Description</FormLabel>
                        <RichTextEditor value={field.value} onChange={field.onChange} rows={4} placeholder="Add a description…" aria-label="Description" />
                    </FormItem>
                )} />

                <div className="flex flex-wrap items-center gap-2">
                    <FormField control={form.control} name="team_id" render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                            <SelectTrigger className="h-8 w-auto min-w-28" aria-label="Team"><SelectValue placeholder="Team" /></SelectTrigger>
                            <SelectContent>
                                {(workflows.data ?? []).map((w) => (
                                    <SelectItem key={w.team?.id ?? NO_TEAM} value={w.team?.id ?? NO_TEAM}>{w.team ? `${w.team.name}${w.team.task_key ? ` · ${w.team.task_key}` : ""}` : "No team"}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )} />
                    <FormField control={form.control} name="status_id" render={({ field }) => (
                        <StatusPicker className="w-auto min-w-32" statuses={statuses} value={field.value} onChange={(v) => field.onChange(v ?? undefined)} />
                    )} />
                    <FormField control={form.control} name="priority" render={({ field }) => (
                        <PriorityPicker className="w-auto min-w-32" value={field.value} onChange={field.onChange} />
                    )} />
                    <FormField control={form.control} name="type_id" render={({ field }) => (
                        <TypePicker className="w-auto min-w-28" value={field.value} onChange={field.onChange} />
                    )} />
                    <FormField control={form.control} name="assignee_ids" render={({ field }) => (
                        canAssign
                            ? <AssigneesPicker className="w-auto min-w-36" value={field.value} onChange={field.onChange} />
                            : <Button type="button" variant="outline" className="h-8" onClick={() => field.onChange(field.value.length ? [] : me ? [me] : [])}>{field.value.length ? "Assigned to me" : "Assign to me"}</Button>
                    )} />
                    <FormField control={form.control} name="project_id" render={({ field }) => (
                        <ProjectPicker className="w-auto min-w-36" value={field.value} onChange={field.onChange} currentName={defaults?.project_name} />
                    )} />
                    <FormField control={form.control} name="label_ids" render={({ field }) => (
                        <LabelsPicker value={field.value} onChange={field.onChange} trigger={<Button type="button" variant="outline" className="h-8"><Tag /> {field.value.length ? `${field.value.length} labels` : "Labels"}</Button>} />
                    )} />
                    <FormField control={form.control} name="due_date" render={({ field }) => (
                        <label className="relative inline-flex items-center">
                            <CalendarDays className="pointer-events-none absolute left-2 size-4 text-ash" />
                            <Input type="date" aria-label="Due date" className="h-8 w-40 pl-8" {...field} />
                        </label>
                    )} />
                    <FormField control={form.control} name="estimate_points" render={({ field }) => (
                        <Input aria-label="Estimate (points)" placeholder="Points" inputMode="decimal" className="h-8 w-20" {...field} />
                    )} />
                </div>
                {selectedLabels.length > 0 && <div className="flex flex-wrap gap-1">{selectedLabels.map((l) => <LabelChip key={l.id} label={l} />)}</div>}
                {customError && <p role="alert" className="text-[13px] text-danger">{customError}</p>}

                <div className="flex flex-col-reverse gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
                    {allowCreateMore && !onSubmit ? (
                        <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
                            <Switch checked={createMore} onCheckedChange={setCreateMore} aria-label="Create more" /> Create more
                        </label>
                    ) : <span />}
                    <div className="flex gap-2 sm:justify-end">
                        {onCancel && <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>Cancel</Button>}
                        <Button type="submit" loading={pending}>Create task <kbd className="ml-1 hidden rounded border border-border px-1 text-[10px] text-muted-foreground sm:inline">Ctrl ↵</kbd></Button>
                    </div>
                </div>
            </form>
        </Form>
    );
}
