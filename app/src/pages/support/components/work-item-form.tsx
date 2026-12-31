import { useMemo } from "react";
import { TaskCreateForm, type TaskSubmitBody } from "@/pages/tasks/components/task-create-form";
import type { TaskPriority } from "@/features/tasks/interfaces/tasks.interfaces";
import type { TicketType, WorkFields, WorkKind, WorkPriority } from "@/features/support/interfaces/support.interfaces";
import { TicketCreateForm, type TicketSubmitBody } from "./ticket-create-form";

/** What an AI draft or proposal prefills (ticket priority scale). */
export interface WorkItemPrefill {
    title: string;
    description: string;
    priority: WorkPriority;
    ticket_type: TicketType;
    project: { id: string; name: string; code?: string | null } | null;
    /** `undefined`: the conversation's default; `null`: no team. */
    team_id?: string | null;
}

const TASK_PRIORITY: Record<WorkPriority, TaskPriority> = { LOW: "LOW", NORMAL: "MEDIUM", HIGH: "HIGH", URGENT: "URGENT" };

/**
 * The app's shared task form (Tasks quick create) or ticket form (New ticket), prefilled from an AI draft, for creating a
 * task or ticket from a message. `onSubmit` gets `{ task }` or `{ ticket }` with the fields of POST /tasks or POST /support/tickets.
 */
export function WorkItemForm({ kind, prefill, hideRequester, onSubmit, onCancel }: {
    kind: WorkKind;
    prefill: WorkItemPrefill;
    /** Ticket: hide customer and requester (a support conversation provides them). */
    hideRequester?: boolean;
    onSubmit: (fields: WorkFields) => Promise<unknown>;
    onCancel: () => void;
}) {
    const taskDefaults = useMemo(
        () => ({
            title: prefill.title,
            description: prefill.description,
            priority: TASK_PRIORITY[prefill.priority] ?? "MEDIUM",
            project_id: prefill.project?.id ?? null,
            project_name: prefill.project?.name ?? null,
            ...(prefill.team_id && { team_id: prefill.team_id }),
        }),
        [prefill],
    );
    if (kind === "TASK") {
        return <TaskCreateForm defaults={taskDefaults} autoFocus={false} onCancel={onCancel} onSubmit={(task: TaskSubmitBody) => onSubmit({ task })} />;
    }
    return (
        <TicketCreateForm
            autoFocus={false}
            hideRequester={hideRequester}
            defaults={{ subject: prefill.title, description: prefill.description, type: prefill.ticket_type, priority: prefill.priority, project: prefill.project, team_id: prefill.team_id }}
            onCancel={onCancel}
            onSubmit={(ticket: TicketSubmitBody) => onSubmit({ ticket })}
        />
    );
}
