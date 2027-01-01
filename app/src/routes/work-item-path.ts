import { Routes } from "@/routes/routes";


/** Page of a ticket or task created from a support message (tickets by reference, tasks by identifier). */
export const workItemPath = (item: { kind: "TICKET" | "TASK"; reference: string }) => (item.kind === "TICKET" ? Routes.support.ticket(item.reference) : Routes.tasks.task(item.reference));
