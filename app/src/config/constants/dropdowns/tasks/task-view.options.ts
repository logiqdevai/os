import type { DropdownOption } from "@/lib/dropdown-option-label.utils";

export const TaskOrderOptions = [
    { id: "priority", label: "Priority" },
    { id: "updated_at", label: "Last updated" },
    { id: "created_at", label: "Created" },
    { id: "due_date", label: "Due date" },
    { id: "number", label: "Number" },
    { id: "title", label: "Title" },
] as const;

/** Row / card properties that can be hidden from the display menu (`hide` URL param). */
export const TaskPropertyOptions = [
    { key: "priority", label: "Priority" },
    { key: "id", label: "ID" },
    { key: "status", label: "Status" },
    { key: "type", label: "Type" },
    { key: "labels", label: "Labels" },
    { key: "project", label: "Project" },
    { key: "due", label: "Due date" },
    { key: "subtasks", label: "Sub-tasks" },
    { key: "assignee", label: "Assignee" },
] as const;

/** Filters shown as chips above the task views (URL param → name). */
export const TaskFilterOptions: DropdownOption[] = [
    { id: "status_category", label: "Status" },
    { id: "priority", label: "Priority" },
    { id: "label_id", label: "Labels" },
    { id: "type_id", label: "Type" },
    { id: "team_id", label: "Team" },
    { id: "assignee", label: "Assignee" },
    { id: "due", label: "Due" },
    { id: "project_id", label: "Project" },
];

/** First value of the single-choice task filters: not filtered. */
export const TaskAnyFilterOption: DropdownOption = { id: "all", label: "Any" };

/** Task events listed in the activity section, worded to follow the person's name. */
export const TaskActivityEventOptions: DropdownOption[] = [
    { id: "task.created", label: "created the task" },
    { id: "task.updated", label: "updated the task" },
    { id: "task.status_changed", label: "changed the status" },
    { id: "task.assigned", label: "changed the assignee" },
    { id: "task.commented", label: "commented" },
    { id: "task.archived", label: "archived the task" },
    { id: "task.restored", label: "restored the task" },
    { id: "task.dependency_added", label: "linked a task" },
    { id: "task.attachment_added", label: "added an attachment" },
    { id: "task.checklist_item_added", label: "added a checklist item" },
];

/** Warnings on a person's row in the workload report. */
export const TaskWorkloadFlagOptions: DropdownOption[] = [
    { id: "overdue", label: "Overdue work" },
    { id: "blocked", label: "Blocked" },
    { id: "overloaded", label: "Overloaded" },
];
