import { useState, type ReactNode } from "react";
import { Archive, ArchiveRestore, Check, Link2, MoreHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useCopyFeedback } from "@/components/ui/copy-button";
import { usePermissions } from "@/hooks/use-permission";
import { useArchiveTask, useDeleteTask, useRestoreTask } from "@/features/tasks/hooks/use-tasks";

export interface TaskActionTarget {
    id: string;
    identifier: string;
    archived_at?: string | null;
    /** Number of direct sub-tasks (shown in the delete warning; they stay, and become top-level tasks if the task is deleted permanently). */
    subtask_count?: number;
}

/**
 * Confirm-and-move-to-trash dialog for one task (detail page, side sheet, board card menu).
 * @perm tasks.tasks.delete · @api DELETE /tasks/:id (moves it to the Tasks trash) · @mcp tasks_tasks_delete · @audit task.trashed
 * The task is restorable from Tasks → Trash until the trash period ends. The permanent delete then removes comments,
 * checklist, dependencies, links, watchers and file attachments (the uploaded documents stay in Files); sub-tasks stay
 * and lose their parent; time entries keep their hours without the task.
 */
export function TaskDeleteDialog({ task, open, onClose, onDeleted }: { task: TaskActionTarget; open: boolean; onClose: () => void; onDeleted?: () => void }) {
    const remove = useDeleteTask();
    const sub = task.subtask_count ?? 0;
    return (
        <ConfirmationDialog
            isOpen={open}
            onClose={onClose}
            title={`Move ${task.identifier} to the trash?`}
            description={`You can restore it from the Tasks trash. After the trash period it is deleted permanently with its comments, checklist, links and attachments.${sub ? ` Its ${sub === 1 ? "sub-task stays" : `${sub} sub-tasks stay`}.` : ""}`}
            confirmText="Move to trash"
            variant="destructive"
            onConfirm={() => {
                // Optimistic: the task leaves every cached list and board at once; a refusal is toasted globally and refetched.
                remove.mutate(task.id);
                onClose();
                onDeleted?.();
            }}
        />
    );
}

/**
 * "More actions" menu of a task: copy link, archive or restore, delete (with confirmation). Items follow the caller's permissions.
 * @perm archive / restore tasks.tasks.archive · delete tasks.tasks.delete
 * @api POST /tasks/:id/archive · POST /tasks/:id/restore · @mcp tasks_tasks_archive · tasks_tasks_restore · @audit task.archived · task.restored
 */
export function TaskActionsMenu({ task, onDeleted, trigger, extra }: { task: TaskActionTarget; onDeleted?: () => void; trigger?: ReactNode; extra?: ReactNode }) {
    const p = usePermissions();
    const archive = useArchiveTask();
    const restore = useRestoreTask();
    const { copied, copy } = useCopyFeedback();
    const [deleting, setDeleting] = useState(false);
    const canArchive = p.can("tasks.tasks.archive") && !task.archived_at;
    const canRestore = p.can("tasks.tasks.archive") && !!task.archived_at;
    const canDelete = p.can("tasks.tasks.delete");
    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    {trigger ?? <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${task.identifier}`}><MoreHorizontal /></Button>}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    {extra}
                    <DropdownMenuItem onSelect={(e) => { e.preventDefault(); void copy(`${window.location.origin}/tasks/${task.identifier}`); }}>
                        {copied ? <Check className="text-success" /> : <Link2 />} {copied ? "Copied" : "Copy link"}
                    </DropdownMenuItem>
                    {canArchive && <DropdownMenuItem onSelect={() => archive.mutate(task.id)}><Archive /> Archive</DropdownMenuItem>}
                    {canRestore && <DropdownMenuItem onSelect={() => restore.mutate(task.id)}><ArchiveRestore /> Restore</DropdownMenuItem>}
                    {canDelete && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-danger focus:text-danger" onSelect={() => setDeleting(true)}><Trash2 /> Delete</DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
            {canDelete && <TaskDeleteDialog task={task} open={deleting} onClose={() => setDeleting(false)} onDeleted={onDeleted} />}
        </>
    );
}
