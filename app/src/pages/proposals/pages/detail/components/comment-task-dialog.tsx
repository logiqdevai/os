import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useCreateTaskFromComment } from "@/features/proposals/hooks/use-proposals";
import { commentTaskFormSchema, type CommentTaskFormValues } from "@/features/proposals/validation-schemas/proposals.schema";
import type { ProposalComment, ProposalDetail } from "@/features/proposals/interfaces/proposals.interfaces";
import type { MemberRef } from "@/features/tasks/interfaces/tasks.interfaces";
import { AssigneesPicker, PriorityPicker, ProjectPicker } from "@/components/tasks/task-pickers";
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
    // Picked people stay visible in the picker even when its search hides them.
    const [members, setMembers] = useState<MemberRef[]>([]);
    const form = useForm<CommentTaskFormValues>({
        resolver: zodResolver(commentTaskFormSchema),
        defaultValues: { title: "", description: "", priority: "NONE", due_date: "", project_id: null, assignee_ids: [] },
    });

    useEffect(() => {
        if (!comment) return;
        form.reset({ title: firstLine(comment.body), description: comment.body, priority: "NONE", due_date: "", project_id: proposal.project_id ?? null, assignee_ids: [] });
        setMembers([]);
    }, [comment, proposal.project_id, form]);

    const submit = form.handleSubmit((v) => {
        if (!comment) return;
        create.mutate(
            {
                id: proposal.id, commentId: comment.id, title: v.title.trim(), description: v.description.trim() || undefined, priority: v.priority,
                project_id: v.project_id ?? undefined, assignee_ids: v.assignee_ids.length ? v.assignee_ids : undefined, due_date: v.due_date || undefined,
            },
            { onSuccess: onClose },
        );
    });

    return (
        <Dialog open={!!comment} onOpenChange={(o) => !o && !create.isPending && onClose()}>
            <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
                <Form {...form}>
                    <form onSubmit={submit} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>Create task from comment</DialogTitle>
                            <DialogDescription>The task links back to {proposal.number} and this comment.</DialogDescription>
                        </DialogHeader>
                        <FormField control={form.control} name="title" render={({ field }) => (
                            <FormItem><FormLabel>Title</FormLabel><FormControl><Input autoFocus maxLength={500} {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="description" render={({ field }) => (
                            <FormItem><FormLabel>Description</FormLabel><FormControl><RichTextEditor aria-label="Description" rows={4} value={field.value} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField control={form.control} name="priority" render={({ field }) => (
                                <FormItem><FormLabel>Priority</FormLabel><FormControl><PriorityPicker className="h-9" value={field.value} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="due_date" render={({ field }) => (
                                <FormItem><FormLabel>Due date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={form.control} name="project_id" render={({ field }) => (
                                <FormItem><FormLabel>Project</FormLabel><FormControl><ProjectPicker className="h-9" value={field.value} onChange={field.onChange} /></FormControl><FormMessage /></FormItem>
                            )} />
                            {canAssign && (
                                <FormField control={form.control} name="assignee_ids" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Assignees</FormLabel>
                                        <FormControl>
                                            <AssigneesPicker className="h-9 w-full" value={field.value} selected={members} onChange={(ids, picked) => { field.onChange(ids); setMembers(picked); }} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            )}
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="button" variant="ghost" onClick={onClose} disabled={create.isPending}>Cancel</Button>
                            <Button type="submit" loading={create.isPending}>Create task</Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
