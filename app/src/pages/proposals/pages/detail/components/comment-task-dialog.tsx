import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCreateTaskFromComment } from "@/features/proposals/hooks/use-proposals";
import type { ProposalComment, ProposalDetail } from "@/features/proposals/interfaces/proposals.interfaces";
import type { MemberRef, TaskPriority } from "@/features/tasks/interfaces/tasks.interfaces";
import { AssigneesPicker, PriorityPicker, ProjectPicker } from "@/pages/tasks/components/task-pickers";
import { usePermission } from "@/hooks/use-permission";

const firstLine = (body: string) => {
    const line = body.split("\n").map((l) => l.trim()).find(Boolean) ?? body;
    return line.length > 120 ? `${line.slice(0, 117)}…` : line;
};

/**
 * Create a task from a review comment (03 ↔ 06). The task is linked to the proposal and the comment (TaskLink) and
 * shows under the comment; it starts in the proposal's project when there is one.
 * @perm tasks.tasks.create (+ proposals.proposals.read) · assigning others tasks.tasks.assign
 * @api POST /proposals/:id/comments/:commentId/task · @audit proposal.comment.task_created, task.created
 */
export function CommentTaskDialog({ proposal, comment, onClose }: { proposal: ProposalDetail; comment: ProposalComment | null; onClose: () => void }) {
    const create = useCreateTaskFromComment();
    const canAssign = usePermission("tasks.tasks.assign");
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [priority, setPriority] = useState<TaskPriority>("NONE");
    const [projectId, setProjectId] = useState<string | null>(null);
    const [assignees, setAssignees] = useState<{ ids: string[]; members: MemberRef[] }>({ ids: [], members: [] });
    const [dueDate, setDueDate] = useState("");
    const [key, setKey] = useState<string | null>(null);
    if (comment && key !== comment.id) {
        setKey(comment.id);
        setTitle(firstLine(comment.body));
        setDescription(comment.body);
        setPriority("NONE");
        setProjectId(proposal.project_id ?? null);
        setAssignees({ ids: [], members: [] });
        setDueDate("");
    }
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!comment || !title.trim()) return;
        create.mutate(
            {
                id: proposal.id, commentId: comment.id, title: title.trim(), description: description.trim() || undefined, priority,
                project_id: projectId ?? undefined, assignee_ids: assignees.ids.length ? assignees.ids : undefined, due_date: dueDate || undefined,
            },
            { onSuccess: () => { setKey(null); onClose(); } },
        );
    };
    return (
        <Dialog open={!!comment} onOpenChange={(o) => !o && !create.isPending && onClose()}>
            <DialogContent className="sm:max-w-lg">
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>Create task from comment</DialogTitle>
                        <DialogDescription>The task links back to {proposal.number} and this comment.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1.5"><Label htmlFor="ct-title">Title</Label><Input id="ct-title" autoFocus value={title} maxLength={500} onChange={(e) => setTitle(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label htmlFor="ct-desc">Description</Label><Textarea id="ct-desc" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5"><Label>Priority</Label><PriorityPicker value={priority} onChange={setPriority} /></div>
                        <div className="space-y-1.5"><Label htmlFor="ct-due">Due date</Label><Input id="ct-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
                        <div className="space-y-1.5"><Label>Project</Label><ProjectPicker value={projectId} onChange={setProjectId} /></div>
                        {canAssign && (
                            <div className="space-y-1.5"><Label>Assignees</Label><AssigneesPicker value={assignees.ids} selected={assignees.members} onChange={(ids, members) => setAssignees({ ids, members })} /></div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={onClose} disabled={create.isPending}>Cancel</Button>
                        <Button type="submit" disabled={!title.trim()} loading={create.isPending}>Create task</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
