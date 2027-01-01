import { WorkKindSchema, workFields } from '@/modules/support/ai/dto/work-item.dto';
import { z } from 'zod';

export const MessageWorkKindSchema = WorkKindSchema;

export type MessageWorkKind = z.infer<typeof MessageWorkKindSchema>;

export const DraftMessageWorkItemSchema = z.object({
    id: z.string().uuid().describe('Message id'),
    kind: MessageWorkKindSchema,
});

export type DraftMessageWorkItemInput = z.infer<typeof DraftMessageWorkItemSchema>;

/** Ticket or task from the dialog (the app's shared task and ticket forms) or an MCP client. */
export const CreateMessageWorkItemSchema = z.object({
    id: z.string().uuid().describe('Message id'),
    kind: MessageWorkKindSchema,
    ...workFields,
});

export type CreateMessageWorkItemInput = z.infer<typeof CreateMessageWorkItemSchema>;

/** REST bodies (the message id is in the path). */
export const DraftMessageWorkItemBodySchema = DraftMessageWorkItemSchema.omit({ id: true });

export type DraftMessageWorkItemBody = z.infer<typeof DraftMessageWorkItemBodySchema>;

export const CreateMessageWorkItemBodySchema = CreateMessageWorkItemSchema.omit({ id: true });

export type CreateMessageWorkItemBody = z.infer<typeof CreateMessageWorkItemBodySchema>;
