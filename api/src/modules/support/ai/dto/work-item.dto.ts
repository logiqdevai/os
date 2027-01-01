import { z } from 'zod';
import { TaskPriority, TicketPriority, TicketType } from 'generated/prisma';
import { CreateTaskSchema } from '@/modules/tasks/dto/create-task.dto';
import { CreateTicketSchema } from '../../tickets/dto/ticket.dto';

/**
 * Fields of a task or ticket created from a message (Support conversations 13 §3–§4, Messages 12 §64): the same fields as
 * `POST /tasks` and `POST /support/tickets`, so the app can use its shared task and ticket forms. Project and team accept
 * `null` for "none"; omitted, they default to the conversation's.
 */
const nullableId = z.string().uuid().nullable().optional();

export const WorkTaskFieldsSchema = CreateTaskSchema.omit({ links: true, team_id: true, project_id: true }).extend({
    team_id: nullableId.describe('Team (task key and workflow). Omit for the conversation\'s default team; `null` for none.'),
    project_id: nullableId.describe('Project. Omit for the conversation\'s project; `null` for none.'),
}).describe('Task fields, as for `POST /tasks` (a link back to the message is appended to the description).');
export type WorkTaskFields = z.infer<typeof WorkTaskFieldsSchema>;

export const WorkTicketFieldsSchema = CreateTicketSchema.omit({ conversation_id: true, team_id: true, project_id: true }).extend({
    team_id: nullableId.describe('Handling team. Omit for the conversation\'s team; `null` for none.'),
    project_id: nullableId.describe('Project. Omit for the conversation\'s project; `null` for none.'),
}).describe('Ticket fields, as for `POST /support/tickets`.');
export type WorkTicketFields = z.infer<typeof WorkTicketFieldsSchema>;

export const WorkKindSchema = z.enum(['TICKET', 'TASK']).describe('What to create: a support `TICKET` or a `TASK`.');
export type WorkKind = z.infer<typeof WorkKindSchema>;

/** `task` or `ticket` (whichever `kind` names) with its fields. */
export const workFields = {
    task: WorkTaskFieldsSchema.optional().describe('Required when `kind` is `TASK`: the task fields, as for `POST /tasks`.'),
    ticket: WorkTicketFieldsSchema.optional().describe('Required when `kind` is `TICKET`: the ticket fields, as for `POST /support/tickets`.'),
};

export const TASK_PRIORITY: Record<TicketPriority, TaskPriority> = { LOW: 'LOW', NORMAL: 'MEDIUM', HIGH: 'HIGH', URGENT: 'URGENT' };

/** A draft or AI proposal (ticket priority scale) as task or ticket fields. */
export function draftFields(kind: WorkKind, d: { title: string; description?: string | null; priority?: TicketPriority | null; ticket_type?: TicketType | null; team_id?: string | null }) {
    return kind === 'TASK'
        ? { task: { title: d.title, description: d.description ?? undefined, priority: TASK_PRIORITY[d.priority ?? 'NORMAL'], ...(d.team_id !== undefined && { team_id: d.team_id }) } as WorkTaskFields }
        : { ticket: { subject: d.title, description: d.description ?? undefined, priority: d.priority ?? 'NORMAL', type: d.ticket_type ?? 'QUESTION' } as WorkTicketFields };
}

export const WorkItemDraftSchema = z.object({
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(4000),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
    ticket_type: z.nativeEnum(TicketType),
});
