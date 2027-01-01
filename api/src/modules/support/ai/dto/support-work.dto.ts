import { z } from 'zod';
import { WorkKindSchema, workFields } from './work-item.dto';

/** Ticket or task from the manual dialog (the app's shared task and ticket forms), or from an accepted / automatic AI proposal. */
export const CreateWorkItemSchema = z.object({
    kind: WorkKindSchema,
    /** The message it is created from (the AI reads it with the messages around it; kept in the audit trail). */
    message_id: z.string().uuid().describe('Message of this conversation the item is created from (ID). Kept in the audit trail.'),
    ...workFields,
});

export type CreateWorkItemInput = z.infer<typeof CreateWorkItemSchema>;

export const DraftWorkItemSchema = z.object({ kind: WorkKindSchema, message_id: z.string().uuid().describe('Message of this conversation to draft from (ID). Must not be a system message.') });
