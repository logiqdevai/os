import { useEffect, useState } from "react";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { usePermissions } from "@/hooks/use-permission";
import { ProjectDeleteTasksOptions } from "@/config/constants/dropdowns/projects/project-form.options";
import type { ProjectDeleteTasksMode } from "@/features/projects/interfaces/projects.interfaces";
import { cn } from "@/lib/utils";

interface DeleteProjectDialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Called with the chosen task handling; the caller runs the delete. */
    onConfirm: (tasks: ProjectDeleteTasksMode) => void;
    projectName: string;
    /** Every task linked to the project (archived, cancelled and sub-tasks included). */
    taskCount: number;
}

/**
 * Move-project-to-trash confirmation with the choice of what happens to the project's tasks.
 * @perm projects.projects.delete · "Move its tasks to the trash too" also needs tasks.tasks.delete (otherwise only "Keep tasks")
 * @api DELETE /projects/:id?tasks=delete|keep (MCP projects_projects_delete) · @audit project.trashed + task.trashed per task
 */
export function DeleteProjectDialog({ isOpen, onClose, onConfirm, projectName, taskCount }: DeleteProjectDialogProps) {
    const p = usePermissions();
    const canDeleteTasks = p.can("tasks.tasks.delete");
    const [mode, setMode] = useState<ProjectDeleteTasksMode>("delete");
    // Each opening starts from the default (or "keep" when tasks cannot be deleted).
    useEffect(() => {
        if (isOpen) setMode(canDeleteTasks ? "delete" : "keep");
    }, [isOpen, canDeleteTasks]);

    const taskLabel = `${taskCount} task${taskCount === 1 ? "" : "s"}`;
    return (
        <ConfirmationDialog
            isOpen={isOpen}
            onClose={onClose}
            title={`Move ${projectName} to the trash?`}
            description="You can restore it from the Projects trash. After the trash period it is deleted permanently with its milestones, deliverables, RAID items, updates and governance records; time entries and invoices are kept without a project."
            confirmText={taskCount && mode === "delete" ? `Move project and ${taskLabel} to trash` : "Move to trash"}
            variant="destructive"
            onConfirm={() => onConfirm(taskCount ? mode : "keep")}
        >
            {taskCount > 0 ? (
                <div className="space-y-2">
                    <p className="text-[13px] font-medium text-foreground">This project has {taskLabel}. What should happen to them?</p>
                    <RadioGroup value={mode} onValueChange={(v) => setMode(v as ProjectDeleteTasksMode)} className="gap-2">
                        {ProjectDeleteTasksOptions.map((o) => {
                            const disabled = o.id === "delete" && !canDeleteTasks;
                            return (
                                <label
                                    key={o.id}
                                    className={cn(
                                        "flex items-start gap-2 rounded-md border p-3",
                                        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                                        mode === o.id ? "border-primary bg-muted/50" : "border-border",
                                    )}
                                >
                                    <RadioGroupItem value={o.id} disabled={disabled} className="mt-0.5" />
                                    <div className="min-w-0">
                                        <div className="text-[13px] font-medium text-foreground">{o.id === "delete" ? `Move its ${taskLabel} to the trash too` : o.label}</div>
                                        <div className="text-xs text-muted-foreground">{disabled ? "You don't have permission to delete tasks." : o.description}</div>
                                    </div>
                                </label>
                            );
                        })}
                    </RadioGroup>
                </div>
            ) : (
                <p className="text-[13px] text-muted-foreground">This project has no tasks.</p>
            )}
        </ConfirmationDialog>
    );
}
